<?php

namespace Tests\Feature;

use App\Models\Owner;
use Laravel\Sanctum\Sanctum;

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
        $draftId = $this->postJson($url, ['isDraft' => true])->assertOk()->json('id');
        $this->assertDatabaseMissing('app_notifications', ['kind' => 'service_visit_added']);
        $visit = ['title' => 'Полировка', 'services' => ['Полировка'], 'mileageKm' => 100];
        $this->patchJson("/api/events/{$draftId}", $visit + ['isDraft' => false])->assertOk();
        $this->patchJson("/api/events/{$draftId}", ['title' => 'Полировка кузова'])->assertOk();
        $directId = $this->postJson($url, $visit)->assertOk()->json('id');

        Sanctum::actingAs($owner);
        $items = collect($this->getJson('/api/notifications')->assertOk()->json('items'))->where('kind', 'service_visit_added');
        $this->assertEqualsCanonicalizing([(string) $draftId, (string) $directId], $items->pluck('data.eventId')->all());
        foreach ($items as $item) {
            $this->assertNull($item['readAt']);
            $this->assertSame((string) $carId, $item['data']['carId']);
        }
    }
}
