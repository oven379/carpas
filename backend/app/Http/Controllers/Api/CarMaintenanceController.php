<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\CarMaintenance;
use App\Models\Owner;
use App\Services\CarMaintenanceService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CarMaintenanceController extends Controller
{
    public function show(Request $request, int $carId, CarMaintenanceService $service)
    {
        return DB::transaction(function () use ($request, $carId, $service) {
            $owner = $request->user() instanceof Owner;
            if ($owner) {
                $car = Car::query()->where('owner_id', $request->user()->id)->lockForUpdate()->findOrFail($carId);
            } else {
                $car = Car::query()->lockForUpdate()->findOrFail($carId);
                abort_unless(DetailingCarAccess::detailingMayViewCar($request->user(), $car), 404);
            }
            $service->initialize($car);

            return response()->json($service->forCar($car, $owner));
        }, 3);
    }

    public function update(Request $request, int $carId, string $category, CarMaintenanceService $service)
    {
        return $this->change($request, $carId, $category, $service, false);
    }

    public function complete(Request $request, int $carId, string $category, CarMaintenanceService $service)
    {
        return $this->change($request, $carId, $category, $service, true);
    }

    private function change(Request $request, int $carId, string $category, CarMaintenanceService $service, bool $complete)
    {
        abort_unless(in_array($category, CarMaintenanceService::CATEGORIES, true), 404);

        return DB::transaction(function () use ($request, $carId, $category, $service, $complete) {
            $car = Car::query()->where('owner_id', $request->user()->id)->lockForUpdate()->findOrFail($carId);
            $service->initialize($car);
            $currentMileage = $service->mileage($car);
            $data = $request->validate([
                'completedAt' => ['sometimes', 'required', 'date', 'before_or_equal:now'],
                'completedMileageKm' => ['sometimes', 'required', 'integer', 'min:0', 'max:'.$currentMileage],
                'intervalMonths' => ['sometimes', $category === 'oil' && ! $complete ? 'required' : 'prohibited', 'integer', 'min:1', 'max:36'],
                'intervalKm' => ['sometimes', $category === 'oil' ? 'required' : 'prohibited', 'integer', 'min:100', 'max:100000'],
                'intervalDays' => ['prohibited'],
                'reminderPercent' => ['sometimes', 'required', 'integer', 'min:1', 'max:100'],
                'cycleId' => [$complete ? 'required' : 'sometimes', 'uuid'],
            ]);
            $maintenance = CarMaintenance::query()->where('car_id', $car->id)->where('category', $category)->firstOrFail();
            if (isset($data['cycleId']) && $data['cycleId'] !== $maintenance->cycle_id) {
                if ($complete && $data['cycleId'] === $maintenance->last_completed_cycle_id) {
                    return response()->json($service->forCar($car, true));
                }

                return response()->json(['code' => 'maintenance_cycle_changed', 'message' => 'Данные обслуживания обновились. Обновите страницу.'], 409);
            }

            $previousAt = $maintenance->completed_at->copy();
            $maintenance->fill([
                'completed_at' => isset($data['completedAt']) ? Carbon::parse($data['completedAt'])->utc() : ($complete ? now() : $maintenance->completed_at),
                'completed_mileage_km' => $data['completedMileageKm'] ?? ($complete ? $currentMileage : $maintenance->completed_mileage_km),
                'interval_months' => $data['intervalMonths'] ?? $maintenance->interval_months,
                'interval_km' => $data['intervalKm'] ?? $maintenance->interval_km,
                'reminder_percent' => $data['reminderPercent'] ?? $maintenance->reminder_percent,
            ]);
            if ($complete || $maintenance->isDirty(['completed_at', 'completed_mileage_km'])) {
                $service->recordHistory($car, $maintenance, $previousAt, $complete);
            }
            if ($complete || $maintenance->isDirty(['completed_at', 'completed_mileage_km', 'interval_months', 'interval_km'])) {
                $maintenance->last_completed_cycle_id = $complete ? $data['cycleId'] : null;
                $maintenance->cycle_id = (string) Str::uuid();
            }
            if ($maintenance->isDirty()) {
                $maintenance->save();
            }

            return response()->json($service->forCar($car, true));
        }, 3);
    }
}
