<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\DetailingClient;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** QR владельца (сервис добавляет авто) и QR сервиса (клиент забирает авто в гараж). */
class QrInviteTest extends FeatureTestCase
{
    private function owner(array $attrs = []): Owner
    {
        return Owner::query()->create(array_merge([
            'email' => 'o-'.uniqid('', true).'@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр', 'phone' => '89990001122',
        ], $attrs));
    }

    public function test_service_scans_owner_qr_and_gets_car_with_owner_as_client(): void
    {
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW', 'model' => 'X5']);
        $studio = $this->detailing();

        Sanctum::actingAs($studio);
        $this->getJson("/api/cars/{$car->id}")->assertNotFound();

        Sanctum::actingAs($owner);
        $token = $this->postJson("/api/owners/cars/{$car->id}/qr")->assertOk()->json('token');
        $this->postJson('/api/owners/cars/'.Car::query()->create(['vin' => 'WBA12345678909999'])->id.'/qr')->assertNotFound();

        $this->getJson("/api/public/qr/{$token}")->assertOk()
            ->assertJsonPath('kind', 'owner_car')->assertJsonPath('status', 'active')
            ->assertJsonPath('car.make', 'BMW')->assertJsonMissingPath('car.vin');

        Sanctum::actingAs($studio);
        $this->postJson("/api/detailings/qr/{$token}")->assertOk()->assertJsonPath('carId', (string) $car->id);
        $this->getJson("/api/cars/{$car->id}")->assertOk();
        $this->assertDatabaseHas('detailing_clients', ['detailing_id' => $studio->id, 'owner_id' => $owner->id]);
        $this->getJson('/api/detailings/crm/clients')->assertOk()->assertJsonPath('items.0.client.phone', '89990001122');

        // Код живёт 15 минут.
        $this->travel(16)->minutes();
        Sanctum::actingAs($this->detailing());
        $this->postJson("/api/detailings/qr/{$token}")->assertStatus(410);
    }

    public function test_client_scans_service_qr_registers_and_gets_car_in_garage(): void
    {
        $studio = $this->detailing();
        Sanctum::actingAs($studio);
        $carId = $this->postJson('/api/cars', [
            'vin' => 'WBA12345678901234', 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true,
            'clientName' => 'Анна', 'clientPhone' => '+7 911 000-00-00',
        ])->assertOk()->json('id');
        $this->patchJson("/api/detailings/crm/clients/{$carId}/note", ['note' => 'VIP'])->assertOk();

        $token = $this->postJson("/api/detailings/crm/cars/{$carId}/qr")->assertOk()->json('token');
        $this->postJson("/api/detailings/crm/cars/{$carId}/qr")->assertOk()->assertJsonPath('token', $token);
        $this->getJson("/api/public/qr/{$token}")->assertOk()
            ->assertJsonPath('kind', 'service_client')->assertJsonPath('detailingName', $studio->name);

        // Другой сервис и владелец-«чужой» код сервиса не используют как свой.
        Sanctum::actingAs($this->detailing());
        $this->postJson("/api/detailings/crm/cars/{$carId}/qr")->assertNotFound();
        $this->postJson("/api/detailings/qr/{$token}")->assertNotFound();

        // Контакты не совпадают — но клиент сам отсканировал код, значит это он.
        $owner = $this->owner(['phone' => '89995554433', 'name' => 'Анна Петрова']);
        Sanctum::actingAs($owner);
        $this->postJson("/api/owners/qr/{$token}")->assertOk()->assertJsonPath('id', (string) $carId);
        $this->assertDatabaseHas('cars', ['id' => $carId, 'owner_id' => $owner->id]);
        $this->assertSame(1, DetailingClient::query()->where('detailing_id', $studio->id)->count());
        $this->assertDatabaseHas('detailing_clients', ['detailing_id' => $studio->id, 'owner_id' => $owner->id, 'name' => 'Анна']);
        // Повторное сканирование тем же человеком — не ошибка.
        $this->postJson("/api/owners/qr/{$token}")->assertOk();

        // Код одноразовый, второй человек авто не заберёт.
        Sanctum::actingAs($this->owner());
        $this->postJson("/api/owners/qr/{$token}")->assertStatus(410);
        $this->getJson("/api/public/qr/{$token}")->assertJsonPath('status', 'used');

        // У авто есть владелец — новый код сервис не выдаст.
        Sanctum::actingAs($studio);
        $this->postJson("/api/detailings/crm/cars/{$carId}/qr")->assertStatus(422);
        $this->getJson('/api/detailings/crm/clients')->assertOk()
            ->assertJsonPath('items.0.cars.0.hasOwner', true)
            ->assertJsonPath('items.0.client.note', 'VIP');
    }

    public function test_service_qr_respects_one_vin_one_owner(): void
    {
        $studio = $this->detailing();
        $car = Car::query()->create(['detailing_id' => $studio->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);
        $owner = $this->owner();
        Car::query()->create(['owner_id' => $this->owner()->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);

        Sanctum::actingAs($studio);
        $token = $this->postJson("/api/detailings/crm/cars/{$car->id}/qr")->assertOk()->json('token');
        Sanctum::actingAs($owner);
        $this->postJson("/api/owners/qr/{$token}")->assertStatus(422);
        $this->assertDatabaseHas('cars', ['id' => $car->id, 'owner_id' => null]);
    }
}
