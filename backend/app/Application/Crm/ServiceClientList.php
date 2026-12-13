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
            ->map(fn (array $row) => $this->item($detailing, $row, $cars, $photos, $bookings))
            ->sort(function (array $a, array $b) {
                $byVisit = ! empty($b['lastVisit']['at']) <=> ! empty($a['lastVisit']['at']);

                return $byVisit ?: strcmp(
                    (string) ($b['lastVisit']['at'] ?? $b['updatedAt'] ?? ''),
                    (string) ($a['lastVisit']['at'] ?? $a['updatedAt'] ?? ''),
                );
            })
            ->values();

        $today = now();
        $month = $today->copy()->startOfMonth();
        $visitDates = CarEvent::query()
            ->where('detailing_id', $detailing->id)
            ->where('source', 'service')
            ->where('at', '>=', $month)
            ->pluck('at');

        // Reconstruct growth of the current CRM list from creation and first visit dates.
        $dates = ['clients' => [], 'cars' => [], 'withVisits' => [], 'visitsThisMonth' => $visitDates->all()];
        foreach ($rows as $row) {
            if ($row['client']) {
                $dates['clients'][] = $row['client']->created_at;
                foreach ($row['current'] as $link) {
                    $dates['cars'][] = $link->created_at;
                }
            } else {
                $dates['cars'][] = $row['car']->created_at;
            }
            if ($row['visits']->isNotEmpty() && (! $row['client'] || $row['current']->isNotEmpty())) {
                $first = $row['visits']->last();
                $dates['withVisits'][] = $first->at ?? $first->created_at;
            }
        }
        $trends = [];
        foreach ($dates as $key => $timestamps) {
            $daily = array_fill(0, $today->day + 1, 0);
            foreach ($timestamps as $timestamp) {
                $day = ! $timestamp || $timestamp < $month ? 0 : min($today->day, $timestamp->day);
                $daily[$day]++;
            }
            for ($day = 1; $day <= $today->day; $day++) {
                $daily[$day] += $daily[$day - 1];
            }
            $trends[$key] = $daily;
        }

        return [
            'items' => $items,
            'stats' => [
                'clients' => $items->pluck('clientId')->filter()->count(),
                'cars' => $items->sum(fn (array $row) => count($row['cars'])),
                'visitsThisMonth' => $visitDates->count(),
                'trends' => $trends,
                'remindersDue' => $items->filter(fn (array $row) => $row['flags']['needsReminder'])->count(),
                'withVisits' => $items->filter(fn (array $row) => $row['flags']['hasVisits'] && ! $row['isFormerCar'])->count(),
                'withoutCars' => $items->filter(fn (array $row) => $row['isFormerCar'])->count(),
            ],
        ];
    }

    /**
     * Строка на клиента (все его авто) и строка на авто без клиента.
     *
     * @return Collection<int, array{client: ?DetailingClient, link: ?DetailingClientCar, car: ?Car, visits: Collection, current: Collection, former: Collection}>
     */
    private function rows(Collection $cars, Collection $clients, Collection $visits): Collection
    {
        $rows = collect();
        $byCar = $visits->groupBy('car_id');
        $byClient = $visits->groupBy('detailing_client_id');
        $takenCarIds = [];
        $formerCarIds = [];

        foreach ($clients as $client) {
            [$current, $former] = $client->cars->partition(fn (DetailingClientCar $link) => $link->status === DetailingClientCar::CURRENT);
            $current = $current->sortBy('id')->values();
            $former = $former->sortByDesc('ended_at')->values();
            foreach ($former as $link) {
                $formerCarIds[$link->car_id] = true;
            }
            foreach ($current as $link) {
                $takenCarIds[$link->car_id] = true;
            }

            $clientVisits = $byClient->get($client->id, collect());
            foreach ($current as $link) {
                $clientVisits = $clientVisits->concat($byCar->get($link->car_id, collect())->whereNull('detailing_client_id'));
            }
            $clientVisits = $clientVisits->unique('id')->sortByDesc(fn (CarEvent $e) => ($e->at ?? $e->created_at)?->getTimestamp())->values();

            if ($current->isEmpty() && ! $client->hasContacts() && $clientVisits->isEmpty()) {
                continue;
            }
            // Главное авто строки — где был последний визит, иначе первое добавленное.
            $lastCarId = $clientVisits->first()?->car_id;
            $link = $current->firstWhere('car_id', $lastCarId) ?? $current->first() ?? $former->first();
            $rows->push([
                'client' => $client,
                'link' => $link,
                'car' => $link ? $cars->get($link->car_id) : null,
                'visits' => $clientVisits,
                'current' => $current,
                'former' => $former,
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
            $rows->push(['client' => null, 'link' => null, 'car' => $car, 'visits' => $ownVisits, 'current' => collect(), 'former' => collect()]);
        }

        return $rows;
    }

    private function item(Detailing $detailing, array $row, Collection $cars, Collection $photos, Collection $bookings): array
    {
        /** @var ?DetailingClient $client */
        /** @var ?DetailingClientCar $link */
        /** @var ?Car $car */
        ['client' => $client, 'link' => $link, 'car' => $car, 'visits' => $visits, 'current' => $current, 'former' => $former] = $row;
        $isFormer = $client !== null && $current->isEmpty();
        $carIds = $client ? $current->pluck('car_id')->all() : [$car->id];
        $last = $visits->first();
        $lastAt = $last?->at ?? $last?->created_at;
        $nextAt = $last?->next_contact_at;
        $daysUntilNext = $nextAt ? now()->startOfDay()->diffInDays($nextAt->copy()->startOfDay(), false) : null;
        $needsReminder = $daysUntilNext !== null && $daysUntilNext <= 5;
        $requests = collect($carIds)
            ->flatMap(fn ($id) => $bookings->get($id, collect()))
            ->sortByDesc('created_at')
            ->map(fn (ServiceBookingRequest $request) => ServiceBookingRequestController::resource($request))
            ->values()
            ->all();

        return [
            'id' => $client ? 'client-'.$client->id : (string) $car->id,
            'clientId' => $client ? (string) $client->id : null,
            'isFormerCar' => $isFormer,
            // Карточку можно открыть. Нет — авто в гараже владельца, показываем то, что сервис записал сам.
            'carAccessible' => $car !== null,
            'car' => $car ? ApiResources::carForDetailing($car, $detailing, $isFormer ? null : $client) : self::snapshot($link),
            // Текущие авто клиента; у строки без клиента — само авто.
            'cars' => $client
                ? $current->map(fn (DetailingClientCar $l) => self::carBrief($l, $cars->get($l->car_id)))->values()->all()
                : [self::carBrief(null, $car)],
            'formerCars' => $former
                ->map(fn (DetailingClientCar $l) => self::snapshot($l) + ['endedAt' => optional($l->ended_at)->toISOString()])
                ->values()
                ->all(),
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
                'docsCount' => (int) collect($carIds)->sum(fn ($id) => $cars->get($id)?->docs_count ?? 0),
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

    private static function carBrief(?DetailingClientCar $link, ?Car $car): array
    {
        return array_merge(self::snapshot($link), $car ? [
            'id' => (string) $car->id,
            'make' => (string) $car->make,
            'model' => (string) $car->model,
            'year' => $car->year,
            'plate' => (string) $car->plate,
            'plateRegion' => (string) $car->plate_region,
            'vin' => (string) $car->vin,
        ] : [], [
            'linkId' => $link ? (string) $link->id : null,
            'accessible' => $car !== null,
            // Нет владельца — клиенту можно показать QR, чтобы он забрал авто в свой гараж.
            'hasOwner' => $car?->owner_id !== null,
        ]);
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
