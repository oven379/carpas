<?php

namespace App\Http\Controllers\Api;

use App\Application\Cars\RemoveCarFromDetailingCabinet;
use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\ApiResources;
use App\Http\Support\CarGarageMerge;
use App\Http\Support\CarMileageSync;
use App\Http\Support\DetailingCarAccess;
use App\Http\Support\OwnerGarageCar;
use App\Http\Support\MediaStorage;
use App\Http\Support\PendingOwnerPool;
use App\Http\Support\VinPlateValidator;
use App\Models\Car;
use App\Models\CarClaim;
use App\Models\Detailing;
use App\Models\DetailingClientCar;
use App\Services\InternalNotificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CarController extends Controller
{
    public function __construct(private readonly InternalNotificationService $notifications) {}

    public function index(Request $request)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $cars = DetailingCarAccess::cabinetCarsQuery($d)
            ->with(['owner', 'detailing'])
            ->orderByDesc('updated_at')
            ->get();

        $cars->loadMax(['events as finalized_mileage_max' => fn ($q) => $q->where('is_draft', false)], 'mileage_km');

        $links = DetailingClientCar::query()->current()->where('detailing_id', $d->id)->with('client')->get()->keyBy('car_id');

        return response()->json($cars->map(
            fn (Car $car) => ApiResources::carForDetailing($car, $d, $links->get($car->id)?->client)
        )->values());
    }

    public function show(Request $request, $id)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $car = DetailingCarAccess::findCarForDetailingOrFail($d, (int) $id);
        // «Сетевая» карточка без владельца открыта любому партнёру для ведения визитов, но контакты он видит только свои.
        return response()->json(ApiResources::carForDetailing($car, $d));
    }

    public function addExisting(Request $request)
    {
        /** @var Detailing $detailer */
        $detailer = $request->user();
        $data = $request->validate([
            'carId' => ['required', 'integer', 'min:1'],
            'vin' => ['required', 'string', 'max:64'],
        ]);
        $vin = VinPlateValidator::normalizeVin($data['vin']);
        if (strlen($vin) !== 17) {
            throw ValidationException::withMessages(['vin' => ['Укажите полный VIN из 17 символов.']]);
        }

        return DB::transaction(function () use ($data, $detailer, $vin) {
            $car = Car::query()
                ->whereRaw('lower(trim(vin)) = ?', [strtolower($vin)])
                ->lockForUpdate()
                ->findOrFail((int) $data['carId']);

            if (DetailingCarAccess::isPendingOwnerCar($car)) {
                return response()->json([
                    'code' => 'car_reserved',
                    'message' => 'Карточка зарезервирована до регистрации получателя.',
                ], 409);
            }
            if (! DetailingCarAccess::cabinetCarsQuery($detailer)->whereKey($car->id)->exists()) {
                if ($car->owner_id !== null) {
                    return response()->json([
                        'code' => 'owner_approval_required',
                        'message' => 'Для добавления автомобиля нужно согласие владельца.',
                    ], 409);
                }

                $car->detailingsWithCabinetLink()->attach($detailer->id);
            }

            return response()->json(['carId' => (string) $car->id]);
        }, 3);
    }

    /**
     * Подготовка визита по VIN: вернуть существующую карточку в сети или 404 (клиент открывает полную форму создания).
     */
    public function storeForVisit(Request $request)
    {
        /** @var Detailing $d */
        $d = $request->user();

        $data = $request->validate([
            'vin' => ['required', 'string'],
            'clientName' => ['nullable', 'string'],
            'clientPhone' => ['nullable', 'string'],
            'clientEmail' => ['nullable', 'string'],
        ]);

        $vin = VinPlateValidator::normalizeVin(trim((string) ($data['vin'] ?? '')));
        if ($msg = VinPlateValidator::vinError($vin)) {
            throw ValidationException::withMessages(['vin' => [$msg]]);
        }
        if (strlen($vin) !== 17) {
            throw ValidationException::withMessages(['vin' => ['Укажите полный VIN из 17 символов.']]);
        }

        $vinKey = mb_strtolower($vin, 'UTF-8');
        $poolId = PendingOwnerPool::detailingId();

        $ownerGarageCar = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [$vinKey])
            ->whereNotNull('owner_id')
            ->whereNull('detailing_id')
            ->with('owner')
            ->first();
        if ($ownerGarageCar instanceof Car) {
            $claim = CarClaim::query()->firstOrCreate(
                [
                    'car_id' => $ownerGarageCar->id,
                    'owner_id' => $ownerGarageCar->owner_id,
                    'detailing_id' => $d->id,
                    'direction' => 'detailing_to_owner',
                    'status' => 'pending',
                ],
                [
                    'evidence' => [
                        'message' => trim((string) ($data['clientName'] ?? '')),
                        'clientPhone' => trim((string) ($data['clientPhone'] ?? '')),
                        'clientEmail' => trim((string) ($data['clientEmail'] ?? '')),
                        'detailingName' => $d->name,
                        'detailingPhone' => $d->phone,
                    ],
                ],
            );

            if ($claim->wasRecentlyCreated && $ownerGarageCar->owner_id) {
                $carName = trim(implode(' ', array_filter([(string) $ownerGarageCar->make, (string) $ownerGarageCar->model]))) ?: 'ваш автомобиль';
                $this->notifications->createForOwner(
                    (int) $ownerGarageCar->owner_id,
                    'Сервис хочет добавить авто',
                    trim((string) $d->name) !== ''
                        ? $d->name.' хочет добавить '.$carName.' в свой кабинет.'
                        : 'Сервис хочет добавить '.$carName.' в свой кабинет.',
                    'detailing_car_add_request',
                    [
                        'claimId' => (string) $claim->id,
                        'carId' => (string) $ownerGarageCar->id,
                        'detailingId' => (string) $d->id,
                        'requestType' => 'detailing_car_add',
                    ],
                );
            }

            return response()->json([
                'code' => 'owner_approval_required',
                'message' => $claim->wasRecentlyCreated
                    ? 'Автомобиль уже есть в гараже владельца. Мы отправили владельцу заявку на добавление авто в ваш кабинет.'
                    : 'Заявка владельцу уже отправлена и ожидает подтверждения.',
                'claimId' => (string) $claim->id,
                'carId' => (string) $ownerGarageCar->id,
            ], $claim->wasRecentlyCreated ? 202 : 200);
        }

        $candidate = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [$vinKey])
            ->whereRaw('NOT(owner_id IS NOT NULL AND detailing_id IS NULL)')
            ->where(function ($q) use ($poolId) {
                $q->whereNull('detailing_id')
                    ->orWhere('detailing_id', '!=', $poolId);
            })
            ->orderByRaw('CASE WHEN detailing_id = ? THEN 0 ELSE 1 END', [$d->id])
            ->orderByDesc('updated_at')
            ->first();

        if (! $candidate instanceof Car) {
            return response()->json([
                'code' => 'car_not_found',
                'message' => 'Карточки с таким VIN в сети нет — создайте полную карточку вручную.',
            ], 404);
        }

        return response()->json(ApiResources::carForDetailing($candidate->load('owner'), $d));
    }

    /**
     * Полная карточка без владельца (как у владельца): в сети, другие партнёры смогут вести по ней визиты.
     */
    public function store(Request $request)
    {
        /** @var Detailing $d */
        $d = $request->user();

        $data = $request->validate([
            'vin' => ['nullable', 'string'],
            'plate' => ['nullable', 'string'],
            'plateRegion' => ['nullable', 'string'],
            'make' => ['nullable', 'string'],
            'model' => ['nullable', 'string'],
            'year' => ['nullable'],
            'mileageKm' => ['nullable'],
            'priceRub' => ['nullable'],
            'color' => ['nullable', 'string'],
            'city' => ['nullable', 'string'],
            'hero' => ['nullable', 'string'],
            'segment' => ['nullable', 'string'],
            'clientName' => ['nullable', 'string'],
            'clientPhone' => ['nullable', 'string'],
            'clientEmail' => ['nullable', 'string'],
            'legalConsentAccepted' => ['accepted'],
        ]);

        $vin = VinPlateValidator::normalizeVin(trim((string) ($data['vin'] ?? '')));
        $plate = VinPlateValidator::normalizePlateBase(trim((string) ($data['plate'] ?? '')));
        $region = VinPlateValidator::normalizePlateRegion(trim((string) ($data['plateRegion'] ?? '')));
        if ($msg = VinPlateValidator::vinError($vin)) {
            throw ValidationException::withMessages(['vin' => [$msg]]);
        }
        if (strlen($vin) !== 17) {
            throw ValidationException::withMessages(['vin' => ['Укажите полный VIN из 17 символов.']]);
        }
        if ($msg = VinPlateValidator::ruPlatePairError($plate, $region)) {
            throw ValidationException::withMessages(['plate' => [$msg]]);
        }

        $vinKey = mb_strtolower($vin, 'UTF-8');
        $poolId = PendingOwnerPool::detailingId();
        $dup = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [$vinKey])
            ->whereRaw('NOT(owner_id IS NOT NULL AND detailing_id IS NULL)')
            ->where(function ($q) use ($poolId) {
                $q->whereNull('detailing_id')
                    ->orWhere('detailing_id', '!=', $poolId);
            })
            ->exists();
        if ($dup) {
            throw ValidationException::withMessages([
                'vin' => ['Автомобиль с таким VIN уже есть в системе. Откройте существующую карточку или уточните VIN.'],
            ]);
        }

        $car = Car::query()->create([
            'detailing_id' => $d->id,
            'owner_id' => null,
            'vin' => $vin,
            'plate' => $plate,
            'plate_region' => $region,
            'make' => trim((string) ($data['make'] ?? '')),
            'model' => trim((string) ($data['model'] ?? '')),
            'year' => VinPlateValidator::normalizeOptionalYear($data['year'] ?? null),
            'mileage_km' => isset($data['mileageKm']) ? (int) $data['mileageKm'] : 0,
            'price_rub' => isset($data['priceRub']) ? (int) $data['priceRub'] : 0,
            'color' => trim((string) ($data['color'] ?? '')),
            'city' => trim((string) ($data['city'] ?? '')),
            'hero' => null,
            'segment' => trim((string) ($data['segment'] ?? 'mass')) ?: 'mass',
            'seller' => ['id' => (string) $d->id, 'name' => $d->name, 'type' => 'service'],
            'owner_phone' => '',
            'client_name' => trim((string) ($data['clientName'] ?? '')),
            'client_phone' => trim((string) ($data['clientPhone'] ?? '')),
            'client_email' => trim((string) ($data['clientEmail'] ?? '')),
            'wash_photos' => [],
        ]);

        if (array_key_exists('hero', $data) && is_string($data['hero']) && trim($data['hero']) !== '') {
            $car->hero = MediaStorage::ingestScalar(
                trim($data['hero']),
                null,
                'cars/'.$car->id,
                'hero',
            );
            $car->save();
        }

        ServiceClients::saveContacts($d, $car, [
            'name' => $data['clientName'] ?? '',
            'phone' => $data['clientPhone'] ?? '',
            'email' => $data['clientEmail'] ?? '',
        ]);

        return response()->json(ApiResources::carForDetailing($car->fresh()->load('owner'), $d));
    }

    public function update(Request $request, $id)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $car = DetailingCarAccess::findCarForDetailingEditableOrFail($d, (int) $id);

        $data = $request->all();
        $ownerLinked = $car->owner_id !== null;

        $nextVin = array_key_exists('vin', $data)
            ? VinPlateValidator::normalizeVin(is_string($data['vin'] ?? null) ? trim((string) $data['vin']) : '')
            : (string) ($car->vin ?? '');
        $nextPlate = array_key_exists('plate', $data)
            ? VinPlateValidator::normalizePlateBase(is_string($data['plate'] ?? null) ? trim((string) $data['plate']) : '')
            : (string) ($car->plate ?? '');
        $nextRegion = array_key_exists('plateRegion', $data)
            ? VinPlateValidator::normalizePlateRegion(is_string($data['plateRegion'] ?? null) ? trim((string) $data['plateRegion']) : '')
            : (string) ($car->plate_region ?? '');

        if (array_key_exists('vin', $data) && ($msg = VinPlateValidator::vinError($nextVin))) {
            throw ValidationException::withMessages(['vin' => [$msg]]);
        }
        if (
            (array_key_exists('plate', $data) || array_key_exists('plateRegion', $data))
            && ($msg = VinPlateValidator::ruPlatePairError($nextPlate, $nextRegion))
        ) {
            throw ValidationException::withMessages(['plate' => [$msg]]);
        }

        if (array_key_exists('vin', $data) && (! $ownerLinked || trim((string) ($car->vin ?? '')) === '')) {
            $car->vin = $nextVin;
        }
        if (array_key_exists('plate', $data) && (! $ownerLinked || trim((string) ($car->plate ?? '')) === '')) {
            $car->plate = $nextPlate;
        }
        if (array_key_exists('plateRegion', $data) && (! $ownerLinked || trim((string) ($car->plate_region ?? '')) === '')) {
            $car->plate_region = $nextRegion;
        }

        $map = [
            'make' => 'make',
            'model' => 'model',
            'color' => 'color',
            'city' => 'city',
            'segment' => 'segment',
        ];
        foreach ($map as $json => $col) {
            if (array_key_exists($json, $data)) {
                if ($ownerLinked && trim((string) ($car->{$col} ?? '')) !== '') {
                    continue;
                }
                $car->{$col} = is_string($data[$json]) ? trim($data[$json]) : $data[$json];
            }
        }
        if (array_key_exists('year', $data) && (! $ownerLinked || $car->year === null)) {
            $car->year = VinPlateValidator::normalizeOptionalYear($data['year']);
        }
        if (array_key_exists('mileageKm', $data)) {
            $next = (int) ($data['mileageKm'] ?? 0);
            $floor = max((int) ($car->mileage_km ?? 0), CarMileageSync::maxMileageAmongFinalizedEvents((int) $car->id));
            if ($next < $floor) {
                throw ValidationException::withMessages([
                    'mileageKm' => ['Не меньше '.$floor.' км — по сохранённым визитам в истории.'],
                ]);
            }
            $car->mileage_km = $next;
        }
        if (array_key_exists('priceRub', $data)) {
            $car->price_rub = (int) ($data['priceRub'] ?? 0);
        }
        if (array_key_exists('seller', $data)) {
            $car->seller = $data['seller'];
        }
        if (array_key_exists('ownerPhone', $data)) {
            $car->owner_phone = trim((string) $data['ownerPhone']);
        }
        $contactFields = ['name' => 'clientName', 'phone' => 'clientPhone', 'email' => 'clientEmail'];
        $contacts = array_map(static fn (string $key) => trim((string) ($data[$key] ?? '')), array_filter(
            $contactFields,
            static fn (string $key) => array_key_exists($key, $data),
        ));
        // Поля авто пока читают поиск дублей и админка; писать в них может только домашний сервис.
        if (DetailingCarAccess::detailingOwnsCarRow($d, $car)) {
            foreach ($contacts as $field => $value) {
                $car->{'client_'.$field} = $value;
            }
        }
        if (array_key_exists('hero', $data) && (! $ownerLinked || trim((string) ($car->hero ?? '')) === '')) {
            $raw = is_string($data['hero'] ?? null) ? trim((string) $data['hero']) : '';
            $car->hero = MediaStorage::ingestScalar(
                $raw === '' ? null : $raw,
                $car->hero,
                'cars/'.$car->id,
                'hero',
            );
        }
        if (array_key_exists('washPhotos', $data) && is_array($data['washPhotos'])) {
            $car->wash_photos = MediaStorage::ingestWashPhotoList(
                $data['washPhotos'],
                $car->wash_photos,
                (int) $car->id,
            );
        }
        $car->save();
        if ($contacts !== []) {
            $client = ServiceClients::currentLink($d->id, $car->id)?->client;
            ServiceClients::saveContacts($d, $car, $contacts + ($client?->only(['name', 'phone', 'email']) ?? []));
        }

        return response()->json(ApiResources::carForDetailing($car->fresh()->load('owner'), $d));
    }

    public function destroy(Request $request, $id, RemoveCarFromDetailingCabinet $removeFromDetailingCabinet)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $removeFromDetailingCabinet->handle($d, (int) $id);

        return response()->json(['ok' => true]);
    }

    /**
     * Перенос карточки из личного гаража владельца в кабинет партнёрского сервиса (тот же VIN, проверка года/города).
     */
    public function linkFromPersonalGarage(Request $request)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $data = $request->validate([
            'carId' => ['required'],
            'year' => ['nullable', 'string'],
            'city' => ['nullable', 'string'],
        ]);

        $carId = (int) $data['carId'];
        $car = Car::query()->with('detailing')->findOrFail($carId);

        if (! $car->owner_id) {
            throw ValidationException::withMessages([
                'carId' => ['Карточка без владельца — привязка из гаража недоступна.'],
            ]);
        }
        if (! OwnerGarageCar::isGarageOnly($car)) {
            throw ValidationException::withMessages([
                'carId' => ['Доступно только для авто из личного гаража владельца. У другого сервиса создайте новую карточку или дождитесь заявки клиента.'],
            ]);
        }
        if ((int) $car->detailing_id === (int) $d->id) {
            throw ValidationException::withMessages([
                'carId' => ['Эта карточка уже в вашем кабинете.'],
            ]);
        }

        $year = trim((string) ($data['year'] ?? ''));
        $city = trim((string) ($data['city'] ?? ''));
        if (! CarGarageMerge::verifyCompactEvidence($car, $year, $city)) {
            throw ValidationException::withMessages([
                'year' => ['Укажите год и/или город как в карточке владельца (хотя бы одно совпадение).'],
            ]);
        }

        CarGarageMerge::attachPersonalGarageCarToDetailing($car, (int) $d->id);
        ServiceClients::connectOwner((int) $d->id, $car, $car->owner);

        return response()->json(ApiResources::carForDetailing($car->fresh()->load('owner'), $d));
    }
}
