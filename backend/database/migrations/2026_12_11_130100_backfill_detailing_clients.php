<?php

use App\Application\Crm\BackfillServiceClients;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Перенос клиентов из карточек авто. Проверить заранее: php artisan crm:backfill-clients --dry-run */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(static fn () => (new BackfillServiceClients)->run());
    }

    public function down(): void
    {
        // Данные удаляются вместе с таблицами в предыдущей миграции.
    }
};
