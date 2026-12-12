<?php

namespace App\Application\Crm;

use App\Http\Support\AccountPhoneUniqueness;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\DetailingClientCar;
use App\Models\Owner;
use Illuminate\Support\Facades\DB;

/**
 * Связь «клиент сервиса — авто». Единственное место, где она меняется.
 * Клиента может удалить только сам сервис. Правила — docs/CRM_CLIENTS.md.
 */
final class ServiceClients
{
    public static function currentLink(int $detailingId, int $carId): ?DetailingClientCar
    {
        return DetailingClientCar::query()
            ->current()
            ->where('detailing_id', $detailingId)
            ->where('car_id', $carId)
            ->with('client')
            ->first();
    }

    /**
     * Сервис указал контакты в карточке авто.
     *
     * @param  array{name?: ?string, phone?: ?string, email?: ?string}  $contacts
     */
    public static function saveContacts(Detailing $detailing, Car $car, array $contacts): ?DetailingClient
    {
        $contacts = self::normalize($contacts);

        return DB::transaction(static function () use ($detailing, $car, $contacts) {
            self::lock($detailing->id);
            $link = self::currentLink($detailing->id, $car->id);

            if (implode('', $contacts) === '') {
                if ($link && $link->client->hasContacts()) {
                    $link->end(DetailingClientCar::ENDED_BY_SERVICE);
                }

                return null;
            }

            if ($link && self::isSamePerson($link->client, $contacts)) {
                $link->client->update($contacts);
                self::snapshot($link, $car);

                return $link->client;
            }

            $client = self::findByContacts($detailing->id, $contacts);
            if ($client) {
                self::fillBlanks($client, $contacts);
            } else {
                $client = DetailingClient::query()->create(['detailing_id' => $detailing->id] + $contacts);
            }
            self::linkCar($client, $car, DetailingClientCar::ENDED_BY_SERVICE);
            if ($car->owner_id && ($owner = Owner::query()->find($car->owner_id))) {
                self::syncCarOwner($car, $owner);
            }

            return $client->fresh();
        });
    }

    /** Клиент для авто без контактов: например, сервис пишет заметку. */
    public static function forCar(Detailing $detailing, Car $car): DetailingClient
    {
        return DB::transaction(static function () use ($detailing, $car) {
            self::lock($detailing->id);
            if ($link = self::currentLink($detailing->id, $car->id)) {
                return $link->client;
            }
            $client = DetailingClient::query()->create(['detailing_id' => $detailing->id]);
            self::linkCar($client, $car, DetailingClientCar::ENDED_BY_SERVICE);

            return $client;
        });
    }

    /**
     * У авто появился владелец. Контакты совпали — это клиент сервиса; нет — сервису задаём вопрос, клиента не меняем.
     */
    public static function syncCarOwner(Car $car, Owner $owner): void
    {
        DetailingClientCar::query()
            ->current()
            ->where('car_id', $car->id)
            ->with('client')
            ->get()
            ->each(static function (DetailingClientCar $link) use ($owner) {
                $client = $link->client;
                if ((int) $client->owner_id === (int) $owner->id) {
                    $isClient = true;
                } else {
                    $isClient = $client->owner_id === null && self::matchesOwner($client, $owner);
                    if ($isClient) {
                        self::bindOwner($client, $owner);
                    }
                }
                DetailingClientCar::query()->whereKey($link->id)->update([
                    'question_owner_id' => $isClient ? null : $owner->id,
                ]);
            });
    }

    /**
     * Ответ сервиса на вопрос «Это ваш клиент?». «Да» — аккаунт привязывается к клиенту, «Нет» — авто у клиента
     * становится бывшим. Если владелец авто уже сменился, вопрос просто снимается.
     */
    public static function answerOwnerQuestion(DetailingClientCar $link, bool $isClient): void
    {
        DB::transaction(static function () use ($link, $isClient) {
            self::lock($link->detailing_id);
            $link->refresh();
            $ownerId = $link->question_owner_id;
            $car = $link->car_id ? Car::query()->find($link->car_id) : null;
            $owner = $ownerId ? Owner::query()->find($ownerId) : null;
            if (! $owner || ! $car || (int) $car->owner_id !== (int) $ownerId || $link->status !== DetailingClientCar::CURRENT) {
                $link->update(['question_owner_id' => null]);

                return;
            }
            if (! $isClient) {
                self::snapshot($link, $car);
                $link->end(DetailingClientCar::ENDED_OTHER_OWNER);

                return;
            }
            if ($link->client->owner_id === null) {
                self::bindOwner($link->client, $owner);
            }
            DetailingClientCar::query()->whereKey($link->id)->update(['question_owner_id' => null]);
        });
    }

