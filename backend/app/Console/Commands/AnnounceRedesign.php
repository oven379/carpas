<?php

namespace App\Console\Commands;

use App\Models\AdminActionLog;
use App\Models\Detailing;
use App\Models\Owner;
use App\Services\InternalNotificationService;
use Illuminate\Console\Command;

/**
 * Разовая рассылка во внутренние уведомления: редизайн и новые возможности, благодарность пользователям.
 * Повторный запуск не дублирует рассылку для уже охваченной аудитории (журнал admin_action_logs).
 */
class AnnounceRedesign extends Command
{
    public const CAMPAIGN = 'redesign_2026_12';

    public const TITLE = 'КарПас обновился';

    public const OWNER_BODY = <<<'TEXT'
Спасибо, что ведёте историю своего автомобиля в Карпасе. Мы обновили дизайн и добавили новые возможности:

• Сроки обслуживания. На карточке автомобиля появились шкалы «Замена масла / ТО», «Тех. осмотр» и «Мойка / Детейлинг». Укажите, когда было последнее обслуживание, — мы покажем, сколько осталось до следующего, и заранее напомним. Визиты в сервис учитываются автоматически.
• Обновлённая карточка автомобиля: история визитов в виде таблицы, документы с превью.
• Гараж без ограничений: добавляйте все свои автомобили.
• Ссылка на историю: когда история наберётся, поделитесь ею с покупателем в один клик.

Чтобы включить напоминания, откройте карточку автомобиля и нажмите «Добавить данные».
TEXT;

    public const DETAILING_BODY = <<<'TEXT'
Спасибо, что работаете с КарПасом. Мы обновили дизайн карточки автомобиля и добавили новые возможности:

• Сроки обслуживания. Владельцы видят шкалы «Замена масла / ТО», «Тех. осмотр» и «Мойка / Детейлинг» и получают напоминания. Ваши визиты с заменой масла, мойкой или уходом за салоном обновляют их автоматически — клиент вовремя вспомнит о вас.
• История визитов в виде таблицы и документы с превью в карточке автомобиля.
TEXT;

    protected $signature = 'notifications:announce-redesign
        {--audience=all : all, owners или detailings}
        {--dry-run : показать тексты и число получателей, ничего не отправляя}
        {--force : отправить повторно, даже если рассылка уже была}';

    protected $description = 'Уведомить пользователей о редизайне и новых возможностях (внутренние уведомления).';

    public function handle(InternalNotificationService $notifications): int
    {
        $audience = (string) $this->option('audience');
        if (! in_array($audience, ['all', 'owners', 'detailings'], true)) {
            $this->error('Аудитория должна быть all, owners или detailings.');

            return self::INVALID;
        }

        $targets = [
            'owners' => ['count' => Owner::query()->count(), 'body' => self::OWNER_BODY, 'label' => 'Владельцы'],
            'detailings' => ['count' => Detailing::query()->count(), 'body' => self::DETAILING_BODY, 'label' => 'Партнёры'],
        ];
        if ($audience !== 'all') {
            $targets = [$audience => $targets[$audience]];
        }

        foreach ($targets as $key => $target) {
            $sent = $this->alreadySent($key);
            $this->line("{$target['label']}: получателей — {$target['count']}".($sent ? ' — уже отправлено ранее' : ''));
        }

        if ($this->option('dry-run')) {
            foreach ($targets as $target) {
                $this->newLine();
                $this->line("== {$target['label']} ==\n".self::TITLE."\n\n{$target['body']}");
            }

            return self::SUCCESS;
        }

        foreach ($targets as $key => $target) {
            if ($this->alreadySent($key) && ! $this->option('force')) {
                $this->warn("{$target['label']}: пропущено, рассылка уже была. Повторить — с --force.");

                continue;
            }
            $result = $notifications->broadcast($key, self::TITLE, $target['body'], 'admin_broadcast', ['campaign' => self::CAMPAIGN]);
            AdminActionLog::query()->create([
                'action' => 'announcement_sent',
                'target_type' => 'announcement',
                'target_id' => self::CAMPAIGN.':'.$key,
                'payload' => ['audience' => $key, 'created' => $result['created']],
            ]);
            $this->info("{$target['label']}: создано уведомлений — {$result['created']}.");
        }

        return self::SUCCESS;
    }

    private function alreadySent(string $audience): bool
    {
        return AdminActionLog::query()
            ->where('action', 'announcement_sent')
            ->where('target_id', self::CAMPAIGN.':'.$audience)
            ->exists();
    }
}
