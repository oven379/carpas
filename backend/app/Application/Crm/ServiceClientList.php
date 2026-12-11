<?php

namespace App\Application\Crm;

use App\Http\Controllers\Api\ServiceBookingRequestController;
use App\Http\Support\ApiResources;
use App\Http\Support\DetailingCarAccess;
use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\DetailingClientCar;
use App\Models\ServiceBookingRequest;
use Illuminate\Support\Collection;

/**
 * Список «Клиенты» сервиса. Строки трёх видов: клиент с текущим авто, клиент без авто (показываем последнее бывшее)
 * и авто, у которого клиент не указан.
 */
final class ServiceClientList
{
    public function build(Detailing $detailing): array
    {
        $cars = DetailingCarAccess::cabinetCarsQuery($detailing)
            ->with(['owner', 'detailing'])
            ->withCount('docs')
            ->get();
        $cars->loadMax(['events as finalized_mileage_max' => fn ($q) => $q->where('is_draft', false)], 'mileage_km');
        $cars = $cars->keyBy('id');

        $clients = DetailingClient::query()
            ->where('detailing_id', $detailing->id)
            ->with(['owner', 'cars'])
            ->get();

        $visits = CarEvent::query()
            ->where('detailing_id', $detailing->id)
            ->where('source', 'service')
            ->where(fn ($q) => $q
                ->whereIn('car_id', $cars->keys())
                ->orWhereIn('detailing_client_id', $clients->modelKeys()))
            ->orderByDesc('at')
            ->orderByDesc('created_at')
            ->get();

        $rows = $this->rows($cars, $clients, $visits);
        $photos = CarDoc::query()
            ->whereIn('event_id', $rows->map(fn (array $row) => $row['visits']->first()?->id)->filter()->values())
            ->whereNotNull('url')
            ->where('url', '!=', '')
            ->orderByDesc('created_at')
            ->get()
            ->groupBy('event_id');
        $bookings = ServiceBookingRequest::query()
            ->with(['owner', 'car', 'event', 'detailing'])
            ->where('detailing_id', $detailing->id)
            ->whereIn('car_id', $cars->keys())
            ->whereIn('status', [ServiceBookingRequest::STATUS_NEW, ServiceBookingRequest::STATUS_IN_WORK])
            ->orderByDesc('created_at')
            ->get()
            ->groupBy('car_id');

        $items = $rows
            ->map(fn (array $row) => $this->item($detailing, $row, $photos, $bookings))
            ->sort(function (array $a, array $b) {
                $byVisit = ! empty($b['lastVisit']['at']) <=> ! empty($a['lastVisit']['at']);

                return $byVisit ?: strcmp(
                    (string) ($b['lastVisit']['at'] ?? $b['updatedAt'] ?? ''),
                    (string) ($a['lastVisit']['at'] ?? $a['updatedAt'] ?? ''),
                );
            })
            ->values();

        return [
            'items' => $items,
            'stats' => [
                'clients' => $items->pluck('clientId')->filter()->unique()->count(),
                'cars' => $items->reject(fn (array $row) => $row['isFormerCar'])->count(),
                'visitsThisMonth' => CarEvent::query()
                    ->where('detailing_id', $detailing->id)
                    ->where('source', 'service')
                    ->where('at', '>=', now()->startOfMonth())
                    ->count(),
                'remindersDue' => $items->filter(fn (array $row) => $row['flags']['needsReminder'])->count(),
                'withVisits' => $items->filter(fn (array $row) => $row['flags']['hasVisits'] && ! $row['isFormerCar'])->count(),
            ],
        ];
    }

    /** @return Collection<int, array{client: ?DetailingClient, link: ?DetailingClientCar, car: ?Car, visits: Collection}> */
    private function rows(Collection $cars, Collection $clients, Collection $visits): Collection
    {
        $rows = collect();
        $byCar = $visits->groupBy('car_id');
        $byClient = $visits->groupBy('detailing_client_id');
        $takenCarIds = [];
        $formerCarIds = [];

        foreach ($clients as $client) {
            [$current, $former] = $client->cars->partition(fn (DetailingClientCar $link) => $link->status === DetailingClientCar::CURRENT);
            foreach ($former as $link) {
                $formerCarIds[$link->car_id] = true;
            }
            foreach ($current as $link) {
                $takenCarIds[$link->car_id] = true;
                $rows->push([
                    'client' => $client,
                    'link' => $link,
                    'car' => $cars->get($link->car_id),
                    'visits' => $byCar->get($link->car_id, collect())
                        ->whereIn('detailing_client_id', [null, $client->id])
                        ->values(),
                ]);
            }
            if ($current->isNotEmpty()) {
                continue;
            }

            $clientVisits = $byClient->get($client->id, collect());
            if (! $client->hasContacts() && $clientVisits->isEmpty()) {
                continue;
            }
            $link = $former->sortByDesc('ended_at')->first();
            $rows->push([
                'client' => $client,
                'link' => $link,
                'car' => $link ? $cars->get($link->car_id) : null,
                'visits' => $clientVisits,
            ]);
        }

        foreach ($cars as $car) {
            if (isset($takenCarIds[$car->id])) {
                continue;
            }
            $ownVisits = $byCar->get($car->id, collect())->whereNull('detailing_client_id')->values();
            // Бывшее авто клиента отдельной строкой не показываем, пока на нём не было нового визита.
            if (isset($formerCarIds[$car->id]) && $ownVisits->isEmpty()) {
                continue;
            }
            $rows->push(['client' => null, 'link' => null, 'car' => $car, 'visits' => $ownVisits]);
        }

        return $rows;
    }

