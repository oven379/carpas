<?php

/**
 * Создаёт сервис и двух владельцев для одного теста и печатает JSON с токенами.
 * Запускается из e2e/helpers.js внутри контейнера backend. Только локальное окружение.
 */
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

if (! $app->environment('local')) {
    fwrite(STDERR, "Только для APP_ENV=local\n");
    exit(1);
}

$id = bin2hex(random_bytes(5));
$password = Illuminate\Support\Facades\Hash::make(bin2hex(random_bytes(16)));
$phone = static fn () => '+79'.random_int(100000000, 999999999);

$service = App\Models\Detailing::query()->create([
    'name' => 'E2E сервис '.$id,
    'email' => "e2e-service-{$id}@example.test",
    'password' => $password,
    'phone' => $phone(),
    'city' => 'Москва',
    'profile_completed' => true,
    'verification_approved_at' => now(),
]);

$owner = static function (string $name, string $key) use ($id, $password, $phone) {
    $owner = App\Models\Owner::query()->create([
        'email' => "e2e-{$key}-{$id}@example.test",
        'password' => $password,
        'name' => $name,
        'phone' => $phone(),
    ]);

    return [
        'id' => $owner->id, 'name' => $name, 'email' => $owner->email, 'phone' => $owner->phone,
        'token' => $owner->createToken('owner')->plainTextToken,
    ];
};

echo json_encode([
    'service' => ['id' => $service->id, 'name' => $service->name, 'token' => $service->createToken('detailing')->plainTextToken],
    'client' => $owner('Иван Клиентов', 'client'),
    'buyer' => $owner('Пётр Покупателев', 'buyer'),
]);
