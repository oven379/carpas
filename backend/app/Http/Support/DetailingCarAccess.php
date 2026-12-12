<?php

namespace App\Http\Support;

use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Detailing;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/**
 * Доступ сервиса к карточке. Все сервисы равны: доступ даёт карточка в кабинете сервиса
 * (detailing_cabinet_cars) или его визиты. Есть ли у авто владелец — не важно.
 * Карточку без владельца может открыть любой сервис (сеть), кроме зарезервированных за пулом ожидания.
 */
final class DetailingCarAccess
{
    public static function detailingHasServiceHistoryForCar(Detailing $d, Car $car): bool
    {
        return CarEvent::query()
            ->where('car_id', $car->id)
            ->where('detailing_id', $d->id)
            ->where('source', 'service')
            ->exists();
    }

    public static function hasCabinetLink(Detailing $d, Car $car): bool
    {
        return $car->detailingsWithCabinetLink()->whereKey($d->id)->exists();
    }

    /** Машина «у сервиса»: в его кабинете или с его визитами. */
    public static function detailingHasCar(Detailing $d, Car $car): bool
    {
        return self::hasCabinetLink($d, $car) || self::detailingHasServiceHistoryForCar($d, $car);
    }

    public static function cabinetCarsQuery(Detailing $d): Builder
    {
        return Car::query()->where(fn (Builder $query) => $query
            ->whereHas('detailingsWithCabinetLink', fn (Builder $detailings) => $detailings->whereKey($d->id))
            ->orWhereHas('events', fn (Builder $events) => $events
                ->where('detailing_id', $d->id)
                ->where('source', 'service')))
            ->whereNull('detailing_id');
    }

    /** Карточка передана по почте и ждёт регистрации получателя (старый механизм, cars.detailing_id = пул). */
    public static function isPendingOwnerCar(Car $car): bool
    {
        return $car->detailing_id !== null;
    }

    /** Карточка без владельца: любой сервис может открыть и вести визиты. */
    public static function isUnownedNetworkCar(Car $car): bool
    {
        return $car->owner_id === null && ! self::isPendingOwnerCar($car);
    }

    /** Просмотр карточки, история визитов, создание визита. */
    public static function detailingMayViewCar(Detailing $d, Car $car): bool
    {
        return (! self::isPendingOwnerCar($car) && self::detailingHasCar($d, $car)) || self::isUnownedNetworkCar($car);
    }

    /** Редактирование полей карточки (PATCH /cars/{id}). */
    public static function detailingMayEditCarScalars(Detailing $d, Car $car): bool
    {
        return ! self::isPendingOwnerCar($car) && self::detailingHasCar($d, $car);
    }

    public static function findCarForDetailingOrFail(Detailing $d, int $carId): Car
    {
        $car = Car::query()->with('owner')->find($carId);
        if (! $car instanceof Car || ! self::detailingMayViewCar($d, $car)) {
            throw (new ModelNotFoundException)->setModel(Car::class, [$carId]);
        }

        return $car;
    }

    public static function findCarForDetailingEditableOrFail(Detailing $d, int $carId): Car
    {
        $car = Car::query()->with('owner')->find($carId);
        if (! $car instanceof Car || ! self::detailingMayEditCarScalars($d, $car)) {
            throw (new ModelNotFoundException)->setModel(Car::class, [$carId]);
        }

        return $car;
    }
}
