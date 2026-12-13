<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Стоимость визита в рублях — одно поле у записей владельца и визитов сервиса. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('car_events', function (Blueprint $table) {
            $table->unsignedInteger('price_rub')->nullable()->after('mileage_km');
        });
    }

    public function down(): void
    {
        Schema::table('car_events', function (Blueprint $table) {
            $table->dropColumn('price_rub');
        });
    }
};
