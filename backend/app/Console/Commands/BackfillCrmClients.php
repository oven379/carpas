<?php

namespace App\Console\Commands;

use App\Application\Crm\BackfillServiceClients;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class BackfillCrmClients extends Command
{
    protected $signature = 'crm:backfill-clients {--dry-run : Показать числа и откатить изменения}';

    protected $description = 'Перенести клиентов CRM из карточек авто в detailing_clients (повторный запуск безопасен).';

    public function handle(BackfillServiceClients $backfill): int
    {
        DB::beginTransaction();
        try {
            $stats = $backfill->run();
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }
        $this->option('dry-run') ? DB::rollBack() : DB::commit();

        $this->table(['Показатель', 'Число'], [
            ['Создано клиентов', $stats['clients']],
            ['Авто привязано к клиентам', $stats['cars']],
            ['Клиентов с аккаунтом КарПас (всего)', $stats['accounts']],
            ['Контакты владельца не совпали — вопрос сервису', $stats['questions']],
            ['Авто без контактов, клиента нет', $stats['carsWithoutClient']],
            ['Перенесено заметок', $stats['notes']],
            ['Клиентов восстановлено из заметок', $stats['restoredFromNotes']],
            ['Заметок не удалось привязать', $stats['notesLeft']],
        ]);
        $this->info($this->option('dry-run') ? 'Пробный запуск: база не изменена.' : 'Готово.');

        return self::SUCCESS;
    }
}
