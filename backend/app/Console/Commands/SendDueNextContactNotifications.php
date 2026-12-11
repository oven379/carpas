<?php

namespace App\Console\Commands;

use App\Models\AppNotification;
use App\Models\AppSetting;
use App\Models\CarEvent;
use App\Models\DetailingClientCar;
use App\Services\InternalNotificationService;
use Illuminate\Console\Command;

class SendDueNextContactNotifications extends Command
{
    protected $signature = 'notifications:send-due-next-contacts {--dry-run : Only count due notifications}';

    protected $description = 'Create internal CRM notifications for due next-contact dates from detailing visits.';

    public function handle(InternalNotificationService $notifications): int
    {
        $created = 0;
        $dryRun = (bool) $this->option('dry-run');

        CarEvent::query()
            ->with(['car', 'detailingClient.cars'])
            ->where('source', 'service')
            ->where('is_draft', false)
            ->whereNotNull('detailing_id')
            ->whereNotNull('next_contact_at')
            ->where('next_contact_at', '<=', now())
            ->orderBy('next_contact_at')
            ->chunkById(100, function ($events) use ($notifications, $dryRun, &$created) {
                foreach ($events as $event) {
                    $eventId = (string) $event->id;
                    $exists = AppNotification::query()
                        ->where('detailing_id', $event->detailing_id)
                        ->where('kind', 'crm_next_contact')
                        ->where('data->eventId', $eventId)
                        ->exists();

                    if ($exists) {
                        continue;
                    }

                    // Авто теперь у другого человека — напоминать прежнему клиенту не о чем.
                    $client = $event->detailingClient;
                    $soldByClient = $client?->cars->contains(fn (DetailingClientCar $link) => (int) $link->car_id === (int) $event->car_id
                        && $link->ended_reason === DetailingClientCar::ENDED_OTHER_OWNER);
                    if ($soldByClient) {
                        continue;
                    }

                    $created++;
                    if ($dryRun) {
                        continue;
                    }

                    $car = $event->car;
                    $carName = trim(implode(' ', array_filter([
                        (string) ($car?->make ?? ''),
                        (string) ($car?->model ?? ''),
                    ]))) ?: 'авто клиента';
                    $clientName = trim((string) $client?->name) ?: 'Клиент';
                    $clientPhone = trim((string) $client?->phone);

                    $notifications->createForDetailing(
                        (int) $event->detailing_id,
                        'Рекомендованное время контакта',
                        $clientName.': '.$carName.'. Подошло время повторного ухода, свяжитесь с клиентом.',
                        'crm_next_contact',
                        [
                            'carId' => (string) $event->car_id,
                            'eventId' => $eventId,
                            'detailingId' => (string) $event->detailing_id,
                            'nextContactAt' => optional($event->next_contact_at)->toISOString(),
                            'ownerName' => $clientName,
                            'ownerPhone' => $clientPhone,
                            'carName' => $carName,
                            'requestType' => 'next_contact',
                            'requestTypeLabel' => 'Время от мастера',
                        ],
                    );
                }
            });

        $this->info(($dryRun ? 'Due notifications: ' : 'Created notifications: ').$created);
        AppSetting::query()->updateOrCreate(
            ['key' => 'next_contact_scheduler'],
            [
                'value' => [
                    'last_run_at' => now()->toIso8601String(),
                    'created' => $created,
                    'dry_run' => $dryRun,
                ],
            ],
        );

        return self::SUCCESS;
    }
}
