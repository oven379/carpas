<?php

namespace App\Http\Support;

use App\Models\Car;
use App\Models\CarEvent;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/**
 * Пробег авто = max(ручной ввод в карточке, финальные визиты). Пересчитывается при каждом изменении,
 * поэтому исправленный или удалённый ошибочный визит больше не держит пробег.
 * Визит проверяется по датам: не меньше визитов до него и не больше визитов после.
 */
class CarMileageSync
{
    /** Максимальный пробег среди финальных событий карточки (черновики не учитываются). */
    public static function maxMileageAmongFinalizedEvents(int $carId): int
    {
        return max(0, (int) CarEvent::query()->where('car_id', $carId)->where('is_draft', false)->max('mileage_km'));
    }

    public static function effectiveMileage(Car $car): int
    {
        return max((int) $car->mileage_km, array_key_exists('finalized_mileage_max', $car->getAttributes())
            ? (int) $car->getAttribute('finalized_mileage_max')
            : self::maxMileageAmongFinalizedEvents((int) $car->id));
    }

    public static function recalculate(Car $car): void
    {
        $next = max((int) $car->manual_mileage_km, self::maxMileageAmongFinalizedEvents((int) $car->id));
        if ($next !== (int) $car->mileage_km) {
            $car->mileage_km = $next;
            $car->save();
        }
    }

    /**
     * Ручной ввод в карточке. Владелец (или сервис в карточке без владельца) может и уменьшить, но не ниже визитов;
     * сервис в машине владельца — только увеличить.
     */
    public static function setManual(Car $car, int $km, bool $mayLower = true): void
    {
        $floor = self::maxMileageAmongFinalizedEvents((int) $car->id);
        if (! $mayLower) {
            $floor = max($floor, (int) $car->mileage_km);
        }
        if ($km < $floor) {
            throw ValidationException::withMessages([
                'mileageKm' => ['Не меньше '.$floor.' км — по сохранённым визитам в истории.'],
            ]);
        }
        $car->manual_mileage_km = $km;
        $car->mileage_km = $km;
    }

    /**
     * Допустимый пробег визита на дату: [не меньше визитов до неё, не больше визитов после; null — без верхней границы].
     *
     * @return array{0: int, 1: ?int}
     */
    public static function visitRange(Car $car, CarbonInterface|string|null $at, ?int $exceptEventId = null): array
    {
        $at = $at ? Carbon::parse($at) : now();
        $q = static fn () => CarEvent::query()
            ->where('car_id', $car->id)
            ->where('is_draft', false)
            ->where('mileage_km', '>', 0)
            ->when($exceptEventId, static fn ($q) => $q->whereKeyNot($exceptEventId));
        $min = (int) $q()->where('at', '<', $at)->max('mileage_km');
        $max = $q()->where('at', '>', $at)->min('mileage_km');

        return [$min, $max === null ? null : (int) $max];
    }

    public static function assertVisitMileage(Car $car, CarbonInterface|string|null $at, int $km, ?int $exceptEventId = null): void
    {
        [$min, $max] = self::visitRange($car, $at, $exceptEventId);
        if ($km < $min || ($max !== null && $km > $max)) {
            $range = $max === null ? 'не меньше '.$min.' км' : 'от '.$min.' до '.$max.' км';
            throw ValidationException::withMessages([
                'mileageKm' => ['Пробег на эту дату — '.$range.': по визитам до и после неё.'],
            ]);
        }
    }
}
