<?php

namespace App\Services;

use App\Http\Support\CarMileageSync;
use App\Models\Car;
use App\Models\CarEvent;
use Illuminate\Support\Carbon;
use App\Models\CarMaintenance;
use Illuminate\Support\Str;

class CarMaintenanceService
{
    public const CATEGORIES = ['oil', 'inspection', 'wash'];

    public function mileage(Car $car): int
    {
        return max((int) $car->mileage_km, CarMileageSync::maxMileageAmongFinalizedEvents((int) $car->id));
    }

    /** Caller holds the car row lock, shared with updates and completion. */
    public function initialize(Car $car): void
    {
        $mileage = $this->mileage($car);
        foreach (self::CATEGORIES as $category) {
            CarMaintenance::query()->firstOrCreate(
                ['car_id' => $car->id, 'category' => $category],
                [
                    'completed_at' => now(),
                    'completed_mileage_km' => $mileage,
                    'interval_months' => $category === 'oil' ? 6 : ($category === 'inspection' ? 3 : null),
                    'interval_days' => $category === 'wash' ? 14 : null,
                    'interval_km' => $category === 'oil' ? 7500 : null,
                    'cycle_id' => (string) Str::uuid(),
                ],
            );
        }
    }

    public function resource(CarMaintenance $maintenance, int $mileage): array
    {
        $start = $maintenance->completed_at->copy();
        $due = $maintenance->interval_months
            ? $start->copy()->addMonthsNoOverflow($maintenance->interval_months)
            : $start->copy()->addDays($maintenance->interval_days);
        $duration = max(1, $due->timestamp - $start->timestamp);
        $timeLeft = ($due->timestamp - now()->timestamp) / $duration;
        $remainingKm = $maintenance->interval_km === null ? null : max(
            0, $maintenance->interval_km - max(0, $mileage - $maintenance->completed_mileage_km),
        );
        $fraction = $remainingKm === null ? $timeLeft : min($timeLeft, $remainingKm / $maintenance->interval_km);
        $fraction = max(0, min(1, $fraction));
        $percent = round($fraction * 100, 1);
        $status = $percent <= 10 ? 'red' : ($percent <= 30 ? 'yellow' : 'green');

        $reminderPercent = $maintenance->reminder_percent ?? 20;

        return [
            'key' => $maintenance->category,
            'completedAt' => $start->toISOString(),
            'completedMileageKm' => $maintenance->completed_mileage_km,
            'intervalMonths' => $maintenance->interval_months,
            'intervalDays' => $maintenance->interval_days,
            'intervalKm' => $maintenance->interval_km,
            'remainingPercent' => $percent,
            'status' => $status,
            'dueAt' => $due->toISOString(),
            'remainingKm' => $remainingKm,
            'reminderPercent' => $reminderPercent,
            'reminderAt' => $start->copy()->addSeconds((int) floor($duration * (1 - $reminderPercent / 100)))->toISOString(),
            'reminderDue' => $percent <= $reminderPercent,
            'cycleId' => $maintenance->cycle_id,
        ];
    }

    /** Called under the car lock, in the same transaction as the maintenance change. */
    public function recordHistory(Car $car, CarMaintenance $maintenance, Carbon $previousAt, bool $complete): void
    {
        $event = $maintenance->last_event_id
            ? CarEvent::query()->where('car_id', $car->id)->where('owner_id', $car->owner_id)
                ->where('source', 'owner')->find($maintenance->last_event_id)
            : null;
        // A later service day starts a new visit; corrections to the last service update its visit.
        if ($complete || $maintenance->completed_at->copy()->startOfDay()->gt($previousAt->copy()->startOfDay())) {
            $event = null;
        }
        if ($event) {
            $event->update([
                'at' => $maintenance->completed_at,
                'mileage_km' => $maintenance->completed_mileage_km,
            ]);
        } else {
            $label = ['oil' => 'Замена масла / ТО', 'inspection' => 'Тех. осмотр', 'wash' => 'Мойка / Детейлинг'][$maintenance->category];
            $event = CarEvent::query()->create([
                'car_id' => $car->id,
                'owner_id' => $car->owner_id,
                'source' => 'owner',
                'is_draft' => false,
                'at' => $maintenance->completed_at,
                'mileage_km' => $maintenance->completed_mileage_km,
                'type' => 'visit',
                'title' => $label,
                'services' => [],
                'maintenance_services' => [],
            ]);
        }
        $maintenance->last_event_id = $event->id;
    }

    public function forCar(Car $car, bool $canEdit): array
    {
        $mileage = $this->mileage($car);
        $items = CarMaintenance::query()->where('car_id', $car->id)->get()->keyBy('category');

        return [
            'carId' => (string) $car->id,
            'canEdit' => $canEdit,
            'currentMileageKm' => $mileage,
            'items' => collect(self::CATEGORIES)->map(fn (string $category) => $this->resource($items[$category], $mileage))->all(),
        ];
    }
}
