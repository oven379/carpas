<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Пробег, который ввели руками в карточке. Пробег авто = max(ручной, визиты) и пересчитывается,
 * поэтому ошибочный визит можно исправить или удалить.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cars', function (Blueprint $table) {
            $table->unsignedInteger('manual_mileage_km')->nullable();
        });

        // Раньше пробег визитов записывался в карточку. Ручным считаем только то, что больше визитов.
        DB::table('cars')->update(['manual_mileage_km' => 0]);
        DB::table('cars')
            ->whereRaw('mileage_km > coalesce((select max(e.mileage_km) from car_events e where e.car_id = cars.id and e.is_draft = ?), 0)', [false])
            ->update(['manual_mileage_km' => DB::raw('mileage_km')]);
    }

    public function down(): void
    {
        Schema::table('cars', function (Blueprint $table) {
            $table->dropColumn('manual_mileage_km');
        });
    }
};
