<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\Car;
use App\Models\CarMaintenance;
use App\Models\DevicePushToken;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CarMaintenanceReminders
{
    public function __construct(
        private readonly CarMaintenanceService $maintenance,
        private readonly InternalNotificationService $notifications,
        private readonly PushSettings $pushSettings,
        private readonly FcmV1Client $push,
    ) {}

    public function run(): int
    {
        $created = 0;
        Car::query()->whereNotNull('owner_id')->select('id')->chunkById(100, function ($rows) use (&$created) {
            foreach ($rows as $row) {
                $created += DB::transaction(function () use ($row) {
                    $car = Car::query()->lockForUpdate()->find($row->id);
                    if (! $car || ! $car->owner_id) {
                        return 0;
                    }
                    $count = 0;
                    $mileage = $this->maintenance->mileage($car);
                    $settings = $this->maintenance->settings($car);
                    foreach ($this->maintenance->baselines($car) as $category => $baseline) {
                        if (! $baseline) {
                            continue;
                        }
                        $resource = $this->maintenance->resource($category, $settings[$category], $baseline, $car, $mileage);
                        if (! $resource['reminderDue']) {
                            continue;
                        }
                        $item = $settings[$category]->exists ? $settings[$category] : $this->maintenance->settingsRow($car, $category);
                        $identity = ['maintenance_id' => $item->id, 'owner_id' => $car->owner_id, 'cycle_id' => $resource['cycleId']];
                        if (DB::table('car_maintenance_reminders')->where($identity)->exists()) {
                            continue;
                        }

                        $label = ['oil' => 'Скоро замена масла', 'inspection' => 'Скоро техосмотр', 'wash' => 'Скоро мойка'][$category];
                        $carName = trim($car->make.' '.$car->model) ?: 'Ваш автомобиль';
                        $notification = $this->notifications->createForOwner(
                            (int) $car->owner_id,
                            $label,
                            $carName.': срок обслуживания подходит. Все детали — в карточке автомобиля.',
                            'service_reminder',
                            [
                                'carId' => (string) $car->id,
                                'category' => $category,
                                'cycleId' => $resource['cycleId'],
                                'requestType' => 'car_maintenance',
                                'remainingPercent' => $resource['remainingPercent'],
                            ],
                        );
                        DB::table('car_maintenance_reminders')->insert($identity + [
                            'notification_id' => $notification->id,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                        $count++;
                    }

                    return $count;
                }, 3);
            }
        });

        // Push только для свежих напоминаний: если push включили позже, старые не досылаем.
        DB::table('car_maintenance_reminders')->whereNull('push_attempted_at')->where('created_at', '<', now()->subDay())
            ->update(['push_attempted_at' => now(), 'updated_at' => now()]);

        if ($this->pushSettings->isEnabledForAudience('owners') && $this->push->canSendAny()) {
            DB::table('car_maintenance_reminders')->whereNull('push_attempted_at')->orderBy('id')->chunkById(100, function ($reminders) {
                foreach ($reminders as $reminder) {
                    $this->sendPush($reminder);
                }
            });
        }

        return $created;
    }

    private function sendPush(object $reminder): void
    {
        $item = CarMaintenance::query()->find($reminder->maintenance_id);
        if (! $item) {
            DB::table('car_maintenance_reminders')->where('id', $reminder->id)->update(['push_attempted_at' => now(), 'updated_at' => now()]);

            return;
        }
        $delivery = DB::transaction(function () use ($reminder, $item) {
            $car = Car::query()->lockForUpdate()->find($item->car_id);
            // Одна попытка на напоминание: отмечаем её до проверок, чтобы без токенов или после
            // обслуживания запись не перебиралась каждый час. Заодно повторный запуск не отправит дважды.
            $claimed = DB::table('car_maintenance_reminders')->where('id', $reminder->id)->whereNull('push_attempted_at')->update([
                'push_attempted_at' => now(),
                'updated_at' => now(),
            ]);
            if (! $claimed) {
                return null;
            }
            $current = $item->fresh();
            if (! $car || ! $current || (int) $car->owner_id !== (int) $reminder->owner_id) {
                return null;
            }
            $baseline = $this->maintenance->baselines($car)[$current->category] ?? null;
            $resource = $baseline ? $this->maintenance->resource($current->category, $current, $baseline, $car, $this->maintenance->mileage($car)) : null;
            if (! $resource || $resource['cycleId'] !== $reminder->cycle_id || ! $resource['reminderDue']) {
                return null;
            }
            $notification = AppNotification::query()->find($reminder->notification_id);
            $tokens = DevicePushToken::query()->where('owner_id', $car->owner_id)->pluck('token')->filter()->unique()->values()->all();
            if (! $notification || $tokens === []) {
                return null;
            }

            return [$notification, $tokens];
        }, 3);
        if ($delivery === null) {
            return;
        }

        [$notification, $tokens] = $delivery;
        try {
            $result = $this->push->sendToTokens($tokens, $notification->title, $notification->body);
            $notification->push_sent = (int) ($result['sent'] ?? 0) > 0;
            $notification->push_failed = (int) ($result['failed'] ?? 0) > 0;
        } catch (\Throwable $error) {
            $notification->push_failed = true;
            Log::warning('Maintenance push delivery failed', ['notification_id' => $notification->id, 'exception' => get_class($error)]);
        }
        $notification->save();
    }
}
