<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Домашнего сервиса больше нет, все сервисы равны: cars.detailing_id переносим в кабинет сервиса.
 * Идёт после переноса клиентов CRM (2026_12_11_130100) — тот ещё опирается на cars.detailing_id.
 * В поле остаётся только служебный пул ожидания владельца.
 */
return new class extends Migration
{
    public function up(): void
    {
        $pool = DB::table('detailings')->where('email', 'carpas-pending-owner-pool@system.invalid')->value('id');

        DB::table('cars')
            ->whereNotNull('detailing_id')
            ->when($pool, fn ($q) => $q->where('detailing_id', '!=', $pool))
            ->orderBy('id')
            ->select(['id', 'detailing_id'])
            ->chunk(500, function ($cars) {
                foreach ($cars as $car) {
                    DB::table('detailing_cabinet_cars')->updateOrInsert(
                        ['detailing_id' => $car->detailing_id, 'car_id' => $car->id],
                        ['was_home' => true],
                    );
                }
            });

        DB::table('cars')
            ->whereNotNull('detailing_id')
            ->when($pool, fn ($q) => $q->where('detailing_id', '!=', $pool))
            ->update(['detailing_id' => null]);
    }

    public function down(): void
    {
        // Кто был «домашним», восстановить нельзя однозначно; связи в кабинетах остаются.
    }
};
