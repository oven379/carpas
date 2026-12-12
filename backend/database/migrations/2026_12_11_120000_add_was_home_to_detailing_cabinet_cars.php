<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('detailing_cabinet_cars', function (Blueprint $table) {
            // Сервис вёл карточку как «домашний» до передачи владельцу: контакты клиента на ней — его.
            $table->boolean('was_home')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('detailing_cabinet_cars', function (Blueprint $table) {
            $table->dropColumn('was_home');
        });
    }
};
