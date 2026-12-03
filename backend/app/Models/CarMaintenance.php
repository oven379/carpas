<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CarMaintenance extends Model
{
    protected $table = 'car_maintenance';

    protected $guarded = ['id'];

    protected $casts = [
        'completed_at' => 'datetime',
        'completed_mileage_km' => 'integer',
        'interval_months' => 'integer',
        'interval_days' => 'integer',
        'interval_km' => 'integer',
        'reminder_percent' => 'integer',
    ];

    public function car(): BelongsTo
    {
        return $this->belongsTo(Car::class);
    }
}
