<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\Owner;
use App\Services\CarMaintenanceService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CarMaintenanceController extends Controller
{
    /** Только чтение: без блокировок и записи, настройки по умолчанию живут в памяти. */
    public function show(Request $request, int $carId, CarMaintenanceService $service)
    {
        $owner = $request->user() instanceof Owner;
        if ($owner) {
            $car = Car::query()->where('owner_id', $request->user()->id)->findOrFail($carId);
        } else {
            $car = Car::query()->findOrFail($carId);
            abort_unless(DetailingCarAccess::detailingMayViewCar($request->user(), $car), 404);
        }

        return response()->json($service->forCar($car, $owner));
    }

    public function update(Request $request, int $carId, string $category, CarMaintenanceService $service)
    {
        return $this->change($request, $carId, $category, $service, false);
    }

    /** «Выполнено сейчас»: новый визит с текущей датой и пробегом. */
    public function complete(Request $request, int $carId, string $category, CarMaintenanceService $service)
    {
        return $this->change($request, $carId, $category, $service, true);
    }

    private function change(Request $request, int $carId, string $category, CarMaintenanceService $service, bool $complete)
    {
        abort_unless(in_array($category, CarMaintenanceService::CATEGORIES, true), 404);

        return DB::transaction(function () use ($request, $carId, $category, $service, $complete) {
            $car = Car::query()->where('owner_id', $request->user()->id)->lockForUpdate()->findOrFail($carId);
            $data = $request->validate([
                'completedAt' => ['sometimes', 'required', 'date', 'before_or_equal:now'],
                'completedMileageKm' => ['sometimes', 'required', 'integer', 'min:0', 'max:100000000'],
                'intervalMonths' => ['prohibited'],
                'intervalKm' => ['sometimes', $category === 'oil' ? 'required' : 'prohibited', 'integer', 'min:100', 'max:100000'],
                'intervalDays' => ['prohibited'],
                'reminderPercent' => ['sometimes', 'required', 'integer', 'min:1', 'max:100'],
                'cycleId' => [$complete ? 'required' : 'sometimes', 'uuid'],
            ]);
            $settings = $service->settingsRow($car, $category);
            $baseline = $service->baselines($car)[$category];
            if (isset($data['cycleId']) && $data['cycleId'] !== $service->cycleId($category, $settings, $baseline)) {
                if ($complete && $data['cycleId'] === $settings->last_completed_cycle_id) {
                    return response()->json($service->forCar($car, true));
                }

                return response()->json(['code' => 'maintenance_cycle_changed', 'message' => 'Данные обслуживания успели обновиться. Обновите страницу, чтобы увидеть актуальную информацию.'], 409);
            }

            $settings->fill([
                'interval_months' => $category === 'oil' ? null : $settings->interval_months,
                'interval_km' => $data['intervalKm'] ?? $settings->interval_km,
                'reminder_percent' => $data['reminderPercent'] ?? $settings->reminder_percent,
            ]);

            if ($complete || isset($data['completedAt']) || isset($data['completedMileageKm'])) {
                $this->writeVisit($car, $category, $service, $baseline, $data, $complete);
            }
            if ($complete) {
                $settings->last_completed_cycle_id = $data['cycleId'];
            }
            if ($settings->isDirty()) {
                $settings->save();
            }

            return response()->json($service->forCar($car, true));
        }, 3);
    }

    private function writeVisit(Car $car, string $category, CarMaintenanceService $service, $baseline, array $data, bool $complete): void
    {
        $editable = ! $complete && $baseline && $service->isEditable($baseline, $car, $category);
        $at = isset($data['completedAt']) ? Carbon::parse($data['completedAt'])->utc() : ($complete ? now() : $baseline?->at?->copy());
        if (! $at) {
            throw ValidationException::withMessages(['completedAt' => ['Укажите дату обслуживания.']]);
        }
        if (! $complete && ! isset($data['completedAt']) && ! $editable) {
            throw ValidationException::withMessages(['completedMileageKm' => [
                'Последнее обслуживание внесено сервисом. Изменить его можно в истории автомобиля.',
            ]]);
        }
        // Исправление визита из плитки — та же или более ранняя дата; более поздняя дата — новый визит.
        $target = $editable && $at->copy()->startOfDay()->lte($baseline->at->copy()->utc()->startOfDay()) ? $baseline : null;
        if (! $target && $baseline && $at->lt($baseline->at)) {
            throw ValidationException::withMessages(['completedAt' => [
                'В истории уже есть обслуживание от '.$baseline->at->format('d.m.Y').'. Укажите эту дату или более позднюю.',
            ]]);
        }

        $mileageKm = $data['completedMileageKm']
            ?? ($complete ? $service->mileage($car) : ($target ? $target->mileage_km : null));
        if ($category === 'oil' && $mileageKm === null) {
            throw ValidationException::withMessages(['completedMileageKm' => ['Укажите пробег при замене масла.']]);
        }
        [$min, $max] = $service->mileageBounds($car, $at, $target?->id);
        if ($mileageKm === null) {
            // Мойка и осмотр без пробега: последнее известное показание на эту дату.
            $mileageKm = $max === null ? max($min, $service->mileage($car)) : $min;
        } else {
            if ($mileageKm < $min || ($max !== null && $mileageKm > $max)) {
                $range = $max === null ? 'не меньше '.number_format($min, 0, '', ' ').' км' : 'от '.number_format($min, 0, '', ' ').' до '.number_format($max, 0, '', ' ').' км';
                throw ValidationException::withMessages(['completedMileageKm' => ['Судя по истории автомобиля, пробег на эту дату — '.$range.'.']]);
            }
        }

        $service->writeVisit($car, $category, $target, $at, $mileageKm);
    }
}
