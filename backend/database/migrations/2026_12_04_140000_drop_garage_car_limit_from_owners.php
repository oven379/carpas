<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Лимит автомобилей в гараже отменён: владелец добавляет сколько угодно авто.
 */
return new class extends Migration
{
    public function up(): void
    {
        // В Laravel 9 удаление столбца в SQLite требует doctrine/dbal; тестовая SQLite-база эфемерна, столбец там не мешает.
        if (DB::getDriverName() === 'sqlite' || ! Schema::hasColumn('owners', 'garage_car_limit')) {
            return;
        }
        Schema::table('owners', function (Blueprint $table) {
            $table->dropColumn('garage_car_limit');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('owners', 'garage_car_limit')) {
            return;
        }
        Schema::table('owners', function (Blueprint $table) {
            $table->unsignedSmallInteger('garage_car_limit')->default(1);
        });
    }
};
