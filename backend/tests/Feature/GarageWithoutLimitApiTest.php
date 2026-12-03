<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Лимита автомобилей в гараже нет: владелец добавляет и привязывает сколько угодно авто. */
class GarageWithoutLimitApiTest extends FeatureTestCase
{
    private function owner(): Owner
    {
        return Owner::query()->create(['email' => 'garage-'.uniqid('', true).'@example.test', 'password' => Hash::make('secret')]);
    }

    private function car(array $attributes): Car
    {
        return Car::query()->create($attributes + [
            'plate' => '', 'plate_region' => '', 'make' => 'Skoda', 'model' => 'Octavia', 'year' => 2019,
            'mileage_km' => 0, 'price_rub' => 0, 'color' => '', 'city' => 'Москва', 'hero' => null, 'segment' => 'mass', 'seller' => null,
        ]);
    }

    public function test_owner_adds_and_attaches_cars_without_a_limit(): void
    {
        $owner = $this->owner();
        Sanctum::actingAs($owner);
        foreach (['5HGBH41JXMN109186', '1M8GDM9AXKP042788', 'WBA5A31050G123456', 'JH4KA8260MC000000'] as $vin) {
            $this->postJson('/api/owners/cars', ['vin' => $vin, 'make' => 'Kia', 'model' => 'Rio', 'legalConsentAccepted' => true])->assertSuccessful();
        }
        $orphan = $this->car(['detailing_id' => $this->detailing()->id, 'owner_id' => null, 'vin' => 'WAUZZZ8K9AA000001']);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $orphan->id])->assertSuccessful();

        $this->assertSame(5, Car::query()->where('owner_id', $owner->id)->count());
        $this->getJson('/api/owners/me')->assertOk()->assertJsonMissingPath('garageCarLimit');
    }

    public function test_admin_limit_endpoint_is_gone(): void
    {
        Config::set('support.admin_bearer_token', 'test-admin-bearer');
        $this->postJson('/api/admin/support/registry/owners/'.$this->owner()->id.'/car-limit', [], ['Authorization' => 'Bearer test-admin-bearer'])
            ->assertNotFound();
    }
}
