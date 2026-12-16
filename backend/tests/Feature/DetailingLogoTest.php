<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

class DetailingLogoTest extends FeatureTestCase
{
    public function test_old_visits_follow_logo_replacement_and_removal(): void
    {
        $this->freezeTime();
        $disk = Storage::fake('public', ['url' => '/storage']);
        $studio = $this->detailing();
        $owner = Owner::query()->create(['email' => 'logo@example.test', 'password' => Hash::make('secret'), 'name' => 'Иван']);
        $car = Car::query()->create(['owner_id' => $owner->id, 'detailing_id' => $studio->id, 'vin' => 'WBA12345678901234', 'make' => 'BMW']);
        $events = "/api/cars/{$car->id}/events";
        Sanctum::actingAs($studio);
        $this->postJson($events, ['title' => 'Мойка', 'mileageKm' => 1000, 'services' => ['Мойка']])->assertOk();

        $first = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
        $second = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
        $oldUrl = $this->patchJson('/api/detailings/me', ['logo' => $first])->assertOk()->json('detailing.logo');
        $this->getJson($events)->assertOk()->assertJsonPath('0.detailingLogo', $oldUrl);
        $oldKey = $studio->fresh()->logo;

        $url = $this->patchJson('/api/detailings/me', ['logo' => $second])->assertOk()->json('detailing.logo');
        $this->assertNotSame($oldUrl, $url);
        $this->assertStringContainsString('?v=', $url);
        $disk->assertMissing($oldKey);
        $this->getJson($events)->assertOk()->assertJsonPath('0.detailingLogo', $url);

        Sanctum::actingAs($owner);
        $this->getJson("/api/owners/cars/{$car->id}/events")->assertOk()->assertJsonPath('0.detailingLogo', $url);

        Sanctum::actingAs($studio);
        $key = $studio->fresh()->logo;
        $this->patchJson('/api/detailings/me', ['logo' => $url])->assertOk()->assertJsonPath('detailing.logo', $url);
        $disk->assertExists($key);
        $this->patchJson('/api/detailings/me', ['logo' => null])->assertOk();
        $disk->assertMissing($key);
        $this->getJson($events)->assertOk()->assertJsonPath('0.detailingLogo', '');
    }
}
