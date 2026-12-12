<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\CarShare;
use App\Models\Detailing;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Действия владельца авто не должны стирать визиты и клиентов сервиса и раскрывать контакты прежнего клиента. */
class ServiceClientPreservedTest extends FeatureTestCase
{
    private const VIN = 'WBA12345678901234';

    private function owner(): Owner
    {
        return Owner::query()->create([
            'email' => 'o-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
            'name' => 'Пётр',
        ]);
    }

    private function serviceCar(Detailing $studio): Car
    {
        $car = Car::query()->create([
            'detailing_id' => $studio->id,
            'vin' => self::VIN,
            'make' => 'BMW',
            'model' => 'X5',
            'year' => 2019,
            'client_name' => 'Иван',
            'client_phone' => '+79990001122',
            'client_email' => 'ivan@example.test',
        ]);
        $this->linkClients();

        return $car;
    }

    private function event(Car $car, array $attributes): CarEvent
    {
        return CarEvent::query()->create(array_merge([
            'car_id' => $car->id,
            'is_draft' => false,
            'at' => now(),
            'title' => 'Визит',
        ], $attributes));
    }

    public function test_owner_delete_keeps_service_visits_and_erases_private_data(): void
    {
        $studio = $this->detailing();
        $owner = $this->owner();
        $car = $this->serviceCar($studio);
        $visit = $this->event($car, ['source' => 'service', 'detailing_id' => $studio->id]);

        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $car->id])->assertOk();
        $private = $this->event($car, ['source' => 'owner', 'owner_id' => $owner->id]);
        $docAttributes = ['car_id' => $car->id, 'title' => 'Файл', 'kind' => 'photo', 'url' => 'x.jpg', 'created_at' => now()];
        $privateDoc = CarDoc::query()->create(['source' => 'owner', 'owner_id' => $owner->id] + $docAttributes);
        $serviceDoc = CarDoc::query()->create(['source' => 'service', 'detailing_id' => $studio->id] + $docAttributes);
        CarShare::query()->create(['car_id' => $car->id, 'token' => 'tok', 'created_at' => now()]);

        $this->deleteJson('/api/owners/cars/'.$car->id)->assertOk();

        $this->assertDatabaseHas('cars', ['id' => $car->id, 'owner_id' => null]);
        $this->assertDatabaseHas('car_events', ['id' => $visit->id]);
        $this->assertDatabaseHas('car_docs', ['id' => $serviceDoc->id]);
        $this->assertDatabaseMissing('car_events', ['id' => $private->id]);
        $this->assertDatabaseMissing('car_docs', ['id' => $privateDoc->id]);
        $this->assertDatabaseMissing('car_shares', ['car_id' => $car->id]);

        Sanctum::actingAs($studio);
        $this->getJson('/api/detailings/crm/clients')
            ->assertOk()
            ->assertJsonPath('items.0.client.name', 'Иван')
            ->assertJsonPath('items.0.stats.visitsCount', 1);
    }

    public function test_client_without_visits_returns_to_crm_after_owner_removes_car(): void
    {
        $studio = $this->detailing();
        $car = $this->serviceCar($studio);

        Sanctum::actingAs($this->owner());
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $car->id])->assertOk();
        $this->deleteJson('/api/owners/cars/'.$car->id)->assertOk();

        Sanctum::actingAs($studio);
        $this->getJson('/api/detailings/crm/clients')->assertOk()->assertJsonPath('items.0.cars.0.id', (string) $car->id)
            ->assertJsonPath('items.0.client.name', 'Иван')
            ->assertJsonPath('items.0.client.phone', '+79990001122');
        $this->assertDatabaseHas('cars', ['id' => $car->id, 'client_phone' => '+79990001122']);
    }

    public function test_other_linked_service_does_not_get_client_contacts(): void
    {
        $home = $this->detailing();
        $other = $this->detailing();
        $car = $this->serviceCar($home);
        $car->detailingsWithCabinetLink()->attach($other->id);

        Sanctum::actingAs($this->owner());
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $car->id])->assertOk();
        $this->deleteJson('/api/owners/cars/'.$car->id)->assertOk();

        $this->assertDatabaseHas('detailing_cabinet_cars', ['car_id' => $car->id, 'detailing_id' => $home->id]);
        Sanctum::actingAs($other);
        $this->getJson('/api/detailings/crm/clients')
            ->assertOk()
            ->assertJsonPath('items.0.id', (string) $car->id)
            ->assertJsonPath('items.0.client.name', '')
            ->assertJsonPath('items.0.client.phone', '');
    }

    public function test_owner_delete_removes_purely_personal_car(): void
    {
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'vin' => self::VIN]);
        $this->event($car, ['source' => 'owner', 'owner_id' => $owner->id]);

        Sanctum::actingAs($owner);
        $this->deleteJson('/api/owners/cars/'.$car->id)->assertOk();

        $this->assertDatabaseMissing('cars', ['id' => $car->id]);
    }

    public function test_vin_merge_keeps_client_contacts_and_service_link(): void
    {
        $studio = $this->detailing();
        $donor = $this->serviceCar($studio);
        $visit = $this->event($donor, ['source' => 'service', 'detailing_id' => $studio->id]);

        Sanctum::actingAs($this->owner());
        $response = $this->postJson('/api/owners/cars', [
            'vin' => self::VIN, 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true,
        ])->assertOk();
        $id = (int) $response->json('id');

        $this->assertDatabaseMissing('cars', ['id' => $donor->id]);
        $this->assertDatabaseHas('cars', [
            'id' => $id,
            'client_name' => 'Иван',
            'client_phone' => '+79990001122',
            'client_email' => 'ivan@example.test',
        ]);
        $this->assertDatabaseHas('car_events', ['id' => $visit->id, 'car_id' => $id]);
        $this->assertDatabaseHas('detailing_cabinet_cars', ['car_id' => $id, 'detailing_id' => $studio->id]);
        $this->assertStringNotContainsString('79990001122', $response->getContent());
    }

    public function test_owner_never_receives_contacts_of_service_client(): void
    {
        $studio = $this->detailing();
        $car = $this->serviceCar($studio);
        $visit = $this->event($car, ['source' => 'service', 'detailing_id' => $studio->id]);

        Sanctum::actingAs($this->owner());
        $responses = [
            $this->postJson('/api/owners/cars/attach-existing', ['carId' => $car->id]),
            $this->getJson('/api/owners/cars'),
            $this->getJson('/api/owners/cars/'.$car->id),
            $this->patchJson('/api/owners/cars/'.$car->id, ['color' => 'чёрный']),
            $this->postJson('/api/owners/service-booking-requests', ['carId' => $car->id, 'eventId' => $visit->id]),
            $this->getJson('/api/notifications'),
            $this->postJson('/api/owners/cars/'.$car->id.'/unlink'),
        ];

        foreach ($responses as $response) {
            $response->assertSuccessful();
            $this->assertStringNotContainsString('79990001122', $response->getContent());
            $this->assertStringNotContainsString('ivan@example.test', $response->getContent());
        }
    }
}
