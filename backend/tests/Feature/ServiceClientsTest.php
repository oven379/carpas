<?php

namespace Tests\Feature;

use App\Application\Crm\BackfillServiceClients;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\DetailingClientCar;
use App\Models\DetailingClientNote;
use App\Models\Owner;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;

/** Правила из docs/CRM_CLIENTS.md. */
class ServiceClientsTest extends FeatureTestCase
{
    private const VIN = 'WBA12345678901234';

    private const CRM = '/api/detailings/crm/clients';

    private function owner(array $overrides = []): Owner
    {
        return Owner::query()->create($overrides + [
            'email' => 'o-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
            'name' => 'Пётр',
            'phone' => '',
        ]);
    }

    private function addCar(Detailing $studio, array $overrides = []): int
    {
        Sanctum::actingAs($studio);

        return (int) $this->postJson('/api/cars', $overrides + [
            'vin' => self::VIN, 'make' => 'BMW', 'model' => 'X5',
            'clientName' => 'Иван', 'clientPhone' => '+7 (999) 000-11-22', 'clientEmail' => 'ivan@example.test',
            'legalConsentAccepted' => true,
        ])->assertOk()->json('id');
    }

    private function visit(int $carId, string $title = 'Мойка'): void
    {
        $this->postJson("/api/cars/{$carId}/events", [
            'title' => $title, 'at' => now()->toISOString(), 'mileageKm' => 100, 'services' => ['Мойка'],
        ])->assertOk();
    }

    private function attach(Owner $owner, int $carId): void
    {
        Sanctum::actingAs($owner);
        $this->postJson('/api/owners/cars/attach-existing', ['carId' => $carId])->assertOk();
    }

    private function rows(Detailing $studio): array
    {
        Sanctum::actingAs($studio);

        return $this->getJson(self::CRM)->assertOk()->json('items');
    }

    public function test_second_car_with_same_phone_belongs_to_same_client(): void
    {
        $studio = $this->detailing();
        $this->addCar($studio);
        $this->addCar($studio, ['vin' => 'WBA12345678901235', 'clientName' => 'Ваня', 'clientPhone' => '89990001122', 'clientEmail' => '']);

        $this->assertDatabaseCount('detailing_clients', 1);
        [$row] = $this->rows($studio);
        $this->assertSame('Иван', $row['client']['name']);
        $this->assertCount(2, $row['cars']);
        $this->getJson(self::CRM)->assertJsonPath('stats.clients', 1)->assertJsonPath('stats.cars', 2);
    }

    public function test_same_phone_in_two_services_gives_independent_clients(): void
    {
        $this->addCar($this->detailing());
        $this->addCar($this->detailing(), ['vin' => 'WBA12345678901235']);

        $this->assertDatabaseCount('detailing_clients', 2);
    }

    public function test_owner_with_matching_contact_becomes_client_account_and_keeps_note(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->patchJson(self::CRM."/{$carId}/note", ['note' => 'После 18:00', 'discountPercent' => 10])->assertOk();

        $owner = $this->owner(['phone' => '89990001122']);
        $this->attach($owner, $carId);

        [$row] = $this->rows($studio);
        $this->assertSame('После 18:00', $row['client']['note']);
        $this->assertSame(10, $row['client']['discountPercent']);
        $this->assertTrue($row['client']['isRegisteredOwner']);
        $this->assertFalse($row['isFormerCar']);
        // Визитов не было: карточка владельца закрыта, но клиент и его авто видны.
        $this->assertFalse($row['carAccessible']);
        $this->assertSame('BMW', $row['car']['make']);
        $this->getJson("/api/cars/{$carId}")->assertNotFound();
        $this->assertDatabaseMissing('detailing_client_cars', ['question_owner_id' => $owner->id]);
    }

    public function test_other_owner_does_not_replace_client_and_his_contacts_stay_hidden(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);
        $stranger = $this->owner(['phone' => '+79995556677', 'email' => 'stranger@example.test']);
        $this->attach($stranger, $carId);

