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
        CarMaintenance::query()->select('car_id')->distinct()->orderBy('car_id')->chunk(100, function ($rows) use (&$created) {
            foreach ($rows as $row) {
                $created += DB::transaction(function () use ($row) {
                    $car = Car::query()->lockForUpdate()->find($row->car_id);
                    if (! $car || ! $car->owner_id) {
                        return 0;
                    }
                    $count = 0;
                    $mileage = $this->maintenance->mileage($car);
                    foreach (CarMaintenance::query()->where('car_id', $car->id)->get() as $item) {
                        $resource = $this->maintenance->resource($item, $mileage);
                        $identity = ['maintenance_id' => $item->id, 'owner_id' => $car->owner_id, 'cycle_id' => $item->cycle_id];
                        if (! $resource['reminderDue'] || DB::table('car_maintenance_reminders')->where($identity)->exists()) {
                            continue;
                        }

                        $label = ['oil' => 'Заменить масло', 'inspection' => 'Пройти осмотр', 'wash' => 'Помыть автомобиль'][$item->category];
                        $carName = trim($car->make.' '.$car->model) ?: 'Ваш автомобиль';
                        $notification = $this->notifications->createForOwner(
                            (int) $car->owner_id,
                            $label,
                            $carName.': скоро потребуется обслуживание.',
                            'service_reminder',
                            [
                                'carId' => (string) $car->id,
                                'category' => $item->category,
                                'cycleId' => $item->cycle_id,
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
            return;
        }
        $delivery = DB::transaction(function () use ($reminder, $item) {
            $car = Car::query()->lockForUpdate()->find($item->car_id);
            $current = $item->fresh();
            if (! $car || ! $current || (int) $car->owner_id !== (int) $reminder->owner_id || $current->cycle_id !== $reminder->cycle_id) {
                return null;
            }
            if (! $this->maintenance->resource($current, $this->maintenance->mileage($car))['reminderDue']) {
                return null;
            }
            $notification = AppNotification::query()->find($reminder->notification_id);
            $tokens = DevicePushToken::query()->where('owner_id', $car->owner_id)->pluck('token')->filter()->unique()->values()->all();
            if (! $notification || $tokens === []) {
                return null;
            }
            // Claim before contacting the provider: concurrent/repeated scheduler runs send at most once.
            $claimed = DB::table('car_maintenance_reminders')->where('id', $reminder->id)->whereNull('push_attempted_at')->update([
                'push_attempted_at' => now(),
                'updated_at' => now(),
            ]);

            return $claimed ? [$notification, $tokens] : null;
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
