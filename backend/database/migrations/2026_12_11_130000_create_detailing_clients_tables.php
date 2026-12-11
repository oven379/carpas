<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Клиент сервиса отдельно от авто. Правила — docs/CRM_CLIENTS.md. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('detailing_clients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('detailing_id')->constrained('detailings')->cascadeOnDelete();
            $table->foreignId('owner_id')->nullable()->constrained('owners')->nullOnDelete();
            $table->string('name')->default('');
            $table->string('phone')->default('');
            $table->string('phone_key', 10)->default('');
            $table->string('email')->default('');
            $table->text('note')->nullable();
            $table->unsignedTinyInteger('discount_percent')->nullable();
            $table->timestamps();

            $table->unique(['detailing_id', 'owner_id']);
            $table->index(['detailing_id', 'phone_key']);
            $table->index(['detailing_id', 'email']);
        });

        Schema::create('detailing_client_cars', function (Blueprint $table) {
            $table->id();
            $table->foreignId('detailing_id')->constrained('detailings')->cascadeOnDelete();
            $table->foreignId('detailing_client_id')->constrained('detailing_clients')->cascadeOnDelete();
            $table->foreignId('car_id')->nullable()->constrained('cars')->nullOnDelete();
            $table->string('status', 10)->default('current');
            $table->timestamp('ended_at')->nullable();
            $table->string('ended_reason', 20)->nullable();
            $table->string('make')->default('');
            $table->string('model')->default('');
            $table->unsignedSmallInteger('year')->nullable();
            $table->string('plate')->default('');
            $table->string('plate_region')->default('');
            $table->string('vin')->default('');
            $table->foreignId('question_owner_id')->nullable()->constrained('owners')->nullOnDelete();
            $table->timestamps();

            $table->index(['detailing_client_id', 'status']);
            $table->index('car_id');
        });
        DB::statement(
            "CREATE UNIQUE INDEX detailing_client_cars_current_unique ON detailing_client_cars (detailing_id, car_id) WHERE status = 'current'"
        );

        Schema::table('car_events', function (Blueprint $table) {
            $table->foreignId('detailing_client_id')->nullable()->constrained('detailing_clients')->nullOnDelete();
        });

        Schema::table('detailing_client_notes', function (Blueprint $table) {
            $table->timestamp('migrated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('detailing_client_notes', fn (Blueprint $table) => $table->dropColumn('migrated_at'));
        Schema::table('car_events', fn (Blueprint $table) => $table->dropConstrainedForeignId('detailing_client_id'));
        Schema::dropIfExists('detailing_client_cars');
        Schema::dropIfExists('detailing_clients');
    }
};
