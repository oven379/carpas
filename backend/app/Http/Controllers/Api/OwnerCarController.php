<?php

namespace App\Http\Controllers\Api;

use Illuminate\Support\Facades\DB;
use App\Models\DetailingClient;
use App\Models\QrInvite;
use App\Application\Cars\RemoveCarFromOwnerGarage;
use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\ApiResources;
use App\Http\Support\CarGarageMerge;
use App\Http\Support\CarMileageSync;
use App\Http\Support\MediaStorage;
use App\Http\Support\PendingOwnerPool;
use App\Http\Support\VinPlateValidator;
use App\Models\Car;
use App\Models\Owner;
use Illuminate\Http\Request;
use App\Services\TelegramNotifier;
use Illuminate\Validation\ValidationException;

class OwnerCarController extends Controller
{
    /** Не даём двум карточкам одного владельца с тем же VIN или той же парой госномер+регион. */
    private function assertOwnerCarIdentifiersUnique(Owner $owner, string $vin, string $plate, string $region, ?int $exceptCarId = null): void
    {
        $vin = trim($vin);
        $plate = trim($plate);
        $region = trim($region);

        if ($vin !== '') {
            $q = Car::query()
                ->where('owner_id', $owner->id)
                ->whereRaw('lower(trim(vin)) = ?', [mb_strtolower($vin, 'UTF-8')]);
            if ($exceptCarId !== null) {
                $q->where('id', '!=', $exceptCarId);
            }
            if ($q->exists()) {
                throw ValidationException::withMessages([
                    'vin' => ['У вас уже есть автомобиль с таким VIN. Откройте существующую карточку или укажите другой VIN.'],
                ]);
            }
        }

        if ($plate !== '' && $region !== '') {
            $q = Car::query()
                ->where('owner_id', $owner->id)
                ->whereRaw('lower(trim(plate)) = ?', [mb_strtolower($plate, 'UTF-8')])
                ->whereRaw('lower(trim(plate_region)) = ?', [mb_strtolower($region, 'UTF-8')]);
            if ($exceptCarId !== null) {
                $q->where('id', '!=', $exceptCarId);
            }
            if ($q->exists()) {
                throw ValidationException::withMessages([
                    'plate' => ['У вас уже есть автомобиль с таким госномером. Откройте существующую карточку или исправьте номер.'],
                ]);
            }
        }
    }

