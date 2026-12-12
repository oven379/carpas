<?php

namespace App\Application\Cars;

use App\Application\Crm\ServiceClients;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\Detailing;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Сервис убирает карточку из своего кабинета: связь снимается, его визиты остаются в истории авто
 * со снимком названия и логотипа. Карточку удаляем целиком (с медиа), только если она пустая и никому не нужна:
 * нет владельца, других кабинетов, визитов и документов. История авто остаётся в сервисе истории.
 */
final class RemoveCarFromDetailingCabinet
{
    public function handle(Detailing $detailing, int $carId): void
    {
        DB::transaction(function () use ($detailing, $carId) {
            $car = Car::query()->lockForUpdate()->findOrFail($carId);
            $hadHistory = DetailingCarAccess::detailingHasServiceHistoryForCar($detailing, $car);
            $removedLink = $car->detailingsWithCabinetLink()->detach($detailing->id);
            if ($removedLink === 0 && ! $hadHistory) {
                throw (new ModelNotFoundException)->setModel(Car::class, [$carId]);
            }

            ServiceClients::releaseService($detailing, $car);

            if ($car->owner_id === null && $car->detailing_id === null
                && ! $car->detailingsWithCabinetLink()->exists() && ! $this->hasHistory($car)) {
                $car->delete();

                return;
            }

            $this->detachServiceHistory($detailing, $car);
        });
    }

    /** Подтверждённые визиты или документы — с ними карточку не удаляем. */
    private function hasHistory(Car $car): bool
    {
        return CarEvent::query()->where('car_id', $car->id)->where('is_draft', false)->exists()
            || CarDoc::query()->where('car_id', $car->id)->exists();
    }

    private function detachServiceHistory(Detailing $detailing, Car $car): void
    {
        $partnerName = trim((string) ($detailing->name ?? ''));
        $partnerLogo = $detailing->logo;

        CarEvent::query()
            ->where('car_id', $car->id)
            ->where('detailing_id', $detailing->id)
            ->update([
                'detailing_id' => null,
                'detailing_client_id' => null,
                'service_partner_name' => $partnerName !== '' ? $partnerName : null,
                'service_partner_logo' => $partnerLogo,
            ]);

        CarDoc::query()
            ->where('car_id', $car->id)
            ->where('detailing_id', $detailing->id)
            ->update(['detailing_id' => null]);
    }
}
