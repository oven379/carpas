<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarClaim;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\CarShare;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Дыры из docs/FLOWS.md: № 5, 6, 11, 15. */
class FlowHolesTest extends FeatureTestCase
{
    private function owner(): Owner
    {
        return Owner::query()->create([
            'email' => 'o-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
            'name' => 'Пётр',
        ]);
    }

    private function event(Car $car, array $attributes = []): CarEvent
    {
        return CarEvent::query()->create(array_merge([
            'car_id' => $car->id,
            'is_draft' => false,
            'at' => now(),
            'title' => 'Визит',
            'source' => 'service',
        ], $attributes));
    }

    /** Миграция, закрывшая старые заявки на привязку, не отдаёт машину чужому человеку. */
    public function test_old_claim_cannot_take_car_from_its_owner(): void
    {
        $studio = $this->detailing();
        $first = $this->owner();
        $car = Car::query()->create(['detailing_id' => $studio->id, 'owner_id' => $first->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);

        // Заявка, созданная раньше, чем у машины появился владелец.
        $buyer = $this->owner();
        $claim = CarClaim::query()->create([
            'car_id' => $car->id, 'owner_id' => $buyer->id, 'detailing_id' => $studio->id,
            'status' => 'pending', 'direction' => 'owner_to_detailing', 'evidence' => [],
        ]);
        (require database_path('migrations/2026_12_14_110000_approve_pending_owner_to_detailing_claims.php'))->up();

        $this->assertDatabaseHas('cars', ['id' => $car->id, 'owner_id' => $first->id]);
        $this->assertDatabaseHas('car_claims', ['id' => $claim->id, 'status' => 'rejected']);
        $this->getJson('/api/claims/inbox')->assertNotFound();
    }

    public function test_public_link_hides_drafts(): void
    {
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);
        $done = $this->event($car, ['source' => 'owner', 'owner_id' => $owner->id, 'title' => 'Замена масла']);
        $draft = $this->event($car, ['source' => 'owner', 'owner_id' => $owner->id, 'title' => 'Черновик', 'is_draft' => true]);
        foreach ([$done, $draft] as $e) {
            CarDoc::query()->create(['car_id' => $car->id, 'owner_id' => $owner->id, 'source' => 'owner', 'event_id' => $e->id, 'title' => 'Чек '.$e->title, 'kind' => 'photo', 'url' => 'x.jpg', 'created_at' => now()]);
        }
        CarShare::query()->create(['car_id' => $car->id, 'token' => 'tok', 'created_at' => now()]);

        $this->getJson('/api/share/tok')->assertOk()
            ->assertJsonCount(1, 'ownerEvents')
            ->assertJsonPath('ownerEvents.0.title', 'Замена масла')
            ->assertJsonCount(1, 'ownerDocs')
            ->assertJsonPath('ownerDocs.0.title', 'Чек Замена масла');
    }

    public function test_service_removing_card_keeps_visits_of_other_services(): void
    {
        $home = $this->detailing();
        $other = $this->detailing();
        $car = Car::query()->create(['detailing_id' => $home->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);
        $this->event($car, ['detailing_id' => $home->id, 'title' => 'Мойка']);
        $foreign = $this->event($car, ['detailing_id' => $other->id, 'title' => 'Керамика']);

        Sanctum::actingAs($home);
        $this->deleteJson("/api/cars/{$car->id}")->assertOk();

        $this->assertDatabaseHas('cars', ['id' => $car->id, 'detailing_id' => null]);
        $this->assertDatabaseHas('car_events', ['id' => $foreign->id, 'detailing_id' => $other->id]);
        Sanctum::actingAs($other);
        $this->getJson("/api/cars/{$car->id}")->assertOk();
    }

    public function test_last_service_removing_card_keeps_history_and_deletes_only_empty_card(): void
    {
        $studio = $this->detailing();
        $car = Car::query()->create(['detailing_id' => $studio->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);
        $visit = $this->event($car, ['detailing_id' => $studio->id]);
        $empty = Car::query()->create(['detailing_id' => $studio->id, 'vin' => 'WBA12345678909999', 'make' => 'Kia']);

        Sanctum::actingAs($studio);
        $this->deleteJson("/api/cars/{$car->id}")->assertOk();
        $this->deleteJson("/api/cars/{$empty->id}")->assertOk();

        $this->assertDatabaseHas('car_events', ['id' => $visit->id, 'car_id' => $car->id, 'detailing_id' => null]);
        $this->assertDatabaseMissing('cars', ['id' => $empty->id]);
        $this->getJson('/api/cars')->assertOk()->assertJsonCount(0);
    }

    public function test_car_from_another_garage_cannot_be_added_again_by_vin(): void
    {
        $first = $this->owner();
        $vin = 'WBA12345678901234';
        Car::query()->create(['owner_id' => $first->id, 'vin' => $vin, 'make' => 'BMW']);

        $second = $this->owner();
        Sanctum::actingAs($second);
        $this->postJson('/api/owners/cars', ['vin' => $vin, 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true])
            ->assertStatus(422)->assertJsonValidationErrors('vin');

        $own = $this->postJson('/api/owners/cars', ['vin' => 'WBA12345678909999', 'make' => 'Kia', 'model' => 'K5', 'legalConsentAccepted' => true])
            ->assertOk()->json('id');
        $this->patchJson("/api/owners/cars/{$own}", ['vin' => $vin])->assertStatus(422)->assertJsonValidationErrors('vin');
        // Остальное в своей машине править можно.
        $this->patchJson("/api/owners/cars/{$own}", ['model' => 'K8'])->assertOk();
        $this->assertSame(1, Car::query()->where('vin', $vin)->count());
    }

}
