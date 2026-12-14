<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Стоимость визита: одно текстовое поле у владельца и сервиса, по публичной ссылке не видна. */
class VisitPriceTest extends FeatureTestCase
{
    public function test_service_and_owner_save_visit_price_and_share_hides_it(): void
    {
        $studio = $this->detailing();
        $owner = Owner::query()->create(['email' => 'p@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр']);
        $car = Car::query()->create(['detailing_id' => $studio->id, 'owner_id' => $owner->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);

        Sanctum::actingAs($studio);
        $id = $this->postJson("/api/cars/{$car->id}/events", ['title' => 'Мойка', 'mileageKm' => 1000, 'services' => ['Мойка'], 'price' => '3 500 ₽'])
            ->assertOk()->assertJsonPath('price', '3 500 ₽')->json('id');
        $this->patchJson("/api/events/{$id}", ['price' => '4000 + запчасти'])->assertOk()->assertJsonPath('price', '4000 + запчасти');
        $this->patchJson("/api/events/{$id}", ['price' => str_repeat('1', 101)])->assertStatus(422);

        Sanctum::actingAs($owner);
        $own = $this->postJson("/api/owners/cars/{$car->id}/events", ['title' => 'Масло', 'mileageKm' => 2000, 'services' => ['Масло'], 'price' => '$120'])
            ->assertOk()->assertJsonPath('price', '$120')->json('id');
        $this->patchJson("/api/owners/cars/{$car->id}/events/{$own}", ['price' => null])->assertOk()->assertJsonPath('price', '');
        $this->patchJson("/api/owners/cars/{$car->id}/events/{$own}", ['price' => '6500'])->assertOk();

        $token = $this->postJson("/api/owners/cars/{$car->id}/shares")->assertOk()->json('token');
        $this->getJson("/api/share/{$token}")->assertOk()
            ->assertJsonPath('ownerEvents.0.title', 'Масло')
            ->assertJsonMissingPath('ownerEvents.0.price');
    }
}
