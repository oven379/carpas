<?php

use App\Application\Crm\ServiceClients;
use App\Http\Support\CarGarageMerge;
use App\Models\Car;
use App\Models\Owner;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Заявок на привязку авто больше нет совсем: владелец забирает машину сервиса сам, по VIN.
 * Висящие заявки «владелец → сервис» одобряем — владелец своё авто уже подтвердил.
 * Если за это время у машины появился другой владелец, заявку закрываем как отклонённую.
 * Таблицу `car_claims` оставляем как историю.
 */
return new class extends Migration
{
    public function up(): void
    {
        $claims = DB::table('car_claims')
            ->where('status', 'pending')
            ->where(fn ($q) => $q->where('direction', 'owner_to_detailing')->orWhereNull('direction'))
            ->get(['id', 'car_id', 'owner_id', 'detailing_id']);

        foreach ($claims as $claim) {
            $car = Car::query()->find($claim->car_id);
            $owner = Owner::query()->find($claim->owner_id);
            $free = $car && $owner && ($car->owner_id === null || (int) $car->owner_id === (int) $owner->id);
            if ($free) {
                $car->owner_id = $owner->id;
                $car->save();
                if ($claim->detailing_id) {
                    $car->detailingsWithCabinetLink()->syncWithoutDetaching([(int) $claim->detailing_id]);
                }
                CarGarageMerge::mergeOwnerPersonalDuplicatesIntoCar($car, $owner);
                if ($claim->detailing_id) {
                    ServiceClients::connectOwner((int) $claim->detailing_id, $car, $owner);
                }
            }
            DB::table('car_claims')->where('id', $claim->id)->update([
                'status' => $free ? 'approved' : 'rejected',
                'reviewed_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
    }
};
