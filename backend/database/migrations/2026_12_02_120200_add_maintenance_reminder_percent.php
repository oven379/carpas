<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('car_maintenance', function (Blueprint $table) {
            $table->unsignedTinyInteger('reminder_percent')->default(20);
        });
    }

    public function down(): void
    {
        Schema::table('car_maintenance', function (Blueprint $table) {
            $table->dropColumn('reminder_percent');
        });
    }
};
