<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Домашнего сервиса нет: все сервисы, у которых машина в кабинете или есть визиты, равны. */
class EqualServicesTest extends FeatureTestCase
{
    private const VIN = 'WBA12345678901234';

    private function owner(): Owner
    {
        return Owner::query()->create(['email' => 'o-'.uniqid('', true).'@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр']);
    }

    public function test_services_keep_car_after_owner_adds_it_and_are_equal(): void
    {
        $creator = $this->detailing();
        $partner = $this->detailing();
        Sanctum::actingAs($creator);
        $carId = $this->postJson('/api/cars', ['vin' => self::VIN, 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true])
            ->assertOk()->json('id');
        Sanctum::actingAs($partner);
        $this->postJson('/api/cars/add-existing', ['carId' => (string) $carId, 'vin' => self::VIN])->assertOk();

        $owner = $this->owner();
        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => (int) $carId])->assertOk();
        $this->postJson("/api/owners/cars/{$carId}/events", ['title' => 'Мойка', 'mileageKm' => 10, 'services' => ['Мойка']])->assertOk();
        $this->assertDatabaseHas('car_events', ['car_id' => $carId, 'source' => 'owner', 'detailing_id' => null]);

        foreach ([$creator, $partner] as $service) {
            Sanctum::actingAs($service);
            $this->getJson("/api/cars/{$carId}")->assertOk();
            $this->patchJson("/api/cars/{$carId}", ['color' => 'синий'])->assertOk();
            // Машина уже у сервиса — заявка владельцу не нужна, карточка открывается сразу.
            $this->postJson('/api/cars/for-visit', ['vin' => self::VIN])->assertOk()->assertJsonPath('id', (string) $carId);
        }

        // Сервис, у которого машины нет, добавляет её по VIN сразу — без согласия владельца.
        Sanctum::actingAs($this->detailing());
        $this->getJson("/api/cars/{$carId}")->assertNotFound();
        $this->postJson('/api/cars/for-visit', ['vin' => self::VIN])->assertOk();
        $this->getJson("/api/cars/{$carId}")->assertOk();
    }

    public function test_owner_removing_car_keeps_it_for_all_services(): void
    {
        $creator = $this->detailing();
        $car = Car::query()->create(['detailing_id' => $creator->id, 'vin' => self::VIN, 'make' => 'BMW']);
        $this->assertNull($car->fresh()->detailing_id);
        $owner = $this->owner();
        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $car->id])->assertOk();
        $this->deleteJson("/api/owners/cars/{$car->id}")->assertOk();

        $this->assertDatabaseHas('cars', ['id' => $car->id, 'owner_id' => null]);
        Sanctum::actingAs($creator);
        $this->getJson("/api/cars/{$car->id}")->assertOk();
    }
}
