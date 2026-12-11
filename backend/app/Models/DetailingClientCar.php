<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Авто клиента сервиса: текущее или бывшее. Поля авто — снимок, он остаётся, когда карточка недоступна. */
class DetailingClientCar extends Model
{
    public const CURRENT = 'current';

    public const FORMER = 'former';

    /** Владелец убрал авто из гаража. */
    public const ENDED_REMOVED = 'removed';

    /** Сервис ответил, что новый владелец — не его клиент. */
    public const ENDED_OTHER_OWNER = 'other_owner';

    /** Сервис сам сменил клиента или убрал авто из кабинета. */
    public const ENDED_BY_SERVICE = 'service';

    protected $guarded = ['id'];

    protected $casts = ['ended_at' => 'datetime', 'year' => 'integer'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(DetailingClient::class, 'detailing_client_id');
    }

    public function scopeCurrent(Builder $query): Builder
    {
        return $query->where('status', self::CURRENT);
    }

    public function end(string $reason): void
    {
        $this->update([
            'status' => self::FORMER,
            'ended_at' => now(),
            'ended_reason' => $reason,
            'question_owner_id' => null,
        ]);
    }
}