    /** Один VIN — один владелец: машину из чужого гаража не завести второй раз (docs/FLOWS.md). */
    private function assertVinNotInOtherGarage(Owner $owner, string $vin, ?int $exceptCarId = null): void
    {
        $vin = mb_strtolower(trim($vin), 'UTF-8');
        if ($vin === '') {
            return;
        }
        $poolId = PendingOwnerPool::detailingId();
        $taken = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [$vin])
            ->when($exceptCarId, static fn ($q) => $q->whereKeyNot($exceptCarId))
            ->where(static fn ($q) => $q
                ->where(static fn ($q) => $q->whereNotNull('owner_id')->where('owner_id', '!=', $owner->id))
                ->when($poolId, static fn ($q) => $q->orWhere('detailing_id', $poolId)))
            ->exists();
        if ($taken) {
            throw ValidationException::withMessages([
                'vin' => ['По этому VIN машина уже привязана к владельцу в КарПас. Добавить её к себе нельзя.'],
            ]);
        }
    }

    public function index(Request $request)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $cars = Car::query()
            ->where('owner_id', $owner->id)
            ->with('owner')
            ->orderByDesc('updated_at')
            ->get();

        $cars->loadMax(['events as finalized_mileage_max' => fn ($q) => $q->where('is_draft', false)], 'mileage_km');

        return response()->json($cars->map(fn ($c) => ApiResources::carForOwner($c))->values());
    }

    public function show(Request $request, $id)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = Car::query()->where('owner_id', $owner->id)->with('owner')->findOrFail($id);

        return response()->json(ApiResources::carForOwner($car));
    }

    public function store(Request $request)
    {
        /** @var Owner $owner */
        $owner = $request->user();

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
            'legalConsentAccepted' => ['accepted'],
        ]);

        $vin = VinPlateValidator::normalizeVin(trim((string) ($data['vin'] ?? '')));
        $plate = VinPlateValidator::normalizePlateBase(trim((string) ($data['plate'] ?? '')));
        $region = VinPlateValidator::normalizePlateRegion(trim((string) ($data['plateRegion'] ?? '')));
        if ($msg = VinPlateValidator::vinError($vin)) {
            throw ValidationException::withMessages(['vin' => [$msg]]);
        }
        if ($msg = VinPlateValidator::ruPlatePairError($plate, $region)) {
            throw ValidationException::withMessages(['plate' => [$msg]]);
        }

        $this->assertOwnerCarIdentifiersUnique($owner, $vin, $plate, $region, null);
        $this->assertVinNotInOtherGarage($owner, $vin);

        $car = Car::query()->create([
            'detailing_id' => null,
            'owner_id' => $owner->id,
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
            'seller' => ['name' => 'Владелец', 'type' => 'owner'],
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

        CarGarageMerge::mergeOrphanStudioCarsByVinIntoOwnerCar($car->fresh());
        ServiceClients::syncCarOwner($car, $owner);

        $carLabel = trim("{$car->make} {$car->model}") ?: 'Авто';
        app(TelegramNotifier::class)->send(
            "🚗 Добавлено авто\n{$carLabel}".($car->year ? ", {$car->year}" : '')
        );

        return response()->json(ApiResources::carForOwner($car->fresh()->load('owner')));
    }

    public function update(Request $request, $id)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = Car::query()->where('owner_id', $owner->id)->with('owner')->findOrFail($id);

        $data = $request->all();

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
        if (mb_strtolower($nextVin, 'UTF-8') !== mb_strtolower(trim((string) $car->vin), 'UTF-8')) {
            $this->assertVinNotInOtherGarage($owner, $nextVin, (int) $car->id);
        }
        if (
            (array_key_exists('plate', $data) || array_key_exists('plateRegion', $data))
            && ($msg = VinPlateValidator::ruPlatePairError($nextPlate, $nextRegion))
        ) {
            throw ValidationException::withMessages(['plate' => [$msg]]);
        }

        if (array_key_exists('vin', $data)) {
            $car->vin = $nextVin;
        }
        if (array_key_exists('plate', $data)) {
            $car->plate = $nextPlate;
        }
        if (array_key_exists('plateRegion', $data)) {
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
                $car->{$col} = is_string($data[$json]) ? trim($data[$json]) : $data[$json];
            }
        }
        if (array_key_exists('year', $data)) {
            $car->year = VinPlateValidator::normalizeOptionalYear($data['year']);
        }
        if (array_key_exists('mileageKm', $data)) {
            CarMileageSync::setManual($car, (int) ($data['mileageKm'] ?? 0));
        }
        if (array_key_exists('priceRub', $data)) {
            $car->price_rub = (int) ($data['priceRub'] ?? 0);
        }
        if (array_key_exists('hero', $data)) {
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

        $this->assertOwnerCarIdentifiersUnique(
            $owner,
            (string) ($car->vin ?? ''),
            (string) ($car->plate ?? ''),
            (string) ($car->plate_region ?? ''),
            (int) $car->id,
        );

        $car->save();

        CarGarageMerge::mergeOrphanStudioCarsByVinIntoOwnerCar($car->fresh());
        ServiceClients::syncCarOwner($car, $owner);

        return response()->json(ApiResources::carForOwner($car->fresh()->load('owner')));
    }

    /**
     * Шаг добавления авто в гараж: по полному VIN — нет / «сирота» / уже у владельца.
     */
    public function lookupForAdd(Request $request)
    {
        $vin = VinPlateValidator::normalizeVin(trim((string) $request->query('vin', '')));
        if ($msg = VinPlateValidator::vinError($vin)) {
            throw ValidationException::withMessages(['vin' => [$msg]]);
        }
        if (strlen($vin) !== 17) {
            throw ValidationException::withMessages(['vin' => ['Укажите полный VIN из 17 символов.']]);
        }

        $car = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [mb_strtolower($vin, 'UTF-8')])
            ->with('owner')
            ->first();

        if (! $car instanceof Car) {
            return response()->json(['status' => 'not_found']);
        }
        if ($car->owner_id !== null) {
            return response()->json(['status' => 'claimed']);
        }
        if ($car->detailing_id !== null && PendingOwnerPool::isPoolDetailingId((int) $car->detailing_id)) {
            return response()->json(['status' => 'claimed']);
        }

        // Владелец сам ввёл этот VIN, поэтому его можно вернуть целиком; контакты и прочее скрыты.
        $orphan = ApiResources::carSearchResult($car);
        $orphan['vin'] = (string) $car->vin;

        return response()->json([
            'status' => 'orphan',
            'car' => $orphan,
        ]);
    }

    /**
     * Привязать существующую «сетевую» карточку без владельца к текущему аккаунту.
     */
    public function attachExisting(Request $request)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $data = $request->validate(['carId' => ['required', 'integer']]);
        $car = Car::query()->with('owner')->findOrFail($data['carId']);
        $this->attachCarToOwner($owner, $car);

        return response()->json(ApiResources::carForOwner($car->fresh()->load('owner')));
    }

    /**
     * Человек отсканировал QR сервиса: авто попадает в его гараж, а он становится тем самым клиентом сервиса.
     */
    public function acceptQr(Request $request, $token)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $invite = QrInvite::query()->where('token', (string) $token)->where('kind', QrInvite::KIND_SERVICE_CLIENT)->firstOrFail();
        $car = Car::query()->with('owner')->findOrFail($invite->car_id);
        if ((int) $car->owner_id === (int) $owner->id) {
            return response()->json(ApiResources::carForOwner($car->load('owner')));
        }
        if ($invite->status() !== 'active') {
            return response()->json(['message' => 'Код устарел. Попросите сервис показать новый.'], 410);
        }

        DB::transaction(function () use ($owner, $car, $invite) {
            $this->attachCarToOwner($owner, $car);
            $client = $invite->detailing_client_id ? DetailingClient::query()->find($invite->detailing_client_id) : null;
            if ($client !== null && ($client->owner_id === null || (int) $client->owner_id === (int) $owner->id)) {
                ServiceClients::bindOwner($client, $owner);
            } elseif ($invite->detailing_id !== null) {
                ServiceClients::connectOwner((int) $invite->detailing_id, $car->fresh(), $owner);
            }
            $invite->update(['used_at' => now()]);
        });

        return response()->json(ApiResources::carForOwner($car->fresh()->load('owner')));
    }

    /** Привязать к владельцу авто без владельца (по VIN или по QR сервиса). */
    private function attachCarToOwner(Owner $owner, Car $car): void
    {
        if ($car->owner_id !== null) {
            throw ValidationException::withMessages(['carId' => ['Автомобиль уже привязан к владельцу.']]);
        }
        if ($car->detailing_id !== null && PendingOwnerPool::isPoolDetailingId((int) $car->detailing_id)) {
            throw ValidationException::withMessages(['carId' => ['Карточка зарезервирована до регистрации получателя.']]);
        }

        $this->assertOwnerCarIdentifiersUnique(
            $owner,
            (string) ($car->vin ?? ''),
            (string) ($car->plate ?? ''),
            (string) ($car->plate_region ?? ''),
            null,
        );
        $this->assertVinNotInOtherGarage($owner, (string) ($car->vin ?? ''), (int) $car->id);

        // Сервисы карточки остаются с ней связаны и дальше видят машину.
        $car->owner_id = $owner->id;
        $car->pending_owner_email = null;
        $car->save();

        CarGarageMerge::mergeOrphanStudioCarsByVinIntoOwnerCar($car->fresh());
        CarGarageMerge::mergeOwnerPersonalDuplicatesIntoCar($car->fresh(), $owner);
        ServiceClients::syncCarOwner($car, $owner);
    }

    /**
     * Убрать авто из гаража владельца: карточка остаётся в сети без владельца, другой пользователь сможет привязать её снова.
     */
    public function unlink(Request $request, $id)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = Car::query()->where('owner_id', $owner->id)->findOrFail($id);

        ServiceClients::releaseOwner($car, (int) $owner->id);
        $car->owner_id = null;
        $car->pending_owner_email = null;
        $car->save();

        return response()->json(ApiResources::carForOwner($car->fresh()->load('owner')));
    }

    public function destroy(Request $request, $id, RemoveCarFromOwnerGarage $removeFromOwnerGarage)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = Car::query()->where('owner_id', $owner->id)->findOrFail($id);

        $removeFromOwnerGarage->handle($owner, $car);

        return response()->json(['ok' => true]);
    }
}
