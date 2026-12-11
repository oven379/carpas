<?php

namespace App\Application\Crm;

use App\Http\Support\PendingOwnerPool;
use App\Models\Car;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\DetailingClientCar;
use App\Models\DetailingClientNote;
use Illuminate\Database\Eloquent\Builder;

/**
 * Перенос клиентов из полей cars.client_* и detailing_client_notes. Повторный запуск безопасен:
 * авто, у которых связь с клиентом уже есть, и перенесённые заметки пропускаются.
 */
final class BackfillServiceClients
{
    /** @var array<string, int> */
    private array $stats = ['clients' => 0, 'cars' => 0, 'accounts' => 0, 'questions' => 0, 'carsWithoutClient' => 0, 'notes' => 0, 'restoredFromNotes' => 0, 'notesLeft' => 0];

    /** @return array<string, int> */
    public function run(): array
    {
        $before = DetailingClient::query()->count();

        Detailing::query()
            ->where('email', '!=', PendingOwnerPool::DETAILING_EMAIL)
            ->orderBy('id')
            ->each(function (Detailing $detailing) {
                $this->carsOf($detailing)->with('owner')->orderBy('id')->each(
                    fn (Car $car) => $this->adoptCar($detailing, $car)
                );
                $this->restoreFromNotes($detailing);
            });

        $this->stats['clients'] = DetailingClient::query()->count() - $before;
        $this->stats['accounts'] = DetailingClient::query()->whereNotNull('owner_id')->count();
        $this->stats['questions'] = DetailingClientCar::query()->whereNotNull('question_owner_id')->count();
        $this->stats['notesLeft'] = DetailingClientNote::query()->whereNull('migrated_at')->count();

        return $this->stats;
    }

    /** Авто, контакты которых сервис видит сейчас. */
    private function carsOf(Detailing $detailing): Builder
    {
        return Car::query()->where(static fn (Builder $q) => $q
            ->where('detailing_id', $detailing->id)
            ->orWhereHas('events', static fn (Builder $events) => $events
                ->where('detailing_id', $detailing->id)
                ->where('source', 'service'))
            ->orWhereHas('detailingsWithCabinetLink', static fn (Builder $links) => $links
                ->where('detailings.id', $detailing->id)
                ->where('detailing_cabinet_cars.was_home', true)));
    }

    private function adoptCar(Detailing $detailing, Car $car): void
    {
        if (DetailingClientCar::query()->where('detailing_id', $detailing->id)->where('car_id', $car->id)->exists()) {
            return;
        }

        // Ключи старых заметок считаем до переноса — они зависят от полей авто.
        $notes = DetailingClientNote::query()
            ->where('detailing_id', $detailing->id)
            ->whereNull('migrated_at')
            ->whereIn('client_key', $this->noteKeys($car))
            ->orderByDesc('updated_at')
            ->get();

        $contacts = ServiceClients::normalize([
            'name' => $car->client_name,
            'phone' => $car->client_phone ?: $car->owner_phone,
            'email' => $car->client_email,
        ]);
        if (implode('', $contacts) !== '') {
            $client = ServiceClients::saveContacts($detailing, $car, $contacts);
        } elseif ($car->owner) {
            ServiceClients::connectOwner($detailing->id, $car, $car->owner);
            $client = ServiceClients::currentLink($detailing->id, $car->id)?->client;
        } elseif ($notes->isNotEmpty()) {
            $client = ServiceClients::forCar($detailing, $car);
        } else {
            $this->stats['carsWithoutClient']++;

            return;
        }

        $this->stats['cars']++;
        foreach ($notes as $note) {
            $this->moveNote($note, $client);
        }
    }

    /** @return array<int, string> */
    private function noteKeys(Car $car): array
    {
        $email = mb_strtolower(trim((string) $car->client_email));
        $phone = preg_replace('/\D+/', '', (string) ($car->client_phone ?: $car->owner_phone));

        return array_values(array_filter([
            $car->owner_id ? 'owner:'.$car->owner_id : null,
            $email !== '' ? 'email:'.$email : null,
            $phone !== '' ? 'phone:'.$phone : null,
            'car:'.$car->id,
        ]));
    }

    /** Заметки, чьё авто уже потеряло контакты: телефон или почта клиента остались в ключе. */
    private function restoreFromNotes(Detailing $detailing): void
    {
        DetailingClientNote::query()
            ->where('detailing_id', $detailing->id)
            ->whereNull('migrated_at')
            ->get()
            ->each(function (DetailingClientNote $note) use ($detailing) {
                [$type, $value] = array_pad(explode(':', $note->client_key, 2), 2, '');
                if (! in_array($type, ['email', 'phone'], true) || $value === '') {
                    return;
                }
                $contacts = ServiceClients::normalize([$type => $type === 'phone' ? '+'.$value : $value]);
                $client = ServiceClients::findByContacts($detailing->id, $contacts);
                if (! $client) {
                    $client = DetailingClient::query()->create(['detailing_id' => $detailing->id] + $contacts);
                    $this->stats['restoredFromNotes']++;
                }
                $this->moveNote($note, $client);
            });
    }

    private function moveNote(DetailingClientNote $note, DetailingClient $client): void
    {
        ServiceClients::appendNote($client, (string) $note->note, $note->discount_percent);
        $note->migrated_at = now();
        $note->timestamps = false;
        $note->save();
        $this->stats['notes']++;
    }
}
