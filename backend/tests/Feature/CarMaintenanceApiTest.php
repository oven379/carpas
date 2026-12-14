<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\DevicePushToken;
use App\Models\Owner;
use App\Services\FcmV1Client;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Mockery;

class CarMaintenanceApiTest extends FeatureTestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function owner(): Owner
    {
        return Owner::query()->create(['email' => uniqid().'@example.test', 'password' => Hash::make('secret')]);
    }

    private function fillMaintenance(string $url): void
    {
        $data = $this->getJson($url)->assertOk()->json();
        foreach ($data['items'] as $item) {
            $this->patchJson($url.'/'.$item['key'], [
                'cycleId' => $item['cycleId'], 'completedAt' => now()->toISOString(),
            ] + ($item['key'] === 'oil' ? ['completedMileageKm' => $data['currentMileageKm']] : []))->assertOk();
        }
    }

    public function test_missing_service_data_stays_empty_until_owner_confirms_date(): void
    {
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->getJson($url)->assertOk()->assertJsonPath('items.0.completedAt', null)
            ->assertJsonPath('items.0.remainingPercent', null)->assertJsonPath('items.0.reminderDue', false);
        $this->patchJson($url.'/oil', ['intervalKm' => 5000])->assertOk()->assertJsonPath('items.0.remainingPercent', null);
        $this->patchJson($url.'/oil', ['completedAt' => now()->toISOString(), 'completedMileageKm' => 10000])
            ->assertOk()->assertJsonPath('items.0.remainingPercent', 100)->assertJsonPath('items.1.remainingPercent', null);
        $this->assertDatabaseCount('car_events', 1);
    }

    public function test_defaults_start_full_and_persist_across_reads_and_repeated_completion(): void
    {
        Carbon::setTestNow('2026-01-31 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->getJson($url)->assertUnauthorized();
        Sanctum::actingAs($owner);
        $this->fillMaintenance($url);
        $initial = $this->getJson($url)->assertOk()
            ->assertJsonPath('canEdit', true)
            ->assertJsonPath('items.0.intervalKm', 7500)
            ->assertJsonPath('items.0.intervalMonths', null)
            ->assertJsonPath('items.0.dueAt', null)
            ->assertJsonPath('items.0.remainingPercent', 100)
            ->assertJsonPath('items.1.dueAt', '2026-04-30T12:00:00.000000Z')
            ->assertJsonPath('items.2.intervalDays', 14)->json();
        Carbon::setTestNow('2026-02-07 12:00:00');
        $this->getJson($url)->assertJsonPath('items.2.remainingPercent', 50);
        $cycle = $initial['items'][2]['cycleId'];
        $reset = $this->postJson($url.'/wash/complete', ['cycleId' => $cycle])->assertOk()->assertJsonPath('items.2.remainingPercent', 100)->json();
        Carbon::setTestNow('2026-02-08 12:00:00');
        $this->postJson($url.'/wash/complete', ['cycleId' => $cycle])->assertOk()
            ->assertJsonPath('items.2.cycleId', $reset['items'][2]['cycleId'])
            ->assertJsonPath('items.2.completedAt', $reset['items'][2]['completedAt']);
        $this->assertDatabaseCount('car_maintenance', 3);
    }

    public function test_reminder_threshold_persists_without_resetting_cycle_or_duplicating_reminders(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->fillMaintenance($url);
        $initial = $this->getJson($url)->assertOk()->assertJsonPath('items.2.reminderPercent', 20)->json()['items'][2];
        Carbon::setTestNow('2026-03-08 12:00:00');
        $this->getJson($url)->assertJsonPath('items.2.reminderDue', false);
        $this->patchJson($url.'/wash', ['cycleId' => $initial['cycleId'], 'reminderPercent' => 60])
            ->assertOk()->assertJsonPath('items.2.reminderPercent', 60)
            ->assertJsonPath('items.2.remainingPercent', 50)->assertJsonPath('items.2.reminderDue', true)
            ->assertJsonPath('items.2.completedAt', $initial['completedAt'])
            ->assertJsonPath('items.2.cycleId', $initial['cycleId']);
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->patchJson($url.'/wash', ['reminderPercent' => 70])->assertOk();
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 1);
        $this->getJson($url)->assertJsonPath('items.2.reminderPercent', 70)->assertJsonPath('items.0.reminderPercent', 20);
        foreach ([0, 101, 2.5, null] as $invalid) {
            $this->patchJson($url.'/wash', ['reminderPercent' => $invalid])->assertUnprocessable();
        }
        $this->postJson($url.'/wash/complete', ['cycleId' => $initial['cycleId']])
            ->assertOk()->assertJsonPath('items.2.reminderPercent', 70)->assertJsonPath('items.2.remainingPercent', 100);
    }

    public function test_oil_interval_recalculates_scale_without_resetting_service_baseline(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $initial = $this->patchJson($url.'/oil', ['completedAt' => now()->toISOString(), 'completedMileageKm' => 10000])->assertOk()->json()['items'][0];
        $updated = $this->patchJson($url.'/oil', [
            'cycleId' => $initial['cycleId'], 'intervalKm' => 5000, 'completedMileageKm' => 9000,
        ])->assertOk()->assertJsonPath('items.0.intervalKm', 5000)
            ->assertJsonPath('items.0.remainingPercent', 80)->assertJsonPath('items.0.remainingKm', 4000)
            ->assertJsonPath('items.0.intervalMonths', null)->assertJsonPath('items.0.completedAt', $initial['completedAt'])->json()['items'][0];
        $this->getJson($url)->assertOk()->assertJsonPath('items.0.intervalKm', 5000);
        $this->postJson($url.'/oil/complete', ['cycleId' => $updated['cycleId'], 'intervalKm' => 10000])
            ->assertOk()->assertJsonPath('items.0.intervalKm', 10000)->assertJsonPath('items.0.remainingPercent', 100);
        $this->patchJson($url.'/inspection', ['intervalKm' => 5000])->assertUnprocessable();
        $this->patchJson($url.'/oil', ['intervalKm' => 100001])->assertUnprocessable();
    }

    public function test_maintenance_updates_history_and_preserves_previous_service_visits(): void
    {
        Carbon::setTestNow('2026-03-10 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->fillMaintenance($url);
        $initial = $this->getJson($url)->assertOk()->json();
        $this->patchJson($url.'/oil', ['intervalKm' => 10000])->assertOk();
        $this->assertDatabaseCount('car_events', 3);
        foreach ($initial['items'] as $item) {
            $updated = $this->patchJson($url.'/'.$item['key'], [
                'completedAt' => '2026-03-08T12:00:00Z', 'completedMileageKm' => 9000,
            ])->assertOk()->json()['items'];
            $current = collect($updated)->firstWhere('key', $item['key']);
            $eventId = $current['eventId'];
            $this->assertTrue($current['editable']);
            $this->assertDatabaseHas('car_events', ['id' => $eventId, 'car_id' => $car->id, 'owner_id' => $owner->id, 'source' => 'owner', 'mileage_km' => 9000]);
            $count = CarEvent::query()->count();
            $this->patchJson($url.'/'.$item['key'], [
                'cycleId' => $current['cycleId'], 'completedAt' => $current['completedAt'], 'completedMileageKm' => 9000,
            ])->assertOk();
            $this->assertDatabaseCount('car_events', $count);
            $this->patchJson($url.'/'.$item['key'], [
                'completedAt' => '2026-03-07T12:00:00Z', 'completedMileageKm' => 8500,
            ])->assertOk();
            $this->assertDatabaseCount('car_events', $count);
            $this->assertDatabaseHas('car_events', ['id' => $eventId, 'mileage_km' => 8500]);
            $this->patchJson($url.'/'.$item['key'], [
                'completedAt' => '2026-03-10T12:00:00Z', 'completedMileageKm' => 10000,
            ])->assertOk();
            $this->assertDatabaseCount('car_events', $count + 1);
        }
        $history = $this->getJson('/api/owners/cars/'.$car->id.'/events')->assertOk()->json();
        $this->assertCount(6, $history);
        $this->assertEqualsCanonicalizing(['Замена масла / ТО', 'Тех. осмотр', 'Мойка / Детейлинг'], collect($history)->pluck('title')->unique()->all());
    }

    public function test_oil_uses_highest_finalized_owner_or_service_mileage_and_time(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->fillMaintenance($url);
        $this->getJson($url)->assertOk();
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'mileage_km' => 16000, 'is_draft' => false, 'at' => '2026-02-20 12:00:00']);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'mileage_km' => 16750, 'is_draft' => false, 'at' => '2026-02-25 12:00:00']);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'mileage_km' => 100000, 'is_draft' => true]);
        $this->getJson($url)->assertJsonPath('currentMileageKm', 16750)->assertJsonPath('items.0.remainingPercent', 10)
            ->assertJsonPath('items.0.status', 'red');
        $this->patchJson($url.'/oil', ['completedAt' => '2025-03-01T12:00:00Z', 'completedMileageKm' => 16750])
            ->assertUnprocessable()->assertJsonValidationErrors('completedMileageKm');
        $this->patchJson($url.'/oil', ['completedAt' => now()->toISOString(), 'completedMileageKm' => 16750])
            ->assertOk()->assertJsonPath('items.0.remainingPercent', 100);
    }

    public function test_partner_visits_count_as_service_and_cannot_be_overwritten_with_older_data(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 20000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'service_partner_name' => 'Сервис Плюс', 'is_draft' => true,
            'at' => '2026-02-28 12:00:00', 'mileage_km' => 19900, 'maintenance_services' => ['Замена масла ДВС']]);
        $this->getJson($url)->assertJsonPath('items.0.status', 'empty');
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'service_partner_name' => 'Сервис Плюс', 'is_draft' => false,
            'at' => '2026-02-20 12:00:00', 'mileage_km' => 18500, 'maintenance_services' => ['Замена масла ДВС', 'Замена масляного фильтра']]);
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'service', 'is_draft' => false,
            'at' => '2026-02-25 12:00:00', 'mileage_km' => 19000, 'services' => ['Химчистка салона']]);
        $data = $this->getJson($url)->assertOk()
            ->assertJsonPath('items.0.completedMileageKm', 18500)->assertJsonPath('items.0.remainingKm', 6000)
            ->assertJsonPath('items.0.remainingPercent', 80)->assertJsonPath('items.0.status', 'green')
            ->assertJsonPath('items.0.editable', false)->assertJsonPath('items.0.serviceName', 'Сервис Плюс')
            ->assertJsonPath('items.1.status', 'empty')
            ->assertJsonPath('items.2.completedAt', '2026-02-25T12:00:00.000000Z')->json();
        $this->assertDatabaseCount('car_maintenance', 0);
        $this->patchJson($url.'/oil', ['completedMileageKm' => 18000])->assertUnprocessable()->assertJsonValidationErrors('completedMileageKm');
        $this->patchJson($url.'/oil', ['completedAt' => '2026-02-10T12:00:00Z', 'completedMileageKm' => 18000])
            ->assertUnprocessable()->assertJsonValidationErrors('completedAt');
        $this->patchJson($url.'/oil', ['cycleId' => $data['items'][0]['cycleId'], 'completedAt' => '2026-02-27T12:00:00Z', 'completedMileageKm' => 19500])
            ->assertOk()->assertJsonPath('items.0.remainingKm', 7000)->assertJsonPath('items.0.editable', true);
        $this->assertDatabaseCount('car_events', 4);
    }

    public function test_deleting_a_service_visit_rolls_the_tile_back_to_the_previous_one(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->patchJson($url.'/wash', ['completedAt' => '2026-02-20T12:00:00Z'])->assertOk();
        $latest = $this->patchJson($url.'/wash', ['completedAt' => '2026-02-27T12:00:00Z'])->assertOk()->json('items.2');
        $this->deleteJson('/api/owners/cars/'.$car->id.'/events/'.$latest['eventId'])->assertSuccessful();
        $previous = $this->getJson($url)->assertJsonPath('items.2.completedAt', '2026-02-20T12:00:00.000000Z')->json('items.2');
        $this->deleteJson('/api/owners/cars/'.$car->id.'/events/'.$previous['eventId'])->assertSuccessful();
        $this->getJson($url)->assertJsonPath('items.2.status', 'empty');
    }

    public function test_mileage_follows_history_and_a_service_today_may_exceed_the_odometer(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id, 'mileage_km' => 10000]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        CarEvent::query()->create(['car_id' => $car->id, 'source' => 'owner', 'is_draft' => false, 'at' => '2026-01-01 12:00:00', 'mileage_km' => 8000]);
        $this->patchJson($url.'/oil', ['completedAt' => '2025-12-01T12:00:00Z', 'completedMileageKm' => 8500])
            ->assertUnprocessable()->assertJsonValidationErrors('completedMileageKm');
        $this->patchJson($url.'/oil', ['completedAt' => '2026-02-01T12:00:00Z', 'completedMileageKm' => 7000])
            ->assertUnprocessable()->assertJsonValidationErrors('completedMileageKm');
        $this->patchJson($url.'/oil', ['completedAt' => '2026-02-01T12:00:00Z', 'completedMileageKm' => 10001])
            ->assertUnprocessable()->assertJsonValidationErrors('completedMileageKm');
        $this->patchJson($url.'/oil', ['completedAt' => now()->toISOString(), 'completedMileageKm' => 10400])
            ->assertOk()->assertJsonPath('currentMileageKm', 10400)->assertJsonPath('items.0.remainingPercent', 100);
        $this->assertSame(10400, $car->fresh()->mileage_km);
    }

    public function test_owner_scoping_validation_and_read_only_partner_access(): void
    {
        $owner = $this->owner();
        $partner = $this->detailing();
        $car = Car::query()->create(['owner_id' => $owner->id, 'detailing_id' => $partner->id, 'mileage_km' => 1000]);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        Sanctum::actingAs($this->owner());
        $this->getJson($url)->assertNotFound();
        $this->patchJson($url.'/oil', ['intervalKm' => 9000])->assertNotFound();
        Sanctum::actingAs($partner);
        $this->getJson('/api/cars/'.$car->id.'/maintenance')->assertOk()->assertJsonPath('canEdit', false);
        $this->postJson($url.'/oil/complete', [])->assertForbidden();
        Sanctum::actingAs($this->detailing());
        $this->getJson('/api/cars/'.$car->id.'/maintenance')->assertNotFound();
        Sanctum::actingAs($owner);
        $this->patchJson($url.'/inspection', ['intervalMonths' => 6])->assertUnprocessable();
        $this->patchJson($url.'/wash', ['completedAt' => now()->addDay()->toISOString()])->assertUnprocessable();
        $this->patchJson($url.'/oil', ['completedMileageKm' => 1001])->assertUnprocessable();
        $this->patchJson($url.'/oil', ['intervalKm' => 0])->assertUnprocessable();
        $this->postJson($url.'/oil/complete', [])->assertUnprocessable();
        $this->patchJson($url.'/unknown', [])->assertNotFound();
    }

    public function test_calendar_dates_are_normalized_and_stale_edits_cannot_replace_a_new_cycle(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->fillMaintenance($url);
        $initial = $this->getJson($url)->assertOk()->json();
        $updated = $this->patchJson($url.'/inspection', [
            'cycleId' => $initial['items'][1]['cycleId'],
            'completedAt' => '2026-01-31T15:00:00+03:00',
        ])->assertOk()
            ->assertJsonPath('items.1.completedAt', '2026-01-31T12:00:00.000000Z')
            ->assertJsonPath('items.1.dueAt', '2026-04-30T12:00:00.000000Z')->json();
        $this->patchJson($url.'/inspection', [
            'cycleId' => $updated['items'][1]['cycleId'],
            'completedAt' => $updated['items'][1]['completedAt'],
        ])->assertOk()->assertJsonPath('items.1.cycleId', $updated['items'][1]['cycleId']);
        $this->patchJson($url.'/inspection', [
            'cycleId' => $initial['items'][1]['cycleId'],
            'completedAt' => '2026-01-01T12:00:00Z',
        ])->assertStatus(409)->assertJsonPath('code', 'maintenance_cycle_changed');
    }

    public function test_scheduler_reminds_once_per_owner_and_cycle_then_allows_a_new_cycle(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $other = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->fillMaintenance($url);
        $data = $this->getJson($url)->assertOk()->json();
        DevicePushToken::query()->create(['owner_id' => $owner->id, 'token' => 'ExpoPushToken[owner]', 'platform' => 'expo']);
        DevicePushToken::query()->create(['owner_id' => $other->id, 'token' => 'ExpoPushToken[other]', 'platform' => 'expo']);
        $this->mock(FcmV1Client::class, function ($mock) {
            $mock->shouldReceive('canSendAny')->andReturn(true);
            $mock->shouldReceive('sendToTokens')->twice()
                ->with(
                    ['ExpoPushToken[owner]'],
                    Mockery::type('string'),
                    Mockery::type('string'),
                    Mockery::on(fn ($data) => ($data['kind'] ?? '') === 'service_reminder' && ! empty($data['carId'])),
                    Mockery::type('int'),
                )
                ->andReturn(['sent' => 1, 'failed' => 0]);
        });
        Carbon::setTestNow('2026-03-12 17:00:00');
        $this->getJson($url)->assertJsonPath('items.2.status', 'yellow')->assertJsonPath('items.2.reminderDue', true);
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 1);
        $this->assertDatabaseHas('app_notifications', ['owner_id' => $owner->id, 'kind' => 'service_reminder', 'push_sent' => true]);
        AppNotification::query()->delete();
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 0);
        $this->postJson($url.'/wash/complete', ['cycleId' => $data['items'][2]['cycleId']])->assertOk();
        Carbon::setTestNow('2026-03-24 00:00:00');
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 1);
        $this->assertDatabaseCount('car_maintenance_reminders', 2);
    }

    public function test_push_is_attempted_once_and_never_sent_late(): void
    {
        Carbon::setTestNow('2026-03-01 12:00:00');
        $owner = $this->owner();
        $car = Car::query()->create(['owner_id' => $owner->id]);
        Sanctum::actingAs($owner);
        $url = '/api/owners/cars/'.$car->id.'/maintenance';
        $this->patchJson($url.'/wash', ['completedAt' => now()->toISOString()])->assertOk();
        $this->mock(FcmV1Client::class, function ($mock) {
            $mock->shouldReceive('canSendAny')->andReturn(true);
            $mock->shouldNotReceive('sendToTokens');
        });
        Carbon::setTestNow('2026-03-13 12:00:00');
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseMissing('car_maintenance_reminders', ['push_attempted_at' => null]);
        DevicePushToken::query()->create(['owner_id' => $owner->id, 'token' => 'ExpoPushToken[late]', 'platform' => 'expo']);
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();

        $this->patchJson($url.'/inspection', ['completedAt' => '2025-12-20T12:00:00Z'])->assertOk();
        \Illuminate\Support\Facades\DB::table('car_maintenance_reminders')->delete();
        $this->app->forgetInstance(FcmV1Client::class);
        $this->mock(FcmV1Client::class, fn ($mock) => $mock->shouldReceive('canSendAny')->andReturn(false));
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseHas('car_maintenance_reminders', ['push_attempted_at' => null]);
        Carbon::setTestNow('2026-03-15 12:00:00');
        $this->mock(FcmV1Client::class, function ($mock) {
            $mock->shouldReceive('canSendAny')->andReturn(true);
            $mock->shouldNotReceive('sendToTokens');
        });
        $this->artisan('notifications:send-car-maintenance')->assertSuccessful();
        $this->assertDatabaseMissing('car_maintenance_reminders', ['push_attempted_at' => null]);
    }
}
