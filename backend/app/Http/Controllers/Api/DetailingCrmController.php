<?php

namespace App\Http\Controllers\Api;

use App\Application\Cars\RemoveCarFromDetailingCabinet;
use App\Application\Crm\ServiceClientList;
use App\Application\Crm\ServiceClients;
use App\Http\Controllers\Controller;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\DevicePushToken;
use App\Services\FcmV1Client;
use App\Services\InternalNotificationService;
use App\Services\NotificationPush;
use App\Services\PushSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class DetailingCrmController extends Controller
{
    public function __construct(
        private readonly FcmV1Client $fcm,
        private readonly PushSettings $pushSettings,
        private readonly InternalNotificationService $notifications,
        private readonly NotificationPush $push,
    ) {}

    public function clients(Request $request, ServiceClientList $list)
    {
        /** @var Detailing $d */
        $d = $request->user();

        return response()->json($list->build($d));
    }

    /** Заметка из строки авто, у которого ещё нет клиента: создаём клиента без контактов. */
    public function updateClientNote(Request $request, $carId)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $client = ServiceClients::currentLink($d->id, (int) $carId)?->client;
        if (! $client) {
            $car = DetailingCarAccess::cabinetCarsQuery($d)->findOrFail((int) $carId);
        }
        $data = $this->validateNote($request);

        return $this->saveNote($client ?? ServiceClients::forCar($d, $car), $data);
    }

    public function updateClient(Request $request, $clientId)
    {
        return $this->saveNote($this->findClient($request, $clientId), $this->validateNote($request));
    }

    /** Удаляет контакты, заметку и связи с авто. Визиты остаются в истории авто без клиента. */
    public function destroyClient(Request $request, $clientId, RemoveCarFromDetailingCabinet $removeCar)
    {
        $client = $this->findClient($request, $clientId);
        /** @var Detailing $detailing */
        $detailing = $request->user();

        DB::transaction(static function () use ($client, $detailing, $removeCar) {
            // Авто клиента без подтверждённых визитов этого сервиса уходят вместе с клиентом:
            // из кабинета сервиса, а пустая карточка без владельца и других сервисов — целиком.
            $carIds = $client->cars()->current()->whereNotNull('car_id')->pluck('car_id');
            foreach ($carIds as $carId) {
                $hasVisits = CarEvent::query()
                    ->where('car_id', $carId)
                    ->where('detailing_id', $detailing->id)
                    ->where('is_draft', false)
                    ->exists();
                $car = $hasVisits ? null : Car::query()->find($carId);
                if ($car !== null && DetailingCarAccess::detailingHasCar($detailing, $car)) {
                    $removeCar->handle($detailing, (int) $carId);
                }
            }

            // Старые поля авто ещё читает поиск дублей — стираем их, если там контакты именно этого клиента.
            Car::query()
                ->whereIn('id', $client->cars()->whereNotNull('car_id')->select('car_id'))
                ->where(fn ($q) => $q
                    ->when(trim((string) $client->phone) !== '', fn ($q) => $q->orWhere('client_phone', $client->phone))
                    ->when(trim((string) $client->email) !== '', fn ($q) => $q->orWhereRaw('lower(client_email) = ?', [mb_strtolower($client->email)]))
                    ->orWhere(fn ($q) => $q->where('client_phone', '')->where('client_email', '')->where('client_name', (string) $client->name)))
                ->update(['client_name' => '', 'client_phone' => '', 'client_email' => '']);
            $client->delete();
        });

        return response()->json(['ok' => true]);
    }

    private function findClient(Request $request, $clientId): DetailingClient
    {
        return DetailingClient::query()->where('detailing_id', $request->user()->id)->findOrFail((int) $clientId);
    }

    private function validateNote(Request $request): array
    {
        return $request->validate([
            'note' => ['nullable', 'string', 'max:1000'],
            'discountPercent' => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);
    }

    private function saveNote(DetailingClient $client, array $data)
    {
        $client->note = trim((string) ($data['note'] ?? ''));
        if (array_key_exists('discountPercent', $data)) {
            $client->discount_percent = $data['discountPercent'];
        }
        $client->save();

        return response()->json([
            'clientId' => (string) $client->id,
            'clientNote' => $client->note,
            'discountPercent' => $client->discount_percent,
        ]);
    }

    public function sendOwnerPush(Request $request, $carId)
    {
        /** @var Detailing $d */
        $d = $request->user();
        $car = DetailingCarAccess::findCarForDetailingOrFail($d, (int) $carId);

        $data = $request->validate([
            'kind' => ['required', 'string', Rule::in(['reminder', 'wash_complete', 'car_ready'])],
            'body' => ['nullable', 'string', 'max:300'],
        ]);

        if (! $this->pushSettings->isEnabledForAudience('owners')) {
            return response()->json([
                'ok' => false,
                'message' => 'Push для владельцев выключен в админ-панели.',
            ], 409);
        }

        if (! $this->fcm->canSendAny()) {
            return response()->json([
                'ok' => false,
                'message' => 'Push не настроен: задайте FCM или включите EXPO_PUSH_ENABLED.',
            ], 503);
        }

        if (! $car->owner_id) {
            return response()->json([
                'ok' => false,
                'message' => 'У клиента нет аккаунта владельца в приложении. Push можно отправить только владельцу, который вошёл в приложение и разрешил уведомления.',
            ], 422);
        }

        $carName = trim(implode(' ', array_filter([(string) $car->make, (string) $car->model]))) ?: 'Ваш автомобиль';
        $serviceName = trim((string) $d->name) ?: 'КарПас';
        $kind = (string) $data['kind'];
        $isReady = in_array($kind, ['wash_complete', 'car_ready'], true);
        $title = $isReady ? 'Машина готова' : 'Напоминание от сервиса';
        $defaultBody = $isReady
            ? $carName.' готов. '.$serviceName.' ждёт вас.'
            : $serviceName.' напоминает: пора проверить состояние '.$carName.' после визита.';
        $body = trim((string) ($data['body'] ?? '')) ?: $defaultBody;

        $tokens = DevicePushToken::query()
            ->where('owner_id', $car->owner_id)
            ->pluck('token')
            ->filter()
            ->unique()
            ->values()
            ->all();

        if ($tokens === []) {
            $this->notifications->createForOwner(
                (int) $car->owner_id,
                $title,
                $body,
                $isReady ? 'car_ready' : 'service_reminder',
                ['carId' => (string) $car->id, 'detailingId' => (string) $d->id],
                false,
                false,
                false,
            );

            return response()->json([
                'ok' => true,
                'sent' => 0,
                'failed' => 0,
                'internal_created' => 1,
                'message' => 'Внутреннее уведомление создано. У владельца пока нет устройства с разрешёнными push-уведомлениями.',
            ]);
        }

        // Сначала уведомление: пуш несёт его id, приложение по нажатию отметит его прочитанным.
        $notification = $this->notifications->createForOwner(
            (int) $car->owner_id,
            $title,
            $body,
            $isReady ? 'car_ready' : 'service_reminder',
            ['carId' => (string) $car->id, 'detailingId' => (string) $d->id],
        );
        $result = $this->push->send($notification);

        return response()->json([
            'ok' => true,
            'sent' => $result['sent'],
            'failed' => $result['failed'],
            'internal_created' => 1,
            'errors' => $result['errors'],
            'message' => $result['sent'] > 0 ? 'Push отправлен.' : 'Push не доставлен.',
        ]);
    }
}
