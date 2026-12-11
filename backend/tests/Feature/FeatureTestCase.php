<?php

namespace Tests\Feature;

use App\Application\Crm\BackfillServiceClients;
use App\Models\Detailing;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase as BaseTestCase;

abstract class FeatureTestCase extends BaseTestCase
{
    use RefreshDatabase;

    /** Тест записал клиента прямо в поля авто — перенести его туда, где его ищет CRM. */
    protected function linkClients(): array
    {
        return (new BackfillServiceClients)->run();
    }

    protected function detailing(array $overrides = []): Detailing
    {
        return Detailing::query()->create(array_merge([
            'name' => 'Тестовый детейлинг',
            'email' => 'd-'.uniqid('', true).'@example.test',
            'password' => Hash::make('secret'),
            'verification_approved_at' => now(),
        ], $overrides));
    }
}
