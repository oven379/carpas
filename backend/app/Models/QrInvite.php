<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QrInvite extends Model
{
    public const KIND_OWNER_CAR = 'owner_car';

    public const KIND_SERVICE_CLIENT = 'service_client';

    /** Код владельца живёт недолго: его показывают сервису прямо на месте. */
    public const OWNER_CAR_TTL_MINUTES = 15;

    /** Код сервиса для клиента можно отсканировать позже, например дома. */
    public const SERVICE_CLIENT_TTL_DAYS = 30;

    protected $fillable = ['token', 'kind', 'car_id', 'owner_id', 'detailing_id', 'detailing_client_id', 'expires_at', 'used_at'];

    protected $casts = ['expires_at' => 'datetime', 'used_at' => 'datetime'];

    public function car(): BelongsTo
    {
        return $this->belongsTo(Car::class);
    }

    public function detailing(): BelongsTo
    {
        return $this->belongsTo(Detailing::class);
    }

    public function status(): string
    {
        if ($this->used_at !== null) {
            return 'used';
        }

        return $this->expires_at->isPast() ? 'expired' : 'active';
    }
}