    private function item(Detailing $detailing, array $row, Collection $photos, Collection $bookings): array
    {
        /** @var ?DetailingClient $client */
        /** @var ?DetailingClientCar $link */
        /** @var ?Car $car */
        ['client' => $client, 'link' => $link, 'car' => $car, 'visits' => $visits] = $row;
        $isFormer = $client !== null && $link?->status !== DetailingClientCar::CURRENT;
        $last = $visits->first();
        $lastAt = $last?->at ?? $last?->created_at;
        $nextAt = $link?->ended_reason === DetailingClientCar::ENDED_OTHER_OWNER ? null : $last?->next_contact_at;
        $daysUntilNext = $nextAt ? now()->startOfDay()->diffInDays($nextAt->copy()->startOfDay(), false) : null;
        $needsReminder = $daysUntilNext !== null && $daysUntilNext <= 5;
        $requests = $isFormer || ! $car ? [] : $bookings
            ->get($car->id, collect())
            ->map(fn (ServiceBookingRequest $request) => ServiceBookingRequestController::resource($request))
            ->values()
            ->all();

        return [
            'id' => $isFormer ? 'client-'.$client->id : (string) ($car?->id ?? $link->car_id),
            'clientId' => $client ? (string) $client->id : null,
            'isFormerCar' => $isFormer,
            // Карточку можно открыть. Нет — авто в гараже владельца, показываем то, что сервис записал сам.
            'carAccessible' => $car !== null,
            'car' => $car ? ApiResources::carForDetailing($car, $detailing, $isFormer ? null : $client) : self::snapshot($link),
            'client' => [
                'name' => (string) $client?->name,
                'phone' => (string) $client?->phone,
                'email' => (string) $client?->email,
                'note' => trim((string) $client?->note),
                'discountPercent' => $client?->discount_percent,
                'isRegisteredOwner' => $client?->owner_id !== null,
                'garageSlug' => trim((string) $client?->owner?->garage_slug),
            ],
            'lastVisit' => $last ? [
                'id' => (string) $last->id,
                'title' => trim((string) ($last->title ?: 'Визит')),
                'at' => optional($lastAt)->toISOString(),
                'mileageKm' => $last->mileage_km,
                'internalNote' => $last->internal_note ?? '',
                'nextContactAt' => optional($nextAt)->toISOString(),
                'services' => array_values(array_filter(array_merge(
                    is_array($last->services) ? $last->services : [],
                    is_array($last->maintenance_services) ? $last->maintenance_services : [],
                ))),
                'photos' => $photos
                    ->get($last->id, collect())
                    ->take(8)
                    ->map(fn (CarDoc $doc) => ApiResources::doc($doc))
                    ->values()
                    ->all(),
            ] : null,
            'nextReminder' => $nextAt ? [
                'at' => $nextAt->toISOString(),
                'daysLeft' => $daysUntilNext,
                'label' => $needsReminder ? 'Пора напомнить' : 'Запланировано',
                'recommendedAction' => $needsReminder
                    ? 'Отправить клиенту напоминание о повторном уходе'
                    : 'Контроль состояния после визита',
            ] : null,
            'stats' => [
                'visitsCount' => $visits->count(),
                'docsCount' => (int) ($car?->docs_count ?? 0),
            ],
            'bookingRequests' => $requests,
            'bookingRequestsCount' => count($requests),
            'latestBookingRequest' => $requests[0] ?? null,
            'flags' => [
                'needsReminder' => $needsReminder,
                'isNew' => $visits->isEmpty(),
                'hasVisits' => $visits->isNotEmpty(),
                'vip' => false,
            ],
            'updatedAt' => optional($car?->updated_at ?? $client?->updated_at)->toISOString(),
        ];
    }

    private static function snapshot(?DetailingClientCar $link): array
    {
        return [
            'id' => $link?->car_id ? (string) $link->car_id : '',
            'make' => (string) $link?->make,
            'model' => (string) $link?->model,
            'year' => $link?->year,
            'plate' => (string) $link?->plate,
            'plateRegion' => (string) $link?->plate_region,
            'vin' => (string) $link?->vin,
        ];
    }
}
