<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CarWishlistItem extends Model
{
    protected $fillable = ['title', 'zone', 'note'];

    protected $casts = ['completed_at' => 'datetime'];
}
