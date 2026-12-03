<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('car_events', function (Blueprint $table) {
            $table->string('maintenance_category', 20)->nullable()->index();
        });

        // Визиты, ранее созданные из плиток обслуживания.
        foreach (DB::table('car_maintenance')->whereNotNull('last_event_id')->get(['category', 'last_event_id']) as $row) {
            DB::table('car_events')->where('id', $row->last_event_id)->update(['maintenance_category' => $row->category]);
        }
        $titles = ['Замена масла / ТО' => 'oil', 'Тех. осмотр' => 'inspection', 'Мойка / Детейлинг' => 'wash'];
        DB::table('car_events')->whereNull('maintenance_category')->where('source', 'owner')
            ->whereIn('title', array_keys($titles))->orderBy('id')
            ->chunkById(200, function ($events) use ($titles) {
                foreach ($events as $event) {
                    $services = array_merge(json_decode($event->services ?? '[]', true) ?: [], json_decode($event->maintenance_services ?? '[]', true) ?: []);
                    if ($services === []) {
                        DB::table('car_events')->where('id', $event->id)->update(['maintenance_category' => $titles[$event->title]]);
                    }
                }
            });
    }

    public function down(): void
    {
        Schema::table('car_events', function (Blueprint $table) {
            $table->dropIndex(['maintenance_category']);
            $table->dropColumn('maintenance_category');
        });
    }
};
