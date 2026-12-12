<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Пробег визита проверяется по датам, ошибку можно исправить (docs/FLOWS.md, № 9–10). */
class VisitMileageTest extends FeatureTestCase
{
    private function serviceCar(): Car
    {
        $studio = $this->detailing();
        Sanctum::actingAs($studio);

        return Car::query()->create(['detailing_id' => $studio->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW', 'mileage_km' => 0]);
    }

    private function visit(Car $car, string $at, int $km)
    {
        return $this->postJson("/api/cars/{$car->id}/events", [
            'title' => 'Мойка', 'at' => $at, 'mileageKm' => $km, 'services' => ['Мойка'],
        ]);
    }

    public function test_old_visit_with_lower_mileage_is_accepted_but_must_fit_between_neighbours(): void
    {
        $car = $this->serviceCar();
        $this->visit($car, '2026-01-10T10:00:00Z', 40000)->assertOk();
        $this->visit($car, '2026-11-10T10:00:00Z', 60000)->assertOk();

        $this->visit($car, '2025-06-01T10:00:00Z', 30000)->assertOk();
        $this->visit($car, '2026-05-01T10:00:00Z', 50000)->assertOk();
        // Пробег, который падает со временем, не проходит.
        $this->visit($car, '2026-06-01T10:00:00Z', 45000)->assertStatus(422)->assertJsonValidationErrors('mileageKm');
        $this->visit($car, '2026-06-01T10:00:00Z', 70000)->assertStatus(422);
        $this->visit($car, now()->toISOString(), 59000)->assertStatus(422);

        $this->assertSame(60000, $car->fresh()->mileage_km);
    }

    public function test_typo_in_visit_can_be_fixed_and_mileage_goes_back(): void
    {
        $car = $this->serviceCar();
        $this->visit($car, '2026-01-10T10:00:00Z', 40000)->assertOk();
        // Сервис правит подтверждённый визит только в день визита — исправляем сразу.
        $typo = $this->visit($car, now()->subHour()->toISOString(), 600000)->assertOk()->json('id');
        $this->assertSame(600000, $car->fresh()->mileage_km);

        $this->patchJson("/api/events/{$typo}", ['mileageKm' => 60000])->assertOk();
        $this->assertSame(60000, $car->fresh()->mileage_km);

        $this->deleteJson("/api/events/{$typo}")->assertOk();
        $this->assertSame(40000, $car->fresh()->mileage_km);
    }

    public function test_owner_can_lower_card_mileage_down_to_visits_but_service_cannot(): void
    {
        $car = $this->serviceCar();
        $this->visit($car, '2026-01-10T10:00:00Z', 40000)->assertOk();
        $owner = Owner::query()->create(['email' => 'o@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр']);
        $car->update(['owner_id' => $owner->id, 'manual_mileage_km' => 900000, 'mileage_km' => 900000]);

        $this->patchJson("/api/cars/{$car->id}", ['mileageKm' => 50000])->assertStatus(422);

        Sanctum::actingAs($owner);
        $this->patchJson("/api/owners/cars/{$car->id}", ['mileageKm' => 39000])->assertStatus(422);
        $this->patchJson("/api/owners/cars/{$car->id}", ['mileageKm' => 45000])->assertOk();
        $this->assertSame(45000, $car->fresh()->mileage_km);
    }
}
