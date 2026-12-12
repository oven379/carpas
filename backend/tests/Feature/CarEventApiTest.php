<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

class CarEventApiTest extends FeatureTestCase
{
    private function carForDetailing(int $detailingId): Car
    {
        return Car::query()->create([
            'detailing_id' => $detailingId,
            'vin' => '',
            'plate' => '',
            'make' => 'VW',
            'model' => 'Golf',
            'year' => 2019,
            'mileage_km' => 0,
            'price_rub' => 0,
            'color' => '',
            'city' => '',
            'hero' => null,
            'segment' => 'mass',
            'seller' => null,
        ]);
    }

    public function test_events_crud_for_owned_car(): void
    {
        $d = $this->detailing();
        $car = $this->carForDetailing($d->id);
        Sanctum::actingAs($d);

        $this->getJson("/api/cars/{$car->id}/events")->assertOk()->assertJsonCount(0);

        $store = $this->postJson("/api/cars/{$car->id}/events", [
            'title' => 'Мойка',
            'type' => 'visit',
            'mileageKm' => 12000,
            'services' => ['wash'],
        ]);
        $store->assertOk();
        $store->assertJsonPath('title', 'Мойка');
        $store->assertJsonPath('mileageKm', 12000);
        $store->assertJsonPath('allowPublicPhotos', true);
        $eventId = $store->json('id');

        $this->getJson("/api/cars/{$car->id}/events")
            ->assertOk()
            ->assertJsonCount(1);

        $this->deleteJson("/api/events/{$eventId}")
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->assertDatabaseMissing('car_events', ['id' => $eventId]);
    }

    public function test_service_event_saves_and_returns_care_tips(): void
    {
        $d = $this->detailing();
        $car = $this->carForDetailing($d->id);
        Sanctum::actingAs($d);

        $store = $this->postJson("/api/cars/{$car->id}/events", [
            'title' => 'Уход',
            'type' => 'visit',
            'mileageKm' => 5000,
            'services' => ['wash'],
            'careTips' => [
                'important' => 'Первые сутки не мойте под давлением',
                'tips' => ['Совет один', 'Совет два'],
            ],
        ]);
        $store->assertOk();
        $store->assertJsonPath('careTips.important', 'Первые сутки не мойте под давлением');
        $store->assertJsonPath('careTips.tips.0', 'Совет один');
        $store->assertJsonPath('careTips.tips.1', 'Совет два');
        $eventId = $store->json('id');

        $this->patchJson("/api/events/{$eventId}", [
            'allowPublicPhotos' => false,
        ])->assertOk()->assertJsonPath('allowPublicPhotos', false);

        $this->getJson("/api/cars/{$car->id}/events")
            ->assertOk()
            ->assertJsonPath('0.careTips.important', 'Первые сутки не мойте под давлением');
    }

    public function test_reuses_existing_detailing_draft_for_car(): void
    {
        $d = $this->detailing();
        $car = $this->carForDetailing($d->id);
        Sanctum::actingAs($d);

        $first = $this->postJson("/api/cars/{$car->id}/events", [
            'type' => 'visit',
            'isDraft' => true,
            'mileageKm' => 1000,
        ]);

        $first->assertOk()->assertJsonPath('isDraft', true);
        $draftId = $first->json('id');

        $second = $this->postJson("/api/cars/{$car->id}/events", [
            'type' => 'visit',
            'isDraft' => true,
            'mileageKm' => 2000,
        ]);

        $second->assertOk()
            ->assertJsonPath('id', $draftId)
            ->assertJsonPath('mileageKm', 1000);

        $this->patchJson("/api/events/{$draftId}", [
            'title' => 'Черновик с данными',
            'mileageKm' => 1300,
            'note' => 'Клиент оставил комментарий',
            'services' => ['wash'],
            'isDraft' => true,
        ])->assertOk()
            ->assertJsonPath('id', $draftId)
            ->assertJsonPath('title', 'Черновик с данными')
            ->assertJsonPath('isDraft', true);

        $this->postJson("/api/cars/{$car->id}/events", [
            'type' => 'visit',
            'isDraft' => true,
            'mileageKm' => 2000,
        ])->assertOk()
            ->assertJsonPath('id', $draftId)
            ->assertJsonPath('title', 'Черновик с данными')
            ->assertJsonPath('note', 'Клиент оставил комментарий');

        $this->assertDatabaseCount('car_events', 1);
    }

    public function test_cannot_update_or_delete_service_visit_after_the_day_it_was_entered(): void
    {
        $d = $this->detailing();
        $car = $this->carForDetailing($d->id);
        Sanctum::actingAs($d);

        $evt = CarEvent::query()->create([
            'detailing_id' => $d->id,
            'car_id' => $car->id,
            'owner_id' => null,
            'source' => 'service',
            'is_draft' => false,
            'at' => now()->subDays(3),
            'type' => 'visit',
            'title' => 'Старый визит',
            'mileage_km' => 5000,
            'services' => [],
            'maintenance_services' => [],
            'note' => null,
        ]);
        $evt->forceFill(['created_at' => now()->subDays(3)])->save();

        $this->patchJson("/api/events/{$evt->id}", ['title' => 'Правка'])
            ->assertForbidden();
        $this->deleteJson("/api/events/{$evt->id}")
            ->assertForbidden();
        $this->assertDatabaseHas('car_events', ['id' => $evt->id]);
    }

    public function test_events_for_foreign_car_return_404(): void
    {
        $ownerDet = $this->detailing();
        $car = $this->carForDetailing($ownerDet->id);
        $client = Owner::query()->create([
            'email' => 'foreign-car-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
        ]);
        $car->owner_id = $client->id;
        $car->save();

        Sanctum::actingAs($this->detailing());

        $this->getJson("/api/cars/{$car->id}/events")->assertNotFound();
        $this->postJson("/api/cars/{$car->id}/events", ['title' => 'x'])->assertNotFound();
    }

    public function test_detailing_events_index_excludes_owner_garage_history(): void
    {
        $d = $this->detailing();
        $car = $this->carForDetailing($d->id);
        $owner = Owner::query()->create([
            'email' => 'o-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
            'name' => 'Владелец',
        ]);
        $car->owner_id = $owner->id;
        $car->save();

        CarEvent::query()->create([
            'detailing_id' => $d->id,
            'car_id' => $car->id,
            'owner_id' => $owner->id,
            'source' => 'owner',
            'is_draft' => false,
            'at' => now(),
            'type' => 'visit',
            'title' => 'Запись из гаража',
            'mileage_km' => 1000,
            'services' => [],
            'maintenance_services' => [],
            'note' => null,
        ]);

        Sanctum::actingAs($d);
        $this->postJson("/api/cars/{$car->id}/events", [
            'title' => 'Мойка',
            'type' => 'visit',
            'mileageKm' => 12000,
            'services' => ['wash'],
        ])->assertOk();

        $this->getJson("/api/cars/{$car->id}/events")
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.title', 'Мойка');
    }
}
