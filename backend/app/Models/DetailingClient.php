<?php

namespace App\Models;

use App\Http\Support\AccountPhoneUniqueness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Клиент одного сервиса. Не зависит от того, что владелец делает с авто. */
class DetailingClient extends Model
{
    protected $fillable = ['detailing_id', 'owner_id', 'name', 'phone', 'email', 'note', 'discount_percent'];

    protected $casts = ['discount_percent' => 'integer'];

    protected static function booted(): void
    {
        static::saving(static function (DetailingClient $client) {
            $client->phone_key = AccountPhoneUniqueness::comparableDigitsRu($client->phone);
        });
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(Owner::class, 'owner_id');
    }

    public function cars(): HasMany
    {
        return $this->hasMany(DetailingClientCar::class, 'detailing_client_id');
    }

    public function hasContacts(): bool
    {
        return trim($this->name.$this->phone.$this->email) !== '';
    }
}
