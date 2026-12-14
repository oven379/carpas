<?php

use App\Http\Support\MediaStorage;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Черновиков визитов больше нет: запись создаётся только по «Сохранить».
 * Удаляем оставшиеся черновики вместе с их фото (файлы — тоже), иначе фото «осиротеют» и попадут в документы авто.
 * Колонку is_draft оставляем: по ней фильтруют запросы, и откат миграции не нужен.
 */
return new class extends Migration
{
    public function up(): void
    {
        $draftIds = DB::table('car_events')->where('is_draft', true)->pluck('id');
        if ($draftIds->isEmpty()) {
            return;
        }

        foreach ($draftIds->chunk(500) as $chunk) {
            $docs = DB::table('car_docs')->whereIn('event_id', $chunk)->get(['id', 'url']);
            foreach ($docs as $doc) {
                MediaStorage::deleteStoredFileIfManaged($doc->url);
            }
            DB::table('car_docs')->whereIn('id', $docs->pluck('id'))->delete();
            DB::table('car_events')->whereIn('id', $chunk)->delete();
        }
    }

    public function down(): void
    {
        // Удалённые черновики не восстановить.
    }
};
