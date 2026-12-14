<?php

namespace Tests\Feature;

use App\Models\DevicePushToken;
use App\Models\Owner;
use App\Services\FcmV1Client;
use Laravel\Sanctum\Sanctum;
use Mockery;

class ServiceVisitNotificationTest extends FeatureTestCase
{
    public function test_owner_receives_one_notification_per_published_service_visit(): void
    {
        $service = $this->detailing();
        Sanctum::actingAs($service);
        $carId = $this->postJson('/api/cars', [
            'vin' => 'WBA12345678901234', 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true,
        ])->assertOk()->json('id');
        $owner = Owner::query()->create(['email' => 'owner@example.test', 'name' => 'Анна', 'password' => bcrypt('secret')]);
        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $carId])->assertOk();

        Sanctum::actingAs($service);
        $url = "/api/cars/{$carId}/events";
        $visit = ['title' => 'Полировка', 'services' => ['Полировка'], 'mileageKm' => 100];
        // Визит без заголовка и услуг не сохраняется — и уведомления нет.
        $this->postJson($url, ['isDraft' => true])->assertStatus(422);
        $this->assertDatabaseMissing('app_notifications', ['kind' => 'service_visit_added']);
        $firstId = $this->postJson($url, $visit)->assertOk()->json('id');
        // Правка сохранённого визита повторного уведомления не шлёт.
        $this->patchJson("/api/events/{$firstId}", ['title' => 'Полировка кузова'])->assertOk();
        $directId = $this->postJson($url, $visit + ['mileageKm' => 120])->assertOk()->json('id');

        Sanctum::actingAs($owner);
        $items = collect($this->getJson('/api/notifications')->assertOk()->json('items'))->where('kind', 'service_visit_added');
        $this->assertEqualsCanonicalizing([(string) $firstId, (string) $directId], $items->pluck('data.eventId')->all());
        foreach ($items as $item) {
            $this->assertNull($item['readAt']);
            $this->assertSame((string) $carId, $item['data']['carId']);
        }
    }

    public function test_new_service_visit_sends_push_that_opens_the_visit(): void
    {
        $service = $this->detailing();
        Sanctum::actingAs($service);
        $carId = $this->postJson('/api/cars', [
            'vin' => 'WBA12345678901235', 'make' => 'BMW', 'model' => 'X3', 'legalConsentAccepted' => true,
        ])->assertOk()->json('id');
        $owner = Owner::query()->create(['email' => 'push-owner@example.test', 'name' => 'Анна', 'password' => bcrypt('secret')]);
        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $carId])->assertOk();
        DevicePushToken::query()->create(['owner_id' => $owner->id, 'token' => 'ExpoPushToken[visit]', 'platform' => 'expo']);

        $sent = [];
        $this->mock(FcmV1Client::class, function ($mock) use (&$sent) {
            $mock->shouldReceive('canSendAny')->andReturn(true);
            $mock->shouldReceive('sendToTokens')->once()
                ->with(['ExpoPushToken[visit]'], 'Добавлен новый визит', Mockery::type('string'), Mockery::type('array'), 1)
                ->andReturnUsing(function ($tokens, $title, $body, $data) use (&$sent) {
                    $sent = $data;

                    return ['sent' => 1, 'failed' => 0, 'errors' => []];
                });
        });

        Sanctum::actingAs($service);
        $eventId = $this->postJson("/api/cars/{$carId}/events", ['title' => 'Мойка', 'services' => ['Мойка'], 'mileageKm' => 50])
            ->assertOk()->json('id');

        $this->assertSame('service_visit_added', $sent['kind'] ?? null);
        $this->assertSame('owner', $sent['audience'] ?? null);
        $this->assertSame((string) $carId, $sent['carId'] ?? null);
        $this->assertSame((string) $eventId, $sent['eventId'] ?? null);
        $this->assertDatabaseHas('app_notifications', ['id' => (int) $sent['notificationId'], 'owner_id' => $owner->id, 'push_sent' => true]);
    }
}
