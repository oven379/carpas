<?php

namespace App\Http\Support;

use App\Application\Crm\ServiceClients;
use App\Models\Car;
use App\Models\CarDoc;
use App\Models\CarEvent;
use App\Models\Detailing;
use App\Models\DetailingClient;
use App\Models\Owner;

class ApiResources
{
    /**
     * Файл на диске перезаписыется по тому же пути (cover.jpg) — без параметра браузер показывает старый кэш.
     *
     * @param  \DateTimeInterface|string|int|null  $updatedAt
     */
    private static function storageMediaUrlWithVersion(string $url, $updatedAt): string
    {
        if ($url === '' || $updatedAt === null) {
            return $url;
        }
        if (MediaStorage::isDataUri($url)) {
            return $url;
        }
        $path = parse_url($url, PHP_URL_PATH);
        if (! is_string($path) || $path === '' || ! str_contains($path, '/storage/')) {
            return $url;
        }
        $ts = $updatedAt instanceof \DateTimeInterface ? $updatedAt->getTimestamp() : (int) $updatedAt;
        $sep = str_contains($url, '?') ? '&' : '?';

        return $url.$sep.'v='.$ts;
    }

    /**
     * Авто для ЧУЖИХ глаз (поиск дублей, привязка по VIN): строгий список разрешённых полей.
     * Контакты владельца и клиента (email, телефоны, имена), госномер и полный VIN не отдаются —
     * иначе любой зарегистрированный пользователь мог бы выгрузить чужие контакты поиском.
     *
     * @return array<string, mixed>
     */
    public static function carSearchResult(Car $c): array
    {
        $full = self::car($c);
        $out = array_intersect_key($full, array_flip([
            'id', 'detailingId', 'detailingPublicSlug', 'detailingIsPersonal', 'detailingName', 'detailingLogo',
            'make', 'model', 'year', 'mileageKm', 'color', 'city', 'hero', 'segment',
        ]));
        $vin = (string) ($full['vin'] ?? '');
        $out['vin'] = $vin === '' ? '' : str_repeat('*', max(0, strlen($vin) - 4)).substr($vin, -4);

        return $out;
    }

    /**
     * Авто на публичной ссылке «поделиться историей» (/share/{token}): только то, что видит покупатель.
     * VIN скрыт, контактов владельца и клиентов нет.
     *
     * @return array<string, mixed>
     */
    public static function carPublic(Car $c): array
    {
        $full = self::car($c);
        $out = array_intersect_key($full, array_flip([
            'id', 'make', 'model', 'year', 'mileageKm', 'color', 'city', 'hero', 'createdAt', 'updatedAt',
        ]));
        // VIN и госномер по публичной ссылке не отдаём вообще (на странице они показаны как скрытые).
        $out['vin'] = '';
        $out['plate'] = '';
        $out['plateRegion'] = '';
        $seller = $full['seller'] ?? null;
        $out['seller'] = is_array($seller) ? array_intersect_key($seller, array_flip(['name', 'type'])) : null;

        return $out;
    }

    /**
     * Партнёр для публичной страницы /d/…: без логин-почты, ИНН, юрлица, мастера и служебных полей.
     *
     * @return array<string, mixed>
     */
    public static function detailingPublic(Detailing $d): array
    {
        return array_intersect_key(self::detailing($d), array_flip([
            'id', 'publicSlug', 'name', 'businessType', 'phone', 'city', 'address', 'description', 'workingHours',
            'website', 'telegram', 'instagram', 'logo', 'cover', 'servicesOffered', 'detailingServicesOffered',
            'maintenanceServicesOffered', 'customServiceCategories',
        ]));
    }

