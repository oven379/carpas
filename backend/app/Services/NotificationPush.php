<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\DevicePushToken;
use Illuminate\Support\Facades\Log;

/**
 * Пуш для внутреннего уведомления: на все устройства получателя (владельца или сервиса),
 * с данными для перехода в приложении и числом непрочитанных на иконке.
 */
class NotificationPush
{
    /** Поля `data` уведомления, которые нужны приложению, чтобы открыть нужный экран. */
    private const ROUTE_KEYS = ['carId', 'eventId', 'claimId', 'detailingId', 'requestType', 'requestId'];

    public function __construct(
        private readonly FcmV1Client $client,
        private readonly PushSettings $settings,
    ) {}

    /**
     * Отправить сейчас. Ошибки доставки не пробрасываются: уведомление в приложении уже создано.
     *
     * @return array{sent: int, failed: int, errors: list<string>}
     */
    public function send(AppNotification $notification): array
    {
        $empty = ['sent' => 0, 'failed' => 0, 'errors' => []];
        $ownerId = (int) ($notification->owner_id ?? 0);
        $detailingId = (int) ($notification->detailing_id ?? 0);
        $audience = $ownerId > 0 ? 'owners' : ($detailingId > 0 ? 'detailings' : '');
        if ($audience === '' || ! $this->settings->isEnabledForAudience($audience) || ! $this->client->canSendAny()) {
            return $empty;
        }

        $tokens = DevicePushToken::query()
            ->where($ownerId > 0 ? 'owner_id' : 'detailing_id', $ownerId > 0 ? $ownerId : $detailingId)
            ->pluck('token')
            ->filter()
            ->unique()
            ->values()
            ->all();
        if ($tokens === []) {
            return $empty;
        }

        try {
            $result = $this->client->sendToTokens(
                $tokens,
                (string) $notification->title,
                (string) $notification->body,
                $this->payload($notification),
                $this->unreadCount($ownerId, $detailingId),
            );
        } catch (\Throwable $error) {
            Log::warning('notification_push_failed', ['notification_id' => $notification->id, 'exception' => get_class($error)]);
            $result = ['sent' => 0, 'failed' => count($tokens), 'errors' => [get_class($error)]];
        }

        $notification->push_sent = (int) ($result['sent'] ?? 0) > 0;
        $notification->push_failed = (int) ($result['failed'] ?? 0) > 0;
        $notification->save();

        return $result;
    }

    /** Отправить после ответа клиенту: запрос (например, сохранение визита) не ждёт сервис пушей. */
    public function sendAfterResponse(AppNotification $notification): void
    {
        $id = (int) $notification->id;
        dispatch(function () use ($id) {
            $fresh = AppNotification::query()->find($id);
            // Уже пытались отправить — второй раз не шлём (повторный вызов не продублирует пуш).
            if ($fresh && ! $fresh->push_sent && ! $fresh->push_failed) {
                app(self::class)->send($fresh);
            }
        })->afterResponse();
    }

    /** @return array<string, string|int> */
    private function payload(AppNotification $notification): array
    {
        $data = is_array($notification->data) ? $notification->data : [];
        $payload = [
            'notificationId' => (string) $notification->id,
            'kind' => (string) $notification->kind,
            'audience' => $notification->owner_id ? 'owner' : 'detailing',
        ];
        foreach (self::ROUTE_KEYS as $key) {
            if (isset($data[$key]) && is_scalar($data[$key]) && (string) $data[$key] !== '') {
                $payload[$key] = (string) $data[$key];
            }
        }

        return $payload;
    }

    private function unreadCount(int $ownerId, int $detailingId): int
    {
        $query = AppNotification::query()->whereNull('read_at');
        $ownerId > 0 ? $query->where('owner_id', $ownerId) : $query->where('detailing_id', $detailingId);

        return max(1, (int) $query->count());
    }
}
