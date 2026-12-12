<?php

namespace App\Http\Support;

use App\Application\Crm\ServiceClients;
use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\Owner;
use Illuminate\Support\Facades\DB;

/**
 * Слияние «личного гаража» с карточкой сервиса: один VIN — одна запись cars после привязки.
 */
final class CarGarageMerge
{
    public static function normCity(?string $s): string
    {
        $t = preg_replace('/\s+/u', ' ', trim((string) $s));

        return mb_strtolower((string) $t, 'UTF-8');
    }

    /** Как на фронте (compact): совпал год или город с карточкой. */
    public static function verifyCompactEvidence(Car $car, string $year, string $city): bool
    {
        $year = trim($year);
        $city = trim($city);
        $yearOk = $year !== '' && (string) ($car->year ?? '') === $year;
        $c1 = self::normCity($city);
        $c2 = self::normCity($car->city ?? '');
        $cityOk = $c1 !== '' && $c2 !== '' && $c1 === $c2;

        return $yearOk || $cityOk;
    }

    /**
     * После привязки владельца к карточке сервиса — сливаем дубликаты с тем же VIN из его гаража, с которыми не работал ни один сервис.
     */
    public static function mergeOwnerPersonalDuplicatesIntoCar(Car $target, Owner $owner): void
    {
        $vin = mb_strtolower(trim((string) $target->vin), 'UTF-8');
        if ($vin === '') {
            return;
        }

        $dups = Car::query()
            ->where('owner_id', $owner->id)
            ->where('id', '!=', $target->id)
            ->whereRaw('lower(trim(vin)) = ?', [$vin])
            ->get();

        foreach ($dups as $dup) {
            if (! OwnerGarageCar::isGarageOnly($dup)) {
                continue;
            }
            DB::transaction(function () use ($dup, $target) {
                CarEvent::query()->where('car_id', $dup->id)->update(['car_id' => $target->id]);
                CarDoc::query()->where('car_id', $dup->id)->update(['car_id' => $target->id]);
                self::fillEmptyScalars($target, $dup);
                self::keepServiceClient($target, $dup);
                CarMileageSync::recalculate($target->fresh());
                Car::withoutEvents(static fn () => $dup->delete());
            });
            $target->refresh();
        }
    }

    /** Связать карточку с кабинетами сервисов; пустые id и повторы пропускаются. */
    public static function linkCabinets(Car $car, iterable $detailingIds): void
    {
        $ids = collect($detailingIds)->filter()->map(fn ($id) => (int) $id)->unique()->values()->all();
        if ($ids !== []) {
            $car->detailingsWithCabinetLink()->syncWithoutDetaching($ids);
        }
    }

    /**
     * Карточка-донор удаляется: сохраняем связь с её сервисами и контакты клиента.
     * Контакты переносим только целиком, чтобы не смешать данные двух людей.
     */
    private static function keepServiceClient(Car $into, Car $from): void
    {
        ServiceClients::moveCar($from, $into);
        foreach ($from->detailingsWithCabinetLink()->get() as $detailing) {
            $into->detailingsWithCabinetLink()->syncWithoutDetaching([
                $detailing->id => ['was_home' => (bool) $detailing->pivot->was_home],
            ]);
        }

        $fields = ['client_name', 'client_phone', 'client_email'];
        foreach ($fields as $f) {
            if (trim((string) $into->{$f}) !== '') {
                return;
            }
        }
        foreach ($fields as $f) {
            $into->{$f} = (string) $from->{$f};
        }
        $into->save();
    }

    private static function fillEmptyScalars(Car $into, Car $from): void
    {
        $scalar = ['make', 'model', 'color', 'city', 'plate', 'plate_region'];
        foreach ($scalar as $f) {
            if (trim((string) $into->{$f}) === '' && trim((string) $from->{$f}) !== '') {
                $into->{$f} = $from->{$f};
            }
        }
        if (trim((string) $into->hero) === '' && trim((string) $from->hero) !== '') {
            $into->hero = $from->hero;
        }
        $into->mileage_km = max((int) ($into->mileage_km ?? 0), (int) ($from->mileage_km ?? 0));
        $into->manual_mileage_km = max((int) $into->manual_mileage_km, (int) $from->manual_mileage_km);
        if ($into->year === null && $from->year !== null) {
            $into->year = $from->year;
        }
        $into->save();
    }

    /**
     * Карточка из гаража владельца (detailing_id null) переносится в кабинет партнёрского сервиса.
     */
    /** Сервис получил машину из гаража владельца (заявка одобрена или подтвердил год/город). */
    public static function attachPersonalGarageCarToDetailing(Car $car, int $studioDetailingId): void
    {
        $car->detailingsWithCabinetLink()->syncWithoutDetaching([$studioDetailingId]);
    }

    /**
     * Владелец завёл авто в гараже: переносим визиты/документы с карточек без владельца по тому же VIN на его карточку.
     * Сервисы этих карточек остаются с ней связаны.
     */
    public static function mergeOrphanStudioCarsByVinIntoOwnerCar(Car $target): void
    {
        $vin = mb_strtolower(trim((string) $target->vin), 'UTF-8');
        if ($vin === '') {
            return;
        }

        $donors = Car::query()
            ->whereRaw('lower(trim(vin)) = ?', [$vin])
            ->where('id', '!=', $target->id)
            ->whereNull('owner_id')
            ->whereNull('detailing_id')
            ->get();

        foreach ($donors as $dup) {
            DB::transaction(function () use ($dup, $target) {
                CarEvent::query()->where('car_id', $dup->id)->update(['car_id' => $target->id]);
                CarDoc::query()->where('car_id', $dup->id)->update(['car_id' => $target->id]);
                self::fillEmptyScalars($target, $dup);
                self::keepServiceClient($target, $dup);
                CarMileageSync::recalculate($target->fresh());
                Car::withoutEvents(static fn () => $dup->delete());
            });
            $target->refresh();
        }
    }
}