    public static function detailing(Detailing $d): array
    {
        $det = is_array($d->services_offered) ? $d->services_offered : [];
        $maint = is_array($d->maintenance_services_offered) ? $d->maintenance_services_offered : [];
        $bust = $d->updated_at;

        return [
            'id' => (string) $d->id,
            'publicSlug' => trim((string) ($d->public_slug ?? '')),
            'name' => $d->name,
            'businessType' => Detailing::normalizeBusinessType($d->business_type),
            'email' => $d->email,
            'contactName' => $d->contact_name ?? '',
            'phone' => $d->phone ?? '',
            'city' => $d->city ?? '',
            'address' => $d->address ?? '',
            'inn' => $d->inn ?? '',
            'legalName' => $d->legal_name ?? '',
            'masterName' => $d->master_name ?? '',
            'warrantyText' => $d->warranty_text ?? '',
            'workOrderEnabled' => (bool) ($d->work_order_enabled ?? false),
            'description' => $d->description ?? '',
            'workingHours' => $d->working_hours ?? '',
            'website' => $d->website ?? '',
            'telegram' => $d->telegram ?? '',
            'instagram' => $d->instagram ?? '',
            'logo' => self::storageMediaUrlWithVersion(MediaStorage::publicUrl($d->logo ?? null), $bust),
            'cover' => self::storageMediaUrlWithVersion(MediaStorage::publicUrl($d->cover ?? null), $bust),
            'servicesOffered' => array_values(array_merge($det, $maint)),
            'detailingServicesOffered' => $det,
            'maintenanceServicesOffered' => $maint,
            'customServiceCategories' => is_array($d->custom_service_categories) ? $d->custom_service_categories : [],
            'profileCompleted' => (bool) $d->profile_completed,
            'verificationApprovedAt' => optional($d->verification_approved_at)->toISOString(),
            'createdAt' => optional($d->created_at)->toISOString(),
            'yandexLinked' => $d->yandex_id !== null,
        ];
    }

    public static function owner(Owner $o): array
    {
        return [
            'email' => $o->email,
            'name' => $o->name,
            'phone' => $o->phone,
            'garageCity' => $o->garage_city ?? '',
            'showCityPublic' => (bool) ($o->show_city_public ?? false),
            'garageWebsite' => $o->garage_website ?? '',
            'showWebsitePublic' => (bool) ($o->show_website_public ?? false),
            'garageSocial' => $o->garage_social ?? '',
            'garageVisitSelfAdvice' => (string) ($o->garage_visit_self_advice ?? ''),
            'showSocialPublic' => (bool) ($o->show_social_public ?? false),
            'garageSlug' => $o->garage_slug,
            'garageBanner' => MediaStorage::publicUrl($o->garage_banner ?? null),
            'garageBannerEnabled' => $o->garage_banner_enabled === true,
            'garageAvatar' => MediaStorage::publicUrl($o->garage_avatar ?? null),
            'showPhonePublic' => (bool) $o->show_phone_public,
            'isPremium' => (bool) $o->is_premium,
            'garagePrivate' => (bool) ($o->garage_private ?? true),
        ];
    }

