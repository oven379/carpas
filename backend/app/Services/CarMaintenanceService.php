<?php

namespace App\Services;

use App\Http\Support\CarMileageSync;
use App\Models\Car;
use App\Models\CarEvent;
use App\Models\CarMaintenance;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Сроки обслуживания выводятся из истории визитов: последнее обслуживание категории —
 * самый поздний проведённый визит с подходящей услугой или созданный из плитки.
 * Строка car_maintenance хранит только настройки (интервалы, порог напоминания).
 */
class CarMaintenanceService
{
    public const CATEGORIES = ['oil', 'inspection', 'wash'];

    public const LABELS = ['oil' => 'Замена масла / ТО', 'inspection' => 'Тех. осмотр', 'wash' => 'Мойка / Детейлинг'];

    /** Услуги визита (как в ServiceOfferedCatalog), которые засчитываются как обслуживание категории. */
    public const QUALIFYING_SERVICES = [
        'oil' => ['Замена масла ДВС'],
        'inspection' => [],
        'wash' => [
            'Мойка кузова', 'Деликатная мойка (2‑фазная)', 'Антибитум', 'Удаление следов насекомых',
            'Чистка дисков', 'Чернение резины', 'Химчистка ковриков',
            'Пылесос салона', 'Химчистка салона', 'Озонация', 'Уход за кожей', 'Уход за пластиком',
        ],
    ];

    private const DEFAULTS = [
        'oil' => ['interval_months' => null, 'interval_days' => null, 'interval_km' => 7500, 'reminder_percent' => 20],
        'inspection' => ['interval_months' => 3, 'interval_days' => null, 'interval_km' => null, 'reminder_percent' => 20],
        'wash' => ['interval_months' => null, 'interval_days' => 14, 'interval_km' => null, 'reminder_percent' => 20],
    ];

    public function mileage(Car $car): int
    {
        return CarMileageSync::effectiveMileage($car);
    }

    /** Настройки всех категорий; отсутствующие строки — значения по умолчанию, без записи в БД. */
    public function settings(Car $car): Collection
    {
        $rows = CarMaintenance::query()->where('car_id', $car->id)->get()->keyBy('category');

        return collect(self::CATEGORIES)->mapWithKeys(fn (string $category) => [
            $category => $rows[$category] ?? new CarMaintenance(['car_id' => $car->id, 'category' => $category] + self::DEFAULTS[$category]),
        ]);
    }

    /** Строка настроек для изменения. Вызывать под блокировкой строки авто. */
    public function settingsRow(Car $car, string $category): CarMaintenance
    {
        return CarMaintenance::query()->firstOrCreate(
            ['car_id' => $car->id, 'category' => $category],
            self::DEFAULTS[$category] + [
                // Устаревшие столбцы первой версии (NOT NULL); значения не читаются.
                'completed_at' => now(),
                'completed_mileage_km' => 0,
                'cycle_id' => (string) Str::uuid(),
            ],
        );
    }

    public function qualifies(CarEvent $event, string $category): bool
    {
        if ($event->is_draft || ! $event->at) {
            return false;
        }
        if ($event->maintenance_category === $category) {
            return true;
        }
        if ($category === 'oil' && $event->mileage_km === null) {
            return false;
        }
        $services = array_merge((array) ($event->services ?? []), (array) ($event->maintenance_services ?? []));

        return array_intersect(self::QUALIFYING_SERVICES[$category], $services) !== [];
    }

    /** @return array<string, CarEvent|null> последний визит-обслуживание по категориям */
    public function baselines(Car $car): array
    {
        $events = CarEvent::query()
            ->where('car_id', $car->id)
            ->where('is_draft', false)
            ->whereNotNull('at')
            ->orderByDesc('at')
            ->orderByDesc('id')
            ->get();
        $result = [];
        foreach (self::CATEGORIES as $category) {
            $result[$category] = $events->first(fn (CarEvent $event) => $this->qualifies($event, $category));
        }

        return $result;
    }

    /** Визит создан из плитки владельцем и может исправляться через неё. */
    public function isEditable(CarEvent $event, Car $car, string $category): bool
    {
        return $event->maintenance_category === $category
            && $event->source === 'owner'
            && (int) $event->owner_id === (int) $car->owner_id;
    }

    /** Цикл меняется вместе с базовым визитом или интервалами; порог напоминания его не меняет. */
    public function cycleId(string $category, CarMaintenance $settings, ?CarEvent $baseline): string
    {
        $hash = md5(implode('|', [
            $category,
            $baseline?->id ?? 0,
            $baseline?->at?->getTimestamp() ?? 0,
            $baseline?->mileage_km ?? '',
            (int) $settings->interval_km,
            (int) $settings->interval_months,
            (int) $settings->interval_days,
        ]));
        $hash[12] = '5';
        $hash[16] = dechex(8 | (hexdec($hash[16]) & 3));

        return substr($hash, 0, 8).'-'.substr($hash, 8, 4).'-'.substr($hash, 12, 4).'-'.substr($hash, 16, 4).'-'.substr($hash, 20, 12);
    }

