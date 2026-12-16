<?php
// Демо-кабинет сервиса «Глянец» с клиентами, авто и визитами — для скриншотов и ручной проверки.
// ТОЛЬКО для локальной базы. Запуск из корня репозитория (после `php artisan db:seed`):
//   docker compose exec -T backend php < docs/mobile-app/tools/seed-demo-service.php
// Повторный запуск не создаёт дублей. Пароль кабинета — как у демо-аккаунтов в DatabaseSeeder.
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Application\Crm\ServiceClients;
use App\Http\Support\MediaStorage;
use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClientCar;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

if (app()->environment('production')) {
    exit("Только для локальной базы.\n");
}

$tz = 'Europe/Moscow';
$d = Detailing::query()->updateOrCreate(['email' => 'glyanec@demo.car'], [
    'name' => 'Глянец — детейлинг-центр',
    'password' => Illuminate\Support\Facades\Hash::make('1111'),
    'phone' => '+79035551247',
    'contact_name' => 'Дмитрий',
    'city' => 'Москва',
    'address' => 'ул. Электрозаводская, 27с4',
    'description' => 'Полировка, керамика, бронеплёнка и химчистка салона. Работаем с 2017 года, фотоотчёт по каждой машине.',
    'services_offered' => ['Полировка кузова', 'Керамика', 'Бронеплёнка PPF', 'Химчистка салона', 'Детейлинг-мойка'],
    'profile_completed' => true,
    'verification_approved_at' => now(),
]);
$root = base_path('database/seeders/demo-assets/demo-car-photos');

// [имя, телефон, авто-папка, марка, модель, год, пробег, номер, регион, цвет, дней назад создан, [дней назад визитов]]
$clients = [
    ['Артём Белов', '+79161234401', 'owner01-car01-audi-a4-2020', 'Audi', 'A4', 2020, 64200, 'А417МР', '77', 'Серый', 250, [240, 120, 6]],
    ['Ксения Миронова', '+79161234402', 'owner01-car02-mini-cooper-s-2019', 'Mini', 'Cooper S', 2019, 49800, 'В512КТ', '99', 'Синий', 230, [228, 41]],
    ['Игорь Тарасов', '+79161234403', 'owner02-car01-mercedes-benz-c-200-2021', 'Mercedes-Benz', 'C 200', 2021, 55100, 'Е845ОА', '777', 'Черный', 210, [205, 90, 12]],
    ['Полина Гришина', '+79161234404', 'owner02-car02-kia-k5-2022', 'Kia', 'K5', 2022, 32900, 'К203ХН', '197', 'Белый', 190, [186, 3]],
    ['Владимир Жуков', '+79161234405', 'owner03-car01-volkswagen-passat-2018', 'Volkswagen', 'Passat', 2018, 118300, 'М624СЕ', '50', 'Серый', 175, [170]],
    ['Елена Савельева', '+79161234406', 'owner03-car02-mazda-cx-5-2020', 'Mazda', 'CX-5', 2020, 69700, 'Н381ТУ', '77', 'Красный', 160, [158, 64, 9]],
    ['Михаил Крылов', '+79161234407', 'owner04-car01-bmw-x3-2021', 'BMW', 'X3', 2021, 46300, 'О702ВВ', '799', 'Черный', 140, [138, 21]],
    ['Татьяна Зайцева', '+79161234408', 'owner05-car01-toyota-rav4-2020', 'Toyota', 'RAV4', 2020, 74900, 'Р159АК', '50', 'Белый', 120, [117, 35]],
    ['Константин Лебедев', '+79161234409', 'owner06-car01-lexus-rx-350-2019', 'Lexus', 'RX 350', 2019, 82100, 'С990ММ', '77', 'Черный', 105, [100, 2]],
    ['Алина Ковалёва', '+79161234410', 'owner08-car01-porsche-macan-2020', 'Porsche', 'Macan', 2020, 40600, 'Т333ОР', '777', 'Белый', 90, [88, 15]],
    ['Денис Фомин', '+79161234411', 'owner07-car01-hyundai-santa-fe-2021', 'Hyundai', 'Santa Fe', 2021, 57800, 'У546ЕК', '190', 'Серый', 70, [66]],
    ['Ольга Никитина', '+79161234412', 'owner11-car01-volvo-xc60-2022', 'Volvo', 'XC60', 2022, 28900, 'Х128РС', '99', 'Синий', 55, [52, 8]],
    ['Руслан Абдуллаев', '+79161234413', 'owner12-car01-geely-monjaro-2023', 'Geely', 'Monjaro', 2023, 19700, 'А781НО', '797', 'Серый', 40, [37, 4]],
    ['Марина Соловьёва', '+79161234414', 'owner13-car01-subaru-forester-2020', 'Subaru', 'Forester', 2020, 70800, 'В264СТ', '50', 'Зеленый', 25, [24]],
    ['Глеб Орехов', '+79161234415', 'owner15-car01-renault-arkana-2021', 'Renault', 'Arkana', 2021, 59900, 'Е615КХ', '77', 'Оранжевый', 12, [11]],
];