    public static function car(Car $c): array
    {
        $c->loadMissing(['owner', 'detailing']);

        $wash = $c->wash_photos ?? [];
        if (!is_array($wash)) {
            $wash = [];
        }
        $washUrls = array_values(array_map(
            fn ($x) => MediaStorage::publicUrl(is_string($x) ? $x : ''),
            $wash,
        ));

        // Сервис для плашки «где обслуживается»: последний визит, иначе первый добавивший машину.
        $service = OwnerGarageCar::primaryService($c);

        return [
            'id' => (string) $c->id,
            'detailingId' => $service ? (string) $service->id : '',
            'detailingPublicSlug' => trim((string) ($service?->public_slug ?? '')),
            'detailingIsPersonal' => $service === null && $c->owner_id !== null,
            'detailingName' => $service?->name ?? '',
            'detailingLogo' => MediaStorage::publicUrl($service?->logo ?? null),
            'detailingWebsite' => $service?->website ?? '',
            'detailingPhone' => trim((string) ($service?->phone ?? '')),
            'ownerEmail' => $c->owner?->email ?? '',
            'ownerName' => trim((string) ($c->owner?->name ?? '')),
            'ownerAccountPhone' => trim((string) ($c->owner?->phone ?? '')),
            'ownerShowPhonePublic' => (bool) ($c->owner?->show_phone_public ?? false),
            'ownerGarageSlug' => trim((string) ($c->owner?->garage_slug ?? '')),
            'ownerGarageCity' => trim((string) ($c->owner?->garage_city ?? '')),
            'ownerGarageAvatar' => MediaStorage::publicUrl($c->owner?->garage_avatar ?? null),
            'vin' => $c->vin ?? '',
            'plate' => $c->plate ?? '',
            'plateRegion' => $c->plate_region ?? '',
            'make' => $c->make ?? '',
            'model' => $c->model ?? '',
            'year' => $c->year,
            'mileageKm' => CarMileageSync::effectiveMileage($c),
            'priceRub' => (int) ($c->price_rub ?? 0),
            'color' => $c->color ?? '',
            'city' => $c->city ?? '',
            'hero' => MediaStorage::publicUrl($c->hero ?? null),
            'segment' => $c->segment ?? 'mass',
            'seller' => $c->seller,
            'ownerPhone' => $c->owner_phone ?? '',
            'clientName' => $c->client_name ?? '',
            'clientPhone' => $c->client_phone ?? '',
            'clientEmail' => $c->client_email ?? '',
            'washPhotos' => $washUrls,
            'washPhoto' => $washUrls[0] ?? '',
            'createdAt' => optional($c->created_at)->toISOString(),
            'updatedAt' => optional($c->updated_at)->toISOString(),
        ];
    }

    /**
     * Авто для сервиса: контакты — только его собственного клиента. Аккаунт владельца виден, если владелец подключён
     * к сервису (домашний кабинет) или сам является этим клиентом.
     *
     * @param  DetailingClient|false|null  $client  текущий клиент авто; false — найти здесь
     */
    public static function carForDetailing(Car $car, Detailing $detailing, DetailingClient|false|null $client = false): array
    {
        if ($client === false) {
            $client = ServiceClients::currentLink($detailing->id, $car->id)?->client;
        }
        $data = array_diff_key(self::car($car), array_flip(['clientName', 'clientPhone', 'clientEmail']));
        if ($client) {
            $data += [
                'clientId' => (string) $client->id,
                'clientName' => $client->name,
                'clientPhone' => $client->phone,
                'clientEmail' => $client->email,
            ];
        }
        // Контакты аккаунта владельца сервис видит, только если владелец — его клиент (заявка, согласие, запись).
        $ownerIsKnown = $car->owner_id !== null && (int) $client?->owner_id === (int) $car->owner_id;
        if (! $ownerIsKnown) {
            $data = array_filter($data, static fn (string $key) => ! str_starts_with($key, 'owner'), ARRAY_FILTER_USE_KEY);
        }

        return $data;
    }

    /** Авто для его владельца: контакты, которые сервис записал о своём клиенте, могут принадлежать прежнему владельцу. */
    public static function carForOwner(Car $car): array
    {
        return array_diff_key(self::car($car), array_flip(['clientName', 'clientPhone', 'clientEmail', 'ownerPhone']));
    }

