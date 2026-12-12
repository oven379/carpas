<?php

namespace App\Models;

use App\Http\Support\MediaStorage;
use App\Http\Support\PendingOwnerPool;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Car extends Model
{
    use HasFactory;

    protected $fillable = [
        'detailing_id',
        'owner_id',
        'pending_owner_email',
        'vin',
        'plate',
        'plate_region',
        'make',
        'model',
        'year',
        'mileage_km',
        'manual_mileage_km',
        'price_rub',
        'color',
        'city',
        'hero',
        'segment',
        'seller',
        'owner_phone',
        'client_name',
        'client_phone',
        'client_email',
        'wash_photos',
    ];

    protected $casts = [
        'year' => 'integer',
        'mileage_km' => 'integer',
        'manual_mileage_km' => 'integer',
        'price_rub' => 'integer',
        'seller' => 'array',
        'wash_photos' => 'array',
    ];

    public function detailing(): BelongsTo
    {
        return $this->belongsTo(Detailing::class, 'detailing_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(Owner::class, 'owner_id');
    }

    public function detailingsWithCabinetLink(): BelongsToMany
    {
        return $this->belongsToMany(Detailing::class, 'detailing_cabinet_cars');
    }

    /** Машина, с которой работал хотя бы один сервис: в кабинете или с визитами. */
    public function scopeWithServices(Builder $query): Builder
    {
        return $query->where(fn (Builder $q) => $q
            ->whereHas('detailingsWithCabinetLink')
            ->orWhereHas('events', fn (Builder $e) => $e->where('source', 'service')->whereNotNull('detailing_id')));
    }

    /** Машина только в гараже владельца: ни один сервис с ней не работал. */
    public function scopePersonalOnly(Builder $query): Builder
    {
        return $query->whereNotNull('owner_id')
            ->whereDoesntHave('detailingsWithCabinetLink')
            ->whereDoesntHave('events', fn (Builder $e) => $e->where('source', 'service')->whereNotNull('detailing_id'));
    }

    public function events(): HasMany
    {
        return $this->hasMany(CarEvent::class, 'car_id');
    }

    public function docs(): HasMany
    {
        return $this->hasMany(CarDoc::class, 'car_id');
    }

    protected static function booted(): void
    {
        // Пробег при создании карточки — ручной ввод.
        static::creating(function (Car $car) {
            $car->manual_mileage_km ??= (int) $car->mileage_km;
        });
        // cars.detailing_id больше не «домашний сервис»: все сервисы равны. Указанный в поле сервис
        // получает карточку в кабинет (was_home — «завёл карточку», нужен только переносу клиентов CRM).
        // В поле остаётся только служебный пул ожидания владельца.
        static::saved(function (Car $car) {
            $detailingId = (int) $car->detailing_id;
            if ($detailingId === 0 || Detailing::query()->whereKey($detailingId)->value('email') === PendingOwnerPool::DETAILING_EMAIL) {
                return;
            }
            $car->detailingsWithCabinetLink()->syncWithoutDetaching([$detailingId => ['was_home' => true]]);
            // Прямым запросом: внутри saved сравнение с original ещё не обновлено и save() может ничего не записать.
            static::query()->whereKey($car->id)->update(['detailing_id' => null]);
            $car->detailing_id = null;
        });
        static::deleting(function (Car $car) {
            MediaStorage::deleteCarMediaDirectory((int) $car->id);
        });
    }
}
