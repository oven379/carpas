<?php

namespace App\Http\Support;

use App\Models\Car;
use App\Models\Detailing;

/**
 * Авто владельца, с которым не работал ни один сервис: нет в кабинетах и нет визитов сервисов.
 */
final class OwnerGarageCar
{
    public static function isGarageOnly(Car $car): bool
    {
        return $car->owner_id !== null && ! self::hasServices($car);
    }

    public static function hasServices(Car $car): bool
    {
        return $car->detailingsWithCabinetLink()->exists()
            || $car->events()->where('source', 'service')->whereNotNull('detailing_id')->exists();
    }

    /** Сервис, который показываем у машины: где был последний визит, иначе первый добавивший её к себе. */
    public static function primaryService(Car $car): ?Detailing
    {
        $id = $car->events()
            ->where('source', 'service')
            ->whereNotNull('detailing_id')
            ->where('is_draft', false)
            ->orderByDesc('at')
            ->value('detailing_id')
            ?? $car->detailingsWithCabinetLink()->orderBy('detailing_cabinet_cars.detailing_id')->value('detailings.id');

        return $id ? Detailing::query()->find($id) : null;
    }
}
