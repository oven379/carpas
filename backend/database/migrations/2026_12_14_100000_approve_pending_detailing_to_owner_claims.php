<?php

use App\Application\Crm\ServiceClients;
use App\Models\Car;
use App\Models\Owner;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Заявок «сервис → владелец» больше нет: сервис добавляет найденное по VIN авто сразу.
 * Висящие заявки выполняем так же: авто — в кабинет сервиса, владелец — клиент сервиса.
 * Уведомления «Сервис хочет добавить авто» убираем: подтверждать больше нечего.
 */
return new class extends Migration
{
    public function up(): void
    {
        $claims = DB::table('car_claims')
            ->where('direction', 'detailing_to_owner')
            ->where('status', 'pending')
            ->get(['id', 'car_id', 'owner_id', 'detailing_id']);

        foreach ($claims as $claim) {
            $car = Car::query()->find($claim->car_id);
            $owner = Owner::query()->find($claim->owner_id);
            if ($car && $owner && (int) $car->owner_id === (int) $owner->id && $car->detailing_id === null) {
                $car->detailingsWithCabinetLink()->syncWithoutDetaching([(int) $claim->detailing_id]);
                ServiceClients::connectOwner((int) $claim->detailing_id, $car, $owner);
                $status = 'approved';
            } else {
                $status = 'rejected';
            }
            DB::table('car_claims')->where('id', $claim->id)->update(['status' => $status, 'reviewed_at' => now()]);
        }

        DB::table('app_notifications')->where('kind', 'detailing_car_add_request')->delete();
    }

    public function down(): void
    {
    }
};
