<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Http\Support\CarMileageSync;
use App\Models\CarEvent;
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

    /** Старая история напрямую в базе: сервис через API ставит дату не раньше месяца назад. */
    private function past(Car $car, string $at, int $km): void
    {
        CarEvent::query()->create([
            'detailing_id' => $car->detailingsWithCabinetLink()->value('detailings.id'), 'car_id' => $car->id,
            'source' => 'service', 'is_draft' => false, 'at' => $at, 'type' => 'visit', 'title' => 'Мойка',
            'mileage_km' => $km, 'services' => ['Мойка'],
        ]);
        CarMileageSync::recalculate($car->fresh());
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
        $this->past($car, now()->subDays(300)->toISOString(), 40000);
        $this->visit($car, now()->subDays(5)->toISOString(), 60000)->assertOk();

        $this->visit($car, now()->subDays(25)->toISOString(), 50000)->assertOk();
        // Пробег, который падает со временем, не проходит.
        $this->visit($car, now()->subDays(20)->toISOString(), 45000)->assertStatus(422)->assertJsonValidationErrors('mileageKm');
        $this->visit($car, now()->subDays(20)->toISOString(), 70000)->assertStatus(422);
        $this->visit($car, now()->toISOString(), 59000)->assertStatus(422);

        $this->assertSame(60000, $car->fresh()->mileage_km);
    }

    public function test_typo_in_visit_can_be_fixed_and_mileage_goes_back(): void
    {
        $car = $this->serviceCar();
        $this->past($car, '2026-01-10T10:00:00Z', 40000);
        // Сервис правит подтверждённый визит только в день, когда его внёс.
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
        $this->past($car, '2026-01-10T10:00:00Z', 40000);
        $owner = Owner::query()->create(['email' => 'o@example.test', 'password' => Hash::make('secret'), 'name' => 'Пётр']);
        $car->update(['owner_id' => $owner->id, 'manual_mileage_km' => 900000, 'mileage_km' => 900000]);

        $this->patchJson("/api/cars/{$car->id}", ['mileageKm' => 50000])->assertStatus(422);

        Sanctum::actingAs($owner);
        $this->patchJson("/api/owners/cars/{$car->id}", ['mileageKm' => 39000])->assertStatus(422);
        $this->patchJson("/api/owners/cars/{$car->id}", ['mileageKm' => 45000])->assertOk();
        $this->assertSame(45000, $car->fresh()->mileage_km);
    }

    public function test_service_visit_date_is_limited_to_last_month_and_backdated_visit_is_editable_today(): void
    {
        $car = $this->serviceCar();
        $this->visit($car, now()->subMonths(2)->toISOString(), 1000)->assertStatus(422);
        $this->visit($car, now()->addDays(2)->toISOString(), 1000)->assertStatus(422);
        $id = $this->visit($car, now()->subDays(20)->toISOString(), 1000)->assertOk()->json('id');

        $this->patchJson("/api/events/{$id}", ['title' => 'Полировка'])->assertOk();
        $this->patchJson("/api/events/{$id}", ['at' => now()->subMonths(3)->toISOString()])->assertStatus(422);
    }
}
