<?php

namespace App\Application\Cars;

use App\Application\Crm\ServiceClients;
use App\Http\Support\CarGarageMerge;
use App\Http\Support\MediaStorage;
use App\Http\Support\PendingOwnerPool;
use App\Models\Car;
use App\Models\CarClaim;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\CarMaintenance;
use App\Models\CarShare;
use App\Models\CarWishlistItem;
use App\Models\Owner;
use Illuminate\Support\Facades\DB;

/**
 * Удаление авто из гаража владельца. Личные данные владельца удаляются всегда.
 * Карточка остаётся без владельца, если с ней работал сервис: его визиты и клиент владельцу не принадлежат.
 */
final class RemoveCarFromOwnerGarage
{
    public function handle(Owner $owner, Car $car): void
    {
        if ((int) $car->owner_id !== (int) $owner->id) {
            throw new \InvalidArgumentException('Карточка должна принадлежать этому владельцу.');
        }

        $files = DB::transaction(function () use ($owner, $car) {
            $locked = Car::query()->where('owner_id', $owner->id)->lockForUpdate()->findOrFail($car->id);

            if (! self::isUsedByService($locked)) {
                $locked->delete();

                return [];
            }

            $files = self::deletePrivateData($owner, $locked);
            ServiceClients::releaseOwner($locked, (int) $owner->id);
            $locked->owner_id = null;
            $locked->detailing_id ??= CarGarageMerge::formerHomeId($locked);
            $locked->owner_phone = '';
            $locked->pending_owner_email = null;
            $locked->save();

            return $files;
        });

        foreach ($files as $url) {
            MediaStorage::deleteStoredFileIfManaged($url);
        }
    }

    private static function isUsedByService(Car $car): bool
    {
        $hasHomeService = $car->detailing_id !== null
            && ! PendingOwnerPool::isPoolDetailingId((int) $car->detailing_id);

        return $hasHomeService
            || $car->detailingsWithCabinetLink()->exists()
            || $car->events()->where('source', 'service')->exists();
    }

    /** @return array<int, string> файлы, которые нужно удалить после фиксации транзакции */
    private static function deletePrivateData(Owner $owner, Car $car): array
    {
        $docs = CarDoc::query()->where('car_id', $car->id)->where('source', 'owner');
        $files = (clone $docs)->pluck('url')->filter()->values()->all();
        $docs->delete();

        CarEvent::query()->where('car_id', $car->id)->where('source', 'owner')->delete();
        CarMaintenance::query()->where('car_id', $car->id)->delete();
        CarWishlistItem::query()->where('car_id', $car->id)->delete();
        CarShare::query()->where('car_id', $car->id)->delete();
        CarClaim::query()
            ->where('car_id', $car->id)
            ->where('owner_id', $owner->id)
            ->where('status', 'pending')
            ->delete();

        return $files;
    }
}
