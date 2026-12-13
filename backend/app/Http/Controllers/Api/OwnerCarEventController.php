<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Support\ApiResources;
use App\Http\Support\CareTips;
use App\Http\Support\CarMileageSync;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Owner;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class OwnerCarEventController extends Controller
{
    private const OWNER_CARE_TIPS_NONSPACE_MAX = 300;

    /** @param  array<string, mixed>|null  $normalized  результат CareTips::normalize */
    private static function assertOwnerVisitCareTipsNonSpaceLimit(?array $normalized): void
    {
        if ($normalized === null) {
            return;
        }
        $chunks = [trim((string) ($normalized['important'] ?? ''))];
        foreach ($normalized['tips'] ?? [] as $t) {
            $chunks[] = trim((string) $t);
        }
        foreach ($chunks as $chunk) {
            if ($chunk === '') {
                continue;
            }
            $nonSpace = preg_replace('/\s+/u', '', $chunk);
            if (mb_strlen($nonSpace) > self::OWNER_CARE_TIPS_NONSPACE_MAX) {
                throw new HttpResponseException(response()->json([
                    'message' => 'Совет к визиту: не более 300 символов без пробелов.',
                ], 422));
            }
        }
    }

    private function assertOwnerCar(Owner $owner, $carId): Car
    {
        return Car::query()->where('owner_id', $owner->id)->findOrFail($carId);
    }

    public function index(Request $request, $carId)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = $this->assertOwnerCar($owner, $carId);

        $events = CarEvent::query()
            ->with('detailing')
            ->where('car_id', $car->id)
            ->where(function ($q) use ($owner) {
                $q->where('is_draft', false)
                    ->orWhere(function ($draft) use ($owner) {
                        $draft->where('source', 'owner')
                            ->where('owner_id', $owner->id)
                            ->where('is_draft', true);
                    });
            })
            ->orderByDesc('is_draft')
            ->orderByDesc('at')
            ->get();

        return response()->json($events->map(fn ($e) => ApiResources::event($e))->values());
    }

    public function store(Request $request, $carId)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = $this->assertOwnerCar($owner, $carId);

        $data = $request->validate([
            'at' => ['nullable', 'string'],
            'type' => ['nullable', 'string'],
            'title' => ['nullable', 'string'],
            'mileageKm' => ['nullable'],
            'priceRub' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'services' => ['nullable', 'array'],
            'maintenanceServices' => ['nullable', 'array'],
            'note' => ['nullable', 'string'],
            'careTips' => ['nullable', 'array'],
            'isDraft' => ['nullable'],
        ]);

        $care = CareTips::normalize($data['careTips'] ?? null);
        self::assertOwnerVisitCareTipsNonSpaceLimit($care);

        $isDraft = $request->boolean('isDraft');
        $incomingKm = isset($data['mileageKm']) ? (int) $data['mileageKm'] : 0;
        if (! $isDraft) {
            CarMileageSync::assertVisitMileage($car, $data['at'] ?? null, $incomingKm);
        }

        if ($isDraft) {
            $existing = CarEvent::query()
                ->where('owner_id', $owner->id)
                ->where('car_id', $car->id)
                ->where('source', 'owner')
                ->where('is_draft', true)
                ->orderByDesc('updated_at')
                ->first();
            if ($existing) {
                return response()->json(ApiResources::event($existing));
            }
        }

        $evt = CarEvent::query()->create([
            'detailing_id' => null,
            'car_id' => $car->id,
            'owner_id' => $owner->id,
            'source' => 'owner',
            'is_draft' => $isDraft,
            'at' => $data['at'] ?? now()->toISOString(),
            'type' => $data['type'] ?? 'visit',
            'title' => trim((string) ($data['title'] ?? '')),
            'mileage_km' => $incomingKm,
            'price_rub' => isset($data['priceRub']) ? (int) $data['priceRub'] : null,
            'services' => $data['services'] ?? [],
            'maintenance_services' => $data['maintenanceServices'] ?? [],
            'note' => $data['note'] ?? null,
            'care_tips' => $care,
        ]);

        if (! $isDraft) {
            CarMileageSync::recalculate($car->fresh());
        }

        return response()->json(ApiResources::event($evt));
    }

    public function update(Request $request, $carId, $id)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = $this->assertOwnerCar($owner, $carId);
        $evt = CarEvent::query()->where('car_id', $car->id)->where('id', $id)->firstOrFail();
        if ($evt->source !== 'owner') {
            abort(403);
        }
        $wasDraft = (bool) $evt->is_draft;

        $data = $request->all();
        if (array_key_exists('at', $data)) {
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
        if (array_key_exists('priceRub', $data)) {
            $price = $data['priceRub'];
            if ($price !== null && $price !== '' && (! is_numeric($price) || (int) $price < 0 || (int) $price > 100000000)) {
                throw ValidationException::withMessages(['priceRub' => 'Укажите стоимость в рублях.']);
            }
            $evt->price_rub = $price === null || $price === '' ? null : (int) $price;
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
        if (array_key_exists('careTips', $data)) {
            $care = CareTips::normalize($data['careTips']);
            self::assertOwnerVisitCareTipsNonSpaceLimit($care);
            $evt->care_tips = $care;
        }
        if (array_key_exists('isDraft', $data)) {
            $evt->is_draft = $request->boolean('isDraft');
        }

        if (! $evt->is_draft && ($wasDraft || array_key_exists('mileageKm', $data) || array_key_exists('at', $data))) {
            CarMileageSync::assertVisitMileage($car, $evt->at, (int) $evt->mileage_km, (int) $evt->id);
        }

        $evt->save();

        if (! $evt->is_draft) {
            CarMileageSync::recalculate($car->fresh());
        }

        return response()->json(ApiResources::event($evt->fresh()));
    }

    public function destroy(Request $request, $carId, $id)
    {
        /** @var Owner $owner */
        $owner = $request->user();
        $car = $this->assertOwnerCar($owner, $carId);
        $evt = CarEvent::query()->where('car_id', $car->id)->where('id', $id)->firstOrFail();
        if ($evt->source !== 'owner') {
            abort(403);
        }
        $evt->delete();
        CarMileageSync::recalculate($car->fresh());

        return response()->json(['ok' => true]);
    }
}