    /** Владелец сам связался с сервисом (заявка, согласие, запись): он клиент, его контакты сервис видит. */
    public static function connectOwner(int $detailingId, Car $car, Owner $owner): void
    {
        DB::transaction(static function () use ($detailingId, $car, $owner) {
            self::lock($detailingId);
            if (! self::currentLink($detailingId, $car->id)) {
                $contacts = self::normalize(['name' => $owner->name, 'phone' => $owner->phone, 'email' => $owner->email]);
                $client = DetailingClient::query()
                    ->where('detailing_id', $detailingId)
                    ->where('owner_id', $owner->id)
                    ->first()
                    ?? self::findByContacts($detailingId, $contacts, true)
                    ?? new DetailingClient(['detailing_id' => $detailingId]);
                $client->owner_id = $owner->id;
                $client->detailing_id = $detailingId;
                self::fillBlanks($client, $contacts);
                self::linkCar($client, $car, DetailingClientCar::ENDED_BY_SERVICE);
            }
            self::syncCarOwner($car, $owner);
        });
    }

    /** Владелец убрал авто: у клиентов с этим аккаунтом оно становится бывшим. Вызывать до удаления карточки. */
    public static function releaseOwner(Car $car, int $ownerId): void
    {
        DetailingClientCar::query()
            ->where('car_id', $car->id)
            ->where('question_owner_id', $ownerId)
            ->update(['question_owner_id' => null]);

        DetailingClientCar::query()
            ->current()
            ->where('car_id', $car->id)
            ->whereHas('client', static fn ($q) => $q->where('owner_id', $ownerId))
            ->get()
            ->each(static function (DetailingClientCar $link) use ($car) {
                self::snapshot($link, $car);
                $link->end(DetailingClientCar::ENDED_REMOVED);
            });
    }

    /** Сервис убрал авто из кабинета. Клиент с контактами остаётся, пустая запись удаляется. */
    public static function releaseService(Detailing $detailing, Car $car): void
    {
        if (! $link = self::currentLink($detailing->id, $car->id)) {
            return;
        }
        $client = $link->client;
        self::snapshot($link, $car);
        $link->end(DetailingClientCar::ENDED_BY_SERVICE);
        if (! $client->hasContacts() && trim((string) $client->note) === '' && ! $client->cars()->current()->exists()) {
            $client->delete();
        }
    }

    /** Карточки слились: связи переходят на итоговую. */
    public static function moveCar(Car $from, Car $to): void
    {
        DetailingClientCar::query()->where('car_id', $from->id)->get()->each(static function (DetailingClientCar $link) use ($to) {
            $taken = $link->status === DetailingClientCar::CURRENT ? self::currentLink($link->detailing_id, $to->id) : null;
            if ($taken) {
                if ((int) $taken->detailing_client_id === (int) $link->detailing_client_id) {
                    $link->delete();

                    return;
                }
                $link->end(DetailingClientCar::ENDED_BY_SERVICE);
            }
            $link->update(['car_id' => $to->id]);
        });
    }

    /** Сделать клиента текущим для авто; прежний остаётся с бывшим авто. Визиты «без клиента» достаются ему. */
    public static function linkCar(DetailingClient $client, Car $car, string $endReason): DetailingClientCar
    {
        $link = self::currentLink($client->detailing_id, $car->id);
        if ($link && (int) $link->detailing_client_id !== (int) $client->id) {
            $link->end($endReason);
            $link = null;
        }
        // Авто вернулось к прежнему клиенту — продолжаем ту же связь.
        $link ??= DetailingClientCar::query()->firstOrNew([
            'detailing_id' => $client->detailing_id,
            'detailing_client_id' => $client->id,
            'car_id' => $car->id,
        ]);
        $link->fill([
            'status' => DetailingClientCar::CURRENT,
            'ended_at' => null,
            'ended_reason' => null,
        ]);
        self::snapshot($link, $car);

        CarEvent::query()
            ->where('car_id', $car->id)
            ->where('detailing_id', $client->detailing_id)
            ->where('source', 'service')
            ->whereNull('detailing_client_id')
            ->update(['detailing_client_id' => $client->id]);

        return $link;
    }