    public function resource(string $category, CarMaintenance $settings, ?CarEvent $baseline, Car $car, int $mileage): array
    {
        $reminderPercent = $settings->reminder_percent ?? 20;
        $common = [
            'key' => $category,
            'intervalMonths' => $category === 'oil' ? null : $settings->interval_months,
            'intervalDays' => $settings->interval_days,
            'intervalKm' => $settings->interval_km,
            'reminderPercent' => $reminderPercent,
            'cycleId' => $this->cycleId($category, $settings, $baseline),
        ];
        if (! $baseline) {
            return $common + [
                'completedAt' => null, 'completedMileageKm' => null, 'remainingPercent' => null, 'status' => 'empty',
                'dueAt' => null, 'remainingKm' => null, 'reminderAt' => null, 'reminderDue' => false,
                'eventId' => null, 'editable' => false, 'serviceName' => null,
            ];
        }

        $start = $baseline->at->copy()->utc();
        $due = $category === 'oil' ? null : ($settings->interval_months
            ? $start->copy()->addMonthsNoOverflow($settings->interval_months)
            : $start->copy()->addDays($settings->interval_days));
        $duration = $due ? max(1, $due->timestamp - $start->timestamp) : 1;
        $timeLeft = $due ? ($due->timestamp - now()->timestamp) / $duration : 1;
        $remainingKm = $settings->interval_km === null || $baseline->mileage_km === null ? null : max(
            0, $settings->interval_km - max(0, $mileage - $baseline->mileage_km),
        );
        $fraction = $remainingKm === null ? $timeLeft : min($timeLeft, $remainingKm / $settings->interval_km);
        $percent = round(max(0, min(1, $fraction)) * 100, 1);

        return $common + [
            'completedAt' => $start->toISOString(),
            'completedMileageKm' => $baseline->mileage_km,
            'remainingPercent' => $percent,
            'status' => self::status($percent),
            'dueAt' => $due?->toISOString(),
            'remainingKm' => $remainingKm,
            'reminderAt' => $due ? $start->copy()->addSeconds((int) floor($duration * (1 - $reminderPercent / 100)))->toISOString() : null,
            'reminderDue' => $percent <= $reminderPercent,
            'eventId' => (string) $baseline->id,
            'editable' => $this->isEditable($baseline, $car, $category),
            'serviceName' => $baseline->source === 'owner' ? null : ($baseline->service_partner_name ?: 'Сервис'),
        ];
    }

    public static function status(float $percent): string
    {
        return $percent >= 50 ? 'green' : ($percent >= 15 ? 'yellow' : 'red');
    }

    /**
     * Допустимый пробег визита на дату: не меньше пробега более ранних визитов и не больше более поздних.
     * Без более поздних визитов: для даты в пределах суток — новое показание одометра, иначе не больше текущего.
     *
     * @return array{0: int, 1: int|null}
     */
    public function mileageBounds(Car $car, Carbon $at, ?int $exceptEventId): array
    {
        $query = fn () => CarEvent::query()->where('car_id', $car->id)->where('is_draft', false)
            ->whereNotNull('at')->whereNotNull('mileage_km')
            ->when($exceptEventId, fn ($q) => $q->where('id', '!=', $exceptEventId));
        $min = (int) $query()->where('at', '<=', $at)->max('mileage_km');
        $after = $query()->where('at', '>', $at)->min('mileage_km');
        $max = $after !== null ? (int) $after : ($at->gt(now()->subDay()) ? null : $this->mileage($car));
        if ($max !== null && $min > $max) {
            $min = 0;
        }

        return [$min, $max];
    }

    /** Создаёт или исправляет визит категории. Вызывать под блокировкой строки авто. */
    public function writeVisit(Car $car, string $category, ?CarEvent $event, Carbon $at, ?int $mileageKm): CarEvent
    {
        if ($event) {
            $event->update(['at' => $at, 'mileage_km' => $mileageKm]);
        } else {
            $event = CarEvent::query()->create([
                'car_id' => $car->id,
                'owner_id' => $car->owner_id,
                'source' => 'owner',
                'is_draft' => false,
                'at' => $at,
                'mileage_km' => $mileageKm,
                'type' => 'visit',
                'title' => self::LABELS[$category],
                'services' => [],
                'maintenance_services' => [],
                'maintenance_category' => $category,
            ]);
        }
        CarMileageSync::bumpCarMileageFromEvents($car);

        return $event;
    }

    public function forCar(Car $car, bool $canEdit): array
    {
        $mileage = $this->mileage($car);
        $settings = $this->settings($car);
        $baselines = $this->baselines($car);

        return [
            'carId' => (string) $car->id,
            'canEdit' => $canEdit,
            'currentMileageKm' => $mileage,
            'items' => collect(self::CATEGORIES)
                ->map(fn (string $category) => $this->resource($category, $settings[$category], $baselines[$category], $car, $mileage))
                ->all(),
        ];
    }
}