    public static function event(CarEvent $e, bool $includePrivateCrmFields = false): array
    {
        $e->loadMissing(['detailing']);
        $svc = $e->services ?? [];
        $ms = $e->maintenance_services ?? [];
        if (!is_array($svc)) {
            $svc = [];
        }
        if (!is_array($ms)) {
            $ms = [];
        }
        $isService = ($e->source ?? 'service') === 'service';

        $care = $e->care_tips ?? null;
        if (! is_array($care)) {
            $care = null;
        }
        $careTips = $care
            ? [
                'important' => (string) ($care['important'] ?? ''),
                'tips' => array_values(
                    array_map(
                        fn ($x) => (string) $x,
                        is_array($care['tips'] ?? null) ? $care['tips'] : [],
                    ),
                ),
            ]
            : null;

        $partnerName = trim((string) ($e->service_partner_name ?? ''));
        $partnerLogo = trim((string) ($e->service_partner_logo ?? ''));

        $workItems = $e->work_items ?? null;
        if (!is_array($workItems)) {
            $workItems = [];
        }
        $partsItems = $e->parts_items ?? null;
        if (!is_array($partsItems)) {
            $partsItems = [];
        }

        $payload = [
            'id' => (string) $e->id,
            'detailingId' => $e->detailing_id ? (string) $e->detailing_id : '',
            'carId' => (string) $e->car_id,
            'ownerId' => $e->owner_id ? (string) $e->owner_id : null,
            'source' => $e->source ?? 'service',
            'isDraft' => (bool) ($e->is_draft ?? false),
            'allowPublicPhotos' => (bool) ($e->allow_public_photos ?? true),
            'at' => optional($e->at)->toISOString(),
            'type' => $e->type ?? 'visit',
            'title' => $e->title ?? '',
            'orderNumber' => $e->order_number ?? '',
            'mileageKm' => (int) ($e->mileage_km ?? 0),
            'priceRub' => $e->price_rub !== null ? (int) $e->price_rub : null,
            'services' => $svc,
            'maintenanceServices' => $ms,
            'note' => $e->note ?? '',
            'reason' => $e->reason ?? '',
            'specialNotes' => $e->special_notes ?? '',
            'masterName' => $e->master_name ?? '',
            'workItems' => $workItems,
            'partsItems' => $partsItems,
            'warrantyText' => $e->warranty_text ?? '',
            'careTips' => $careTips,
            'createdAt' => optional($e->created_at)->toISOString(),
            'updatedAt' => optional($e->updated_at)->toISOString(),
            'detailingName' => $isService
                ? (string) ($e->detailing?->name ?? ($partnerName !== '' ? $partnerName : ''))
                : '',
            'detailingLogo' => $isService
                ? MediaStorage::publicUrl($e->detailing?->logo ?? ($partnerLogo !== '' ? $partnerLogo : null))
                : '',
            'detailingPhone' => $isService
                ? trim((string) ($e->detailing?->phone ?? ''))
                : '',
        ];

        if ($includePrivateCrmFields) {
            $payload['internalNote'] = $e->internal_note ?? '';
            $payload['nextContactAt'] = optional($e->next_contact_at)->toISOString();
        }

        return $payload;
    }

    public static function doc(CarDoc $d): array
    {
        return [
            'id' => (string) $d->id,
            'detailingId' => $d->detailing_id ? (string) $d->detailing_id : '',
            'carId' => (string) $d->car_id,
            'ownerId' => $d->owner_id ? (string) $d->owner_id : null,
            'source' => $d->source ?? 'service',
            'title' => $d->title ?? 'Файл',
            'kind' => $d->kind ?? 'photo',
            'url' => MediaStorage::publicUrl($d->url ?? null),
            'eventId' => $d->event_id ? (string) $d->event_id : null,
            'createdAt' => optional($d->created_at)->toISOString(),
        ];
    }

    public static function claim(\App\Models\CarClaim $c): array
    {
        $c->loadMissing('owner');
        $ow = $c->owner;

        return [
            'id' => (string) $c->id,
            'carId' => (string) $c->car_id,
            'ownerId' => (string) $c->owner_id,
            'detailingId' => (string) $c->detailing_id,
            'ownerEmail' => $ow?->email ?? '',
            'ownerName' => trim((string) ($ow?->name ?? '')),
            'ownerAccountPhone' => trim((string) ($ow?->phone ?? '')),
            'ownerGarageCity' => trim((string) ($ow?->garage_city ?? '')),
            'ownerGarageSlug' => trim((string) ($ow?->garage_slug ?? '')),
            'ownerGarageAvatar' => MediaStorage::publicUrl($ow?->garage_avatar ?? null),
            'status' => $c->status,
            'direction' => (string) ($c->direction ?? 'owner_to_detailing'),
            'evidence' => $c->evidence ?? [],
            'createdAt' => optional($c->created_at)->toISOString(),
            'reviewedAt' => optional($c->reviewed_at)->toISOString(),
        ];
    }
}