    /** Привязать аккаунт к клиенту. Если у сервиса уже есть клиент с этим аккаунтом — объединить их. */
    public static function bindOwner(DetailingClient $client, Owner $owner): DetailingClient
    {
        $existing = DetailingClient::query()
            ->where('detailing_id', $client->detailing_id)
            ->where('owner_id', $owner->id)
            ->whereKeyNot($client->id)
            ->first();
        if ($existing) {
            return self::mergeClients($existing, $client);
        }
        $client->update(['owner_id' => $owner->id]);

        return $client;
    }

    public static function mergeClients(DetailingClient $into, DetailingClient $from): DetailingClient
    {
        DetailingClientCar::query()->where('detailing_client_id', $from->id)->update(['detailing_client_id' => $into->id]);
        CarEvent::query()->where('detailing_client_id', $from->id)->update(['detailing_client_id' => $into->id]);
        self::fillBlanks($into, $from->only(['name', 'phone', 'email']));
        self::appendNote($into, (string) $from->note, $from->discount_percent);
        $from->delete();

        return $into;
    }

    public static function appendNote(DetailingClient $client, string $note, ?int $discount): void
    {
        $note = trim($note);
        $current = trim((string) $client->note);
        if ($note !== '' && ! str_contains($current, $note)) {
            $client->note = $current === '' ? $note : $current."\n".$note;
        }
        $client->discount_percent ??= $discount;
        $client->save();
    }

    public static function matchesOwner(DetailingClient $client, Owner $owner): bool
    {
        return self::sharesContact(
            $client->only(['phone', 'email']),
            ['phone' => (string) $owner->phone, 'email' => (string) $owner->email],
        );
    }

    /** @param  array{name: string, phone: string, email: string}  $contacts */
    public static function findByContacts(int $detailingId, array $contacts, bool $withoutOwner = false): ?DetailingClient
    {
        $phone = AccountPhoneUniqueness::comparableDigitsRu($contacts['phone']);
        $email = mb_strtolower(trim($contacts['email']));
        foreach (['phone_key' => strlen($phone) === 10 ? $phone : '', 'email' => $email] as $column => $value) {
            if ($value === '') {
                continue;
            }
            $client = DetailingClient::query()
                ->where('detailing_id', $detailingId)
                ->where($column, $value)
                ->when($withoutOwner, static fn ($q) => $q->whereNull('owner_id'))
                ->orderBy('id')
                ->first();
            if ($client) {
                return $client;
            }
        }

        return null;
    }

    /** @return array{name: string, phone: string, email: string} */
    public static function normalize(array $contacts): array
    {
        return [
            'name' => trim((string) ($contacts['name'] ?? '')),
            'phone' => trim((string) ($contacts['phone'] ?? '')),
            'email' => mb_strtolower(trim((string) ($contacts['email'] ?? ''))),
        ];
    }

    /** Правка контактов или уже другой человек: другой — если сменились и имя, и все известные контакты. */
    private static function isSamePerson(DetailingClient $client, array $contacts): bool
    {
        return trim($client->phone.$client->email) === ''
            || mb_strtolower($client->name) === mb_strtolower($contacts['name'])
            || self::sharesContact($client->only(['phone', 'email']), $contacts);
    }

    private static function sharesContact(array $a, array $b): bool
    {
        $phone = AccountPhoneUniqueness::comparableDigitsRu($a['phone']);
        $email = mb_strtolower(trim($a['email']));

        return (strlen($phone) === 10 && $phone === AccountPhoneUniqueness::comparableDigitsRu($b['phone']))
            || ($email !== '' && $email === mb_strtolower(trim($b['email'])));
    }

    private static function fillBlanks(DetailingClient $client, array $contacts): void
    {
        foreach (['name', 'phone', 'email'] as $field) {
            if (trim((string) $client->{$field}) === '') {
                $client->{$field} = $contacts[$field];
            }
        }
        $client->save();
    }

    private static function snapshot(DetailingClientCar $link, Car $car): void
    {
        $link->fill([
            'make' => (string) $car->make,
            'model' => (string) $car->model,
            'year' => $car->year,
            'plate' => (string) $car->plate,
            'plate_region' => (string) $car->plate_region,
            'vin' => (string) $car->vin,
        ])->save();
    }

    /** Одновременные сохранения одного сервиса не должны создать двух одинаковых клиентов. */
    private static function lock(int $detailingId): void
    {
        Detailing::query()->whereKey($detailingId)->lockForUpdate()->first(['id']);
    }
}
