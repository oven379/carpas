<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('car_maintenance')
            ->where('category', 'oil')
            ->where('interval_months', 12)
            ->where('interval_km', 7500)
            ->update(['interval_months' => 6]);
    }

    public function down(): void
    {
        // A data correction cannot be reversed without overwriting subsequent owner settings.
    }
};