$visitTypes = [
    [['Детейлинг-мойка', 'Защитный состав'], 'Трёхфазная мойка, сушка, нанесение защитного состава на кузов.', 6500],
    [['Полировка кузова', 'Керамика'], 'Двухэтапная абразивная полировка, нанесение керамики в 2 слоя.', 48000],
    [['Химчистка салона'], 'Полная химчистка салона, обработка кожи кондиционером, озонация.', 16500],
    [['Бронеплёнка PPF'], 'Оклейка зоны риска полиуретановой плёнкой: капот, бампер, фары, зеркала.', 72000],
    [['Детейлинг-мойка', 'Химчистка салона'], 'Мойка с чисткой дисков и экспресс-химчистка салона.', 11800],
    [['Керамика'], 'Обновление керамического покрытия, проверка толщины ЛКП.', 22000],
];
$masters = ['Дмитрий', 'Сергей', 'Антон'];
$photos = ['visit-01-wash-foam.png', 'visit-02-polishing.png', 'visit-03-interior-cleaning.png', 'visit-04-wheels-tires.png',
    'visit-05-paint-inspection.png', 'visit-06-microfiber-drying.png', 'visit-07-interior-aftercare.png', 'visit-08-final-delivery.png'];

$store = function (string $src, string $dst): ?string {
    return is_file($src) ? MediaStorage::storeBinaryAt($dst, (string) file_get_contents($src)) : null;
};

$visitNo = 0;
foreach ($clients as $i => [$name, $phone, $folder, $make, $model, $year, $mileage, $plate, $region, $color, $createdAgo, $visitsAgo]) {
    $vin = 'XGLYANEC'.str_pad((string) ($i + 1), 9, '0', STR_PAD_LEFT);
    $created = Carbon::now($tz)->subDays($createdAgo)->setTime(12, 0);
    $hero = $store("$root/$folder/garage.png", "demo-glyanec/cars/$vin/garage.png");

    $car = Car::query()->updateOrCreate(['vin' => $vin], [
        'detailing_id' => $d->id, 'owner_id' => null, 'plate' => $plate, 'plate_region' => $region,
        'make' => $make, 'model' => $model, 'year' => $year, 'mileage_km' => $mileage, 'price_rub' => 0,
        'color' => $color, 'city' => 'Москва', 'hero' => $hero, 'segment' => 'mass',
    ]);
    DB::table('cars')->where('id', $car->id)->update(['created_at' => $created]);
    DB::table('detailing_cabinet_cars')->insertOrIgnore(['detailing_id' => $d->id, 'car_id' => $car->id]);

    $client = ServiceClients::saveContacts($d, $car, ['name' => $name, 'phone' => $phone]);
    DB::table('detailing_clients')->where('id', $client->id)->update(['created_at' => $created]);
    DetailingClientCar::query()->where('detailing_client_id', $client->id)->where('car_id', $car->id)->update(['created_at' => $created]);

    $n = count($visitsAgo);
    foreach ($visitsAgo as $k => $ago) {
        $visitNo++;
        [$services, $note, $price] = $visitTypes[($i + $k) % count($visitTypes)];
        $at = Carbon::now($tz)->subDays($ago)->setTime(10 + ($visitNo % 8), $visitNo % 2 ? 30 : 0);
        $visit = CarEvent::query()->updateOrCreate(
            ['car_id' => $car->id, 'detailing_id' => $d->id, 'order_number' => 'ГЛ-'.str_pad((string) $visitNo, 4, '0', STR_PAD_LEFT)],
            [
                'detailing_client_id' => $client->id, 'owner_id' => null, 'source' => 'service', 'is_draft' => false,
                'allow_public_photos' => false, 'at' => $at, 'type' => 'visit', 'title' => implode(', ', $services),
                'mileage_km' => max(0, $mileage - ($n - 1 - $k) * 4300), 'price' => $price, 'services' => $services,
                'maintenance_services' => [], 'note' => $note, 'master_name' => $masters[$visitNo % 3],
            ],
        );
        DB::table('car_events')->where('id', $visit->id)->update(['created_at' => $at, 'updated_at' => $at]);
        foreach (array_slice($photos, ($visitNo * 3) % 6, 3) as $file) {
            $url = $store("$root/$folder/$file", "demo-glyanec/cars/$vin/$file");
            if ($url) {
                CarDoc::query()->updateOrCreate(
                    ['car_id' => $car->id, 'event_id' => $visit->id, 'url' => $url],
                    ['detailing_id' => $d->id, 'source' => 'service', 'kind' => 'photo', 'title' => 'Фото визита', 'created_at' => $at, 'updated_at' => $at],
                );
            }
        }
    }
}
echo "clients=".count($clients)." visits=$visitNo\n";
