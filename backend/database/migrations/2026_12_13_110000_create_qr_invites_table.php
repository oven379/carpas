<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * QR-коды для быстрой связи владельца и сервиса:
 * owner_car — владелец показывает код, сервис сканирует и добавляет авто к себе;
 * service_client — сервис показывает код клиенту, тот регистрируется и получает авто в гараж.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('qr_invites', function (Blueprint $table) {
            $table->id();
            $table->string('token', 64)->unique();
            $table->string('kind', 32);
            $table->foreignId('car_id')->constrained('cars')->cascadeOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('owners')->cascadeOnDelete();
            $table->foreignId('detailing_id')->nullable()->constrained('detailings')->cascadeOnDelete();
            $table->foreignId('detailing_client_id')->nullable()->constrained('detailing_clients')->nullOnDelete();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('qr_invites');
    }
};
