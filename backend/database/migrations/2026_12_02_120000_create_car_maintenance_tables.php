<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('car_maintenance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('car_id')->constrained('cars')->cascadeOnDelete();
            $table->string('category', 20);
            $table->timestamp('completed_at');
            $table->unsignedBigInteger('completed_mileage_km');
            $table->unsignedSmallInteger('interval_months')->nullable();
            $table->unsignedSmallInteger('interval_days')->nullable();
            $table->unsignedInteger('interval_km')->nullable();
            $table->uuid('cycle_id');
            $table->uuid('last_completed_cycle_id')->nullable();
            $table->timestamps();
            $table->unique(['car_id', 'category']);
        });

        Schema::create('car_maintenance_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('maintenance_id')->constrained('car_maintenance')->cascadeOnDelete();
            $table->foreignId('owner_id')->constrained('owners')->cascadeOnDelete();
            $table->uuid('cycle_id');
            $table->foreignId('notification_id')->nullable()->constrained('app_notifications')->nullOnDelete();
            $table->timestamp('push_attempted_at')->nullable();
            $table->timestamps();
            $table->unique(['maintenance_id', 'owner_id', 'cycle_id'], 'maintenance_owner_cycle_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('car_maintenance_reminders');
        Schema::dropIfExists('car_maintenance');
    }
};