        $this->assertDatabaseHas('detailing_client_cars', [
            'car_id' => $carId, 'status' => 'current', 'question_owner_id' => $stranger->id,
        ]);
        [$row] = $this->rows($studio);
        $this->assertSame('Иван', $row['client']['name']);
        $this->assertFalse($row['client']['isRegisteredOwner']);
        foreach ([self::CRM, '/api/cars', "/api/cars/{$carId}"] as $url) {
            $body = $this->getJson($url)->assertOk()->getContent();
            $this->assertStringNotContainsString('stranger@example.test', $body, $url);
            $this->assertStringNotContainsString('79995556677', $body, $url);
        }
    }

    public function test_vin_merge_keeps_client_of_service(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);

        Sanctum::actingAs($this->owner());
        $newId = $this->postJson('/api/owners/cars', ['vin' => self::VIN, 'make' => 'BMW', 'model' => 'X5', 'legalConsentAccepted' => true])
            ->assertOk()->json('id');

        $rows = $this->rows($studio);
        $this->assertCount(1, $rows);
        $this->assertSame((string) $newId, $rows[0]['cars'][0]['id']);
        $this->assertSame('Иван', $rows[0]['client']['name']);
        $this->assertSame(1, $rows[0]['stats']['visitsCount']);
    }

    public function test_client_stays_after_he_removes_car_and_returns_with_new_visit(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);
        $owner = $this->owner(['email' => 'ivan@example.test']);
        $this->attach($owner, $carId);
        $this->deleteJson("/api/owners/cars/{$carId}")->assertOk();

        $rows = $this->rows($studio);
        $this->assertCount(1, $rows);
        $this->assertTrue($rows[0]['isFormerCar']);
        $this->assertSame('Иван', $rows[0]['client']['name']);
        $this->assertSame('Мойка', $rows[0]['lastVisit']['title']);
        $this->getJson(self::CRM)->assertJsonPath('stats.clients', 1)->assertJsonPath('stats.cars', 0);

        // Кто приехал на этом авто, неизвестно: визит без клиента — отдельная строка, прежний клиент не тронут.
        $this->visit($carId, 'Полировка');
        $this->assertCount(2, $this->rows($studio));

        // Сервис узнал Ивана — всё снова в одной строке.
        $this->patchJson("/api/cars/{$carId}", ['clientName' => 'Иван', 'clientPhone' => '+79990001122'])->assertOk();
        $rows = $this->rows($studio);
        $this->assertCount(1, $rows);
        $this->assertFalse($rows[0]['isFormerCar']);
        $this->assertSame(2, $rows[0]['stats']['visitsCount']);
    }

    public function test_client_survives_account_deletion_with_service_visits(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);
        $owner = $this->owner(['email' => 'ivan@example.test']);
        $this->attach($owner, $carId);
        $this->deleteJson('/api/owners/me')->assertOk();

        $this->assertDatabaseHas('car_events', ['car_id' => $carId, 'title' => 'Мойка']);
        $this->assertSame('Иван', $this->rows($studio)[0]['client']['name']);
    }

    public function test_replacing_person_in_car_form_keeps_previous_client(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);

        // Исправили имя и почту — тот же человек.
        $this->patchJson("/api/cars/{$carId}", ['clientName' => 'Иван Петров', 'clientPhone' => '+79990001122', 'clientEmail' => 'new@example.test'])
            ->assertOk()->assertJsonPath('clientName', 'Иван Петров');
        $this->assertDatabaseCount('detailing_clients', 1);

        // Другое имя, телефон и почта — другой человек.
        $this->patchJson("/api/cars/{$carId}", ['clientName' => 'Олег', 'clientPhone' => '+79998887766', 'clientEmail' => ''])
            ->assertOk()->assertJsonPath('clientName', 'Олег');
        $rows = collect($this->rows($studio))->keyBy('client.name');
        $this->assertCount(2, $rows);
        $this->assertTrue($rows['Иван Петров']['isFormerCar']);
        $this->assertSame(1, $rows['Иван Петров']['stats']['visitsCount']);
        $this->assertSame(0, $rows['Олег']['stats']['visitsCount']);
    }

    public function test_approved_claim_makes_owner_a_client(): void
    {
        $studio = $this->detailing();
        $owner = $this->owner(['phone' => '+79995556677']);
        $car = Car::query()->create(['owner_id' => $owner->id, 'vin' => self::VIN, 'make' => 'BMW']);
        Sanctum::actingAs($studio);
        $claimId = $this->postJson('/api/cars/for-visit', ['vin' => self::VIN])->assertStatus(202)->json('claimId');
        Sanctum::actingAs($owner);
        $this->patchJson("/api/owners/claims/{$claimId}", ['status' => 'approved'])->assertOk();

        [$row] = $this->rows($studio);
        $this->assertSame((string) $car->id, $row['cars'][0]['id']);
        $this->assertSame('+79995556677', $row['client']['phone']);
        $this->assertTrue($row['client']['isRegisteredOwner']);
    }

    public function test_service_deletes_only_its_own_client(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->visit($carId);
        $clientId = DetailingClient::query()->value('id');

        Sanctum::actingAs($this->detailing());
        $this->deleteJson(self::CRM."/{$clientId}")->assertNotFound();
        $this->patchJson(self::CRM."/{$clientId}", ['note' => 'x'])->assertNotFound();

        Sanctum::actingAs($studio);
        $this->deleteJson(self::CRM."/{$clientId}")->assertOk();
        $this->assertDatabaseCount('detailing_clients', 0);
        $this->assertDatabaseHas('cars', ['id' => $carId, 'client_phone' => '']);
        $this->assertDatabaseHas('car_events', ['car_id' => $carId, 'title' => 'Мойка']);
    }

    public function test_service_removing_car_keeps_client(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $this->deleteJson("/api/cars/{$carId}")->assertOk();

        $this->assertDatabaseMissing('cars', ['id' => $carId]);
        $rows = $this->rows($studio);
        $this->assertCount(1, $rows);
        $this->assertTrue($rows[0]['isFormerCar']);
        $this->assertSame('X5', $rows[0]['car']['model']);
    }

    public function test_service_cannot_reassign_car_to_another_account(): void
    {
        $studio = $this->detailing();
        $carId = $this->addCar($studio);
        $victim = $this->owner();
        $this->patchJson("/api/cars/{$carId}", ['ownerEmail' => $victim->email])->assertOk();

        $this->assertDatabaseHas('cars', ['id' => $carId, 'owner_id' => null]);
    }

    public function test_backfill_moves_clients_and_notes_and_is_repeatable(): void
    {
        $studio = $this->detailing();
        $owner = $this->owner(['email' => 'ivan@example.test']);
        $stranger = $this->owner();
        $base = ['detailing_id' => $studio->id, 'make' => 'BMW', 'model' => 'X5'];
        Car::query()->create($base + ['vin' => 'A1', 'owner_id' => $owner->id, 'client_name' => 'Иван', 'client_email' => 'ivan@example.test']);
        $sold = Car::query()->create($base + ['vin' => 'A2', 'owner_id' => $stranger->id, 'client_name' => 'Олег', 'client_phone' => '+79990000002']);
        Car::query()->create($base + ['vin' => 'A3', 'owner_id' => $stranger->id]);
        Car::query()->create($base + ['vin' => 'A4']);
        CarEvent::query()->create(['car_id' => $sold->id, 'detailing_id' => $studio->id, 'source' => 'service', 'title' => 'Визит']);
        $note = fn (string $key, string $text, ?int $discount = null) => DetailingClientNote::query()->create([
            'detailing_id' => $studio->id, 'client_key' => $key, 'note' => $text, 'discount_percent' => $discount,
        ]);
        $note('email:ivan@example.test', 'до регистрации', 15);
        $note('owner:'.$owner->id, 'после регистрации');
        $note('phone:79991112233', 'авто потеряно');
        $note('car:999999', 'ничьё');

        $stats = DB::transaction(fn () => (new BackfillServiceClients)->run());

        $this->assertSame(
            ['clients' => 4, 'cars' => 3, 'accounts' => 2, 'questions' => 1, 'carsWithoutClient' => 1, 'notes' => 3, 'restoredFromNotes' => 1, 'notesLeft' => 1],
            $stats,
        );
        $ivan = DetailingClient::query()->where('owner_id', $owner->id)->firstOrFail();
        $this->assertStringContainsString('до регистрации', $ivan->note);
        $this->assertStringContainsString('после регистрации', $ivan->note);
        $this->assertSame(15, $ivan->discount_percent);
        $oleg = DetailingClient::query()->where('name', 'Олег')->firstOrFail();
        $this->assertDatabaseHas('detailing_client_cars', ['detailing_client_id' => $oleg->id, 'question_owner_id' => $stranger->id]);
        $this->assertDatabaseHas('car_events', ['car_id' => $sold->id, 'detailing_client_id' => $oleg->id]);

        $again = (new BackfillServiceClients)->run();
        $this->assertSame([0, 0, 0], [$again['clients'], $again['cars'], $again['notes']]);
        $this->assertSame(3, DetailingClientCar::query()->count());
    }

    public function test_dry_run_changes_nothing(): void
    {
        Car::query()->create(['detailing_id' => $this->detailing()->id, 'vin' => 'A1', 'client_name' => 'Иван']);
        $this->artisan('crm:backfill-clients --dry-run')->assertSuccessful();
        $this->assertDatabaseCount('detailing_clients', 0);
    }

    private function ownerQuestion(Detailing $studio): array
    {
        $carId = $this->addCar($studio);
        $this->visit($carId);
        $stranger = $this->owner(['phone' => '+79995556677', 'email' => 'stranger@example.test']);
        $this->attach($stranger, $carId);
        [$row] = $this->rows($studio);
        $this->assertSame('BMW X5', $row['ownerQuestion']['carTitle']);
        $this->getJson(self::CRM)->assertJsonPath('stats.ownerQuestions', 1);

        return [$row, $stranger];
    }

    private function answer(array $row, string $answer)
    {
        return $this->postJson(self::CRM."/{$row['clientId']}/cars/{$row['ownerQuestion']['linkId']}/owner-question", ['answer' => $answer]);
    }

    public function test_owner_question_yes_binds_account_to_client(): void
    {
        $studio = $this->detailing();
        [$row, $stranger] = $this->ownerQuestion($studio);
        $this->answer($row, 'yes')->assertOk();

        [$row] = $this->rows($studio);
        $this->assertNull($row['ownerQuestion']);
        $this->assertTrue($row['client']['isRegisteredOwner']);
        $this->assertSame('Иван', $row['client']['name']);
        $this->assertCount(1, $row['cars']);
        $this->assertDatabaseHas('detailing_clients', ['id' => $row['clientId'], 'owner_id' => $stranger->id]);
    }

    public function test_owner_question_no_keeps_client_with_former_car(): void
    {
        $studio = $this->detailing();
        [$row] = $this->ownerQuestion($studio);
        $this->answer($row, 'no')->assertOk();

        [$row] = $this->rows($studio);
        $this->assertTrue($row['isFormerCar']);
        $this->assertSame([], $row['cars']);
        $this->assertSame('BMW', $row['formerCars'][0]['make']);
        $this->assertNull($row['nextReminder']);
        $this->getJson(self::CRM)->assertJsonPath('stats.withoutCars', 1)->assertJsonPath('stats.ownerQuestions', 0);
        $this->assertDatabaseHas('detailing_client_cars', ['detailing_client_id' => $row['clientId'], 'ended_reason' => 'other_owner']);
    }

    public function test_owner_question_cannot_be_answered_by_other_service(): void
    {
        $studio = $this->detailing();
        [$row] = $this->ownerQuestion($studio);

        Sanctum::actingAs($this->detailing());
        $this->answer($row, 'no')->assertNotFound();
        $this->assertNotNull($this->rows($studio)[0]['ownerQuestion']);
    }

}
