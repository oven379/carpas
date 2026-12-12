<?php

namespace Tests\Feature;

use App\Http\Support\ApiResources;
use App\Http\Support\CarMileageSync;
use App\Models\Car;
use App\Models\CarEvent;

class CarMileageConsistencyTest extends FeatureTestCase
{
    public function test_card_resource_uses_finalized_history_without_counting_drafts(): void
    {
        $car = Car::query()->create(['mileage_km' => 10000]);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'mileage_km' => 12000, 'is_draft' => false]);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'mileage_km' => 15000, 'is_draft' => false]);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'mileage_km' => 90000, 'is_draft' => true]);
        $this->assertSame(15000, ApiResources::car($car)['mileageKm']);
        $car->loadMax(['events as finalized_mileage_max' => fn ($q) => $q->where('is_draft', false)], 'mileage_km');
        $this->assertSame(15000, CarMileageSync::effectiveMileage($car));
    }

    public function test_mileage_is_recalculated_from_manual_value_and_visits(): void
    {
        $car = Car::query()->create(['mileage_km' => 15000]);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'mileage_km' => 10000, 'is_draft' => false]);
        CarMileageSync::recalculate($car);
        $this->assertSame(15000, $car->fresh()->mileage_km);

        // Ошибочный визит поднял пробег, после удаления пробег вернулся.
        $typo = CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'mileage_km' => 1500000, 'is_draft' => false]);
        CarMileageSync::recalculate($car);
        $this->assertSame(1500000, $car->fresh()->mileage_km);
        $typo->delete();
        CarMileageSync::recalculate($car);
        $this->assertSame(15000, $car->fresh()->mileage_km);
    }
}
