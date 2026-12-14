<?php

namespace App\Http\Controllers\Api;

use Illuminate\Support\Carbon;
use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\ApiResources;
use App\Http\Support\CareTips;
use App\Http\Support\CarMileageSync;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Services\InternalNotificationService;
use App\Services\NotificationPush;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class CarEventController extends Controller
{
    private function assertDetailingOwnsServiceEvent(Detailing $d, CarEvent $evt): void
    {
        if (($evt->source ?? '') !== 'service') {
            throw new HttpResponseException(response()->json([
                'message' => 'Сервис может изменять только записи, созданные сервисом.',
            ], 403));
        }
        if ((int) $evt->detailing_id !== (int) $d->id) {
            throw new HttpResponseException(response()->json(['message' => 'Нет доступа к записи.'], 403));
        }
    }

    private function assertDetailingMayEditFinalizedServiceVisit(Detailing $d, CarEvent $evt): void
    {
        $this->assertDetailingOwnsServiceEvent($d, $evt);
        $at = $evt->at;
        if (! $at) {
            throw new HttpResponseException(response()->json(['message' => 'У визита не задана дата.'], 422));
        }
        // Правка — только в день, когда визит внесли: дата визита может быть в прошлом (до месяца).
        $tz = (string) config('app.visit_edit_timezone', 'Europe/Moscow');
        $enteredDay = ($evt->created_at ?? $at)->copy()->timezone($tz)->format('Y-m-d');
        $today = now()->timezone($tz)->format('Y-m-d');
        if ($enteredDay !== $today) {
            throw new HttpResponseException(response()->json([
                'message' => 'Визит можно править только в день, когда его внесли.',
            ], 403));
        }
    }

    /** Дата визита сервиса: от месяца назад до сегодня (по Москве). */
    private function assertServiceVisitDate(?string $at): void
    {
        if ($at === null || trim($at) === '') {
            return;
        }
        $tz = (string) config('app.visit_edit_timezone', 'Europe/Moscow');
        try {
            $day = Carbon::parse($at)->timezone($tz)->startOfDay();
        } catch (\Throwable) {
            throw new HttpResponseException(response()->json(['message' => 'Неверная дата визита.'], 422));
        }
        $today = now()->timezone($tz)->startOfDay();
        if ($day->gt($today) || $day->lt($today->copy()->subMonthNoOverflow())) {
            throw new HttpResponseException(response()->json([
                'message' => 'Дату визита можно поставить от месяца назад до сегодня.',
            ], 422));
        }
    }

    private function assertDetailingMayMutateServiceVisit(Detailing $d, CarEvent $evt): void
    {
        $this->assertDetailingMayEditFinalizedServiceVisit($d, $evt);
    }

    /** Заголовок и хотя бы одна услуга — обязательны для визита сервиса. */
    private function assertServiceVisitPayload(string $title, array $services, array $maintenanceServices): void
    {
        if (trim($title) === '') {
            throw new HttpResponseException(response()->json([
                'message' => 'Укажите заголовок визита перед сохранением.',
            ], 422));
        }
        if (count($services) + count($maintenanceServices) < 1) {
            throw new HttpResponseException(response()->json([
                'message' => 'Выберите хотя бы одну услугу (детейлинг или ТО) перед сохранением.',
            ], 422));
        }
    }

    public function index(Request $request, $carId)
    {
        /** @var Detailing $d */
        $d = $request->user();
        DetailingCarAccess::findCarForDetailingOrFail($d, (int) $carId);

        $events = CarEvent::query()
            ->with('detailing')
            ->where('detailing_id', $d->id)
            ->where('car_id', $carId)
            ->where('source', 'service')
            ->where('is_draft', false)
            ->orderByDesc('at')
            ->get();

        return response()->json($events->map(fn ($e) => ApiResources::event($e, true))->values());
    }

    public function store(Request $request, $carId)
    {
        return DB::transaction(fn () => $this->storeVisit($request, $carId));
    }

    private function storeVisit(Request $request, $carId)
    {
        /** @var Detailing $d */
        $d = $request->user();

        $data = $request->validate([
            'at' => ['nullable', 'string'],
            'type' => ['nullable', 'string'],
            'title' => ['nullable', 'string'],
            'mileageKm' => ['nullable'],
            'price' => ['nullable', 'string', 'max:100'],
            'services' => ['nullable', 'array'],
            'maintenanceServices' => ['nullable', 'array'],
            'note' => ['nullable', 'string'],
            'reason' => ['nullable', 'string', 'max:1000'],
            'specialNotes' => ['nullable', 'string', 'max:3000'],
            'masterName' => ['nullable', 'string', 'max:255'],
            'workItems' => ['nullable', 'array'],
            'partsItems' => ['nullable', 'array'],
            'warrantyText' => ['nullable', 'string', 'max:5000'],
            'internalNote' => ['nullable', 'string', 'max:1000'],
            'nextContactAt' => ['nullable', 'string'],
            'careTips' => ['nullable', 'array'],
            // Черновиков больше нет: старые клиенты ещё могут прислать isDraft — игнорируем.
            'isDraft' => ['nullable'],
            'allowPublicPhotos' => ['nullable'],
        ]);

        $allowPublic = $request->has('allowPublicPhotos')
            ? $request->boolean('allowPublicPhotos')
            : true;

        $car = DetailingCarAccess::findCarForDetailingOrFail($d, (int) $carId);
        $this->assertServiceVisitDate($data['at'] ?? null);
        $incomingKm = isset($data['mileageKm']) ? (int) $data['mileageKm'] : 0;
        $this->assertServiceVisitPayload(
            (string) ($data['title'] ?? ''),
            is_array($data['services'] ?? null) ? $data['services'] : [],
            is_array($data['maintenanceServices'] ?? null) ? $data['maintenanceServices'] : [],
        );
        CarMileageSync::assertVisitMileage($car, $data['at'] ?? null, $incomingKm);

        $evt = CarEvent::query()->create([
            'detailing_id' => $d->id,
            'detailing_client_id' => ServiceClients::currentLink($d->id, $car->id)?->detailing_client_id,
            'car_id' => $carId,
            'owner_id' => null,
            'source' => 'service',
            'is_draft' => false,
            'allow_public_photos' => $allowPublic,
            'at' => $data['at'] ?? now()->toISOString(),
            'type' => $data['type'] ?? 'visit',
            'title' => trim((string) ($data['title'] ?? '')),
            'mileage_km' => $incomingKm,
            'price' => trim((string) ($data['price'] ?? '')) ?: null,
            'services' => $data['services'] ?? [],
            'maintenance_services' => $data['maintenanceServices'] ?? [],
            'note' => $data['note'] ?? null,
            'reason' => isset($data['reason']) ? trim((string) $data['reason']) : null,
            'special_notes' => isset($data['specialNotes']) ? trim((string) $data['specialNotes']) : null,
            'master_name' => isset($data['masterName']) ? trim((string) $data['masterName']) : null,
            'work_items' => isset($data['workItems']) && is_array($data['workItems']) ? $data['workItems'] : [],
            'parts_items' => isset($data['partsItems']) && is_array($data['partsItems']) ? $data['partsItems'] : [],
            'warranty_text' => isset($data['warrantyText']) ? trim((string) $data['warrantyText']) : null,
            'internal_note' => $data['internalNote'] ?? null,
            'next_contact_at' => $data['nextContactAt'] ?? null,
            'care_tips' => CareTips::normalize($data['careTips'] ?? null),
        ]);

        $this->finishVisit($evt, $car, $d, true);

        return response()->json(ApiResources::event($evt, true));
    }

    public function update(Request $request, $id)
    {
        return DB::transaction(fn () => $this->updateVisit($request, $id));
    }

    private function updateVisit(Request $request, $id)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $evt = CarEvent::query()->where('detailing_id', $d->id)->lockForUpdate()->findOrFail($id);
        DetailingCarAccess::findCarForDetailingOrFail($d, (int) $evt->car_id);

        $this->assertDetailingMayMutateServiceVisit($d, $evt);

        $data = $request->all();
        if (array_key_exists('at', $data)) {
            $this->assertServiceVisitDate($data['at'] === null ? null : (string) $data['at']);
            $evt->at = $data['at'];
        }
        if (array_key_exists('type', $data)) {
            $evt->type = (string) $data['type'];
        }
        if (array_key_exists('title', $data)) {
            $evt->title = trim((string) $data['title']);
        }
        if (array_key_exists('mileageKm', $data)) {
            $evt->mileage_km = (int) $data['mileageKm'];
        }
        if (array_key_exists('price', $data)) {
            $price = trim((string) ($data['price'] ?? ''));
            if (mb_strlen($price) > 100) {
                throw ValidationException::withMessages(['price' => 'Стоимость — не длиннее 100 символов.']);
            }
            $evt->price = $price !== '' ? $price : null;
        }
        if (array_key_exists('services', $data) && is_array($data['services'])) {
            $evt->services = $data['services'];
        }
        if (array_key_exists('maintenanceServices', $data) && is_array($data['maintenanceServices'])) {
            $evt->maintenance_services = $data['maintenanceServices'];
        }
        if (array_key_exists('note', $data)) {
            $evt->note = $data['note'];
        }
        if (array_key_exists('reason', $data)) {
            $evt->reason = $data['reason'] !== null ? trim((string) $data['reason']) : null;
        }
        if (array_key_exists('specialNotes', $data)) {
            $evt->special_notes = $data['specialNotes'] !== null ? trim((string) $data['specialNotes']) : null;
        }
        if (array_key_exists('masterName', $data)) {
            $evt->master_name = $data['masterName'] !== null ? trim((string) $data['masterName']) : null;
        }
        if (array_key_exists('workItems', $data) && is_array($data['workItems'])) {
            $evt->work_items = $data['workItems'];
        }
        if (array_key_exists('partsItems', $data) && is_array($data['partsItems'])) {
            $evt->parts_items = $data['partsItems'];
        }
        if (array_key_exists('warrantyText', $data)) {
            $evt->warranty_text = $data['warrantyText'] !== null ? trim((string) $data['warrantyText']) : null;
        }
        if (array_key_exists('internalNote', $data)) {
            $evt->internal_note = $data['internalNote'];
        }
        if (array_key_exists('nextContactAt', $data)) {
            $evt->next_contact_at = $data['nextContactAt'];
        }
        if (array_key_exists('careTips', $data)) {
            $evt->care_tips = CareTips::normalize($data['careTips']);
        }
        if (array_key_exists('allowPublicPhotos', $data)) {
            $evt->allow_public_photos = $request->boolean('allowPublicPhotos');
        }

        if (array_key_exists('title', $data) || array_key_exists('services', $data) || array_key_exists('maintenanceServices', $data)) {
            $this->assertServiceVisitPayload(
                (string) $evt->title,
                is_array($evt->services) ? $evt->services : [],
                is_array($evt->maintenance_services) ? $evt->maintenance_services : [],
            );
        }

        $car = DetailingCarAccess::findCarForDetailingOrFail($d, (int) $evt->car_id);
        if (array_key_exists('mileageKm', $data) || array_key_exists('at', $data)) {
            CarMileageSync::assertVisitMileage($car, $evt->at, (int) $evt->mileage_km, (int) $evt->id);
        }

        $evt->save();

        $this->finishVisit($evt, $car, $d, false);

        return response()->json(ApiResources::event($evt->fresh(), true));
    }

    private function finishVisit(CarEvent $evt, Car $car, Detailing $detailing, bool $newlyPublished): void
    {
        $car = Car::query()->lockForUpdate()->findOrFail($car->id);
        CarMileageSync::recalculate($car);
        if ($evt->order_number) {
            return;
        }
        $evt->order_number = 'ЗН-'.$evt->id;
        $evt->save();
        if ($newlyPublished && $car->owner_id) {
            $notification = app(InternalNotificationService::class)->createForOwner(
                (int) $car->owner_id,
                'Добавлен новый визит',
                $detailing->name.' · '.$evt->title,
                'service_visit_added',
                [
                    'carId' => (string) $car->id,
                    'eventId' => (string) $evt->id,
                    'carName' => trim($car->make.' '.$car->model),
                ]
            );
            app(NotificationPush::class)->sendAfterResponse($notification);
        }
    }

    public function destroy(Request $request, $id)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $evt = CarEvent::query()->where('detailing_id', $d->id)->findOrFail($id);
        $this->assertDetailingMayMutateServiceVisit($d, $evt);
        $carId = (int) $evt->car_id;
        $evt->delete();
        $car = Car::query()->find($carId);
        if ($car) {
            CarMileageSync::recalculate($car->fresh());
        }

        return response()->json(['ok' => true]);
    }
}
