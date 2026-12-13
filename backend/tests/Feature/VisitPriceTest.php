<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Стоимость визита: одно поле у владельца и сервиса, по публичной ссылке не видна. */
class VisitPriceTest extends FeatureTestCase
{
    public function test_service_and_owner_save_visit_price_and_share_hides_it(): void
    {
        $studio = $this->detailing();
        $owner = Owner::query()->create(['email' => 'p@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр']);
        $car = Car::query()->create(['detailing_id' => $studio->id, 'owner_id' => $owner->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);

        Sanctum::actingAs($studio);
        $id = $this->postJson("/api/cars/{$car->id}/events", ['title' => 'Мойка', 'mileageKm' => 1000, 'services' => ['Мойка'], 'priceRub' => 3500])
            ->assertOk()->assertJsonPath('priceRub', 3500)->json('id');
        $this->patchJson("/api/events/{$id}", ['priceRub' => 4000])->assertOk()->assertJsonPath('priceRub', 4000);
        $this->patchJson("/api/events/{$id}", ['priceRub' => -1])->assertStatus(422);

        Sanctum::actingAs($owner);
        $own = $this->postJson("/api/owners/cars/{$car->id}/events", ['title' => 'Масло', 'mileageKm' => 2000, 'services' => ['Масло'], 'priceRub' => 7000])
            ->assertOk()->assertJsonPath('priceRub', 7000)->json('id');
        $this->patchJson("/api/owners/cars/{$car->id}/events/{$own}", ['priceRub' => null])->assertOk()->assertJsonPath('priceRub', null);
        $this->patchJson("/api/owners/cars/{$car->id}/events/{$own}", ['priceRub' => 6500])->assertOk();

        $token = $this->postJson("/api/owners/cars/{$car->id}/shares")->assertOk()->json('token');
        $this->getJson("/api/share/{$token}")->assertOk()
            ->assertJsonPath('ownerEvents.0.title', 'Масло')
            ->assertJsonMissingPath('ownerEvents.0.priceRub');
    }
}
