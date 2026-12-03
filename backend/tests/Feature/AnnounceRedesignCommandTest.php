<?php

namespace Tests\Feature;

use App\Console\Commands\AnnounceRedesign;
use App\Models\AppNotification;
use App\Models\Owner;
use Illuminate\Support\Facades\Hash;

class AnnounceRedesignCommandTest extends FeatureTestCase
{
    public function test_announcement_reaches_owners_and_partners_once(): void
    {
        $owners = collect(range(1, 3))->map(fn () => Owner::query()->create(['email' => uniqid().'@example.test', 'password' => Hash::make('secret')]));
        $partner = $this->detailing();

        $this->artisan('notifications:announce-redesign --dry-run')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 0);

        $this->artisan('notifications:announce-redesign')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 4);
        foreach ($owners as $owner) {
            $this->assertDatabaseHas('app_notifications', ['owner_id' => $owner->id, 'kind' => 'admin_broadcast', 'title' => AnnounceRedesign::TITLE, 'body' => AnnounceRedesign::OWNER_BODY]);
        }
        $this->assertDatabaseHas('app_notifications', ['detailing_id' => $partner->id, 'body' => AnnounceRedesign::DETAILING_BODY]);
        $this->assertSame(['campaign' => AnnounceRedesign::CAMPAIGN], AppNotification::query()->first()->data);

        $this->artisan('notifications:announce-redesign')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 4);
        $this->artisan('notifications:announce-redesign --audience=detailings --force')->assertSuccessful();
        $this->assertDatabaseCount('app_notifications', 5);
        $this->artisan('notifications:announce-redesign --audience=nobody')->assertFailed();
    }
}
