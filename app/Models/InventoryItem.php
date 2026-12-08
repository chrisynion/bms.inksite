<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InventoryItem extends Model
{
    protected $fillable = [
        'name',
        'type',
        'color',
        'finish',
        'thickness',
        'width',
        'length',
        'price',
        'purchase_price',
        'roll_width',
        'roll_width_unit',
        'roll_length',
        'roll_length_unit',
        'price_sqft',
        'price_sqin',
        'price_sqm',
        'price_sqcm',
        'stock',
        'location',
        'form',
    ];

    /**
     * Normalize decimal stock values so whole numbers return as int and fractional stock returns as float.
     */
    protected function stock(): Attribute
    {
        return Attribute::make(
            get: function ($value): int|float {
                $rounded = round((float) $value, 2);

                return fmod($rounded, 1.0) === 0.0 ? (int) $rounded : $rounded;
            },
        );
    }

    /**
     * Resolve the unit cost for deducting/valuing this material.
     * For Roll materials, avoid purchase_price since that represents the full roll.
     */
    public function resolveUnitCost(): float
    {
        if (strtolower((string) $this->form) === 'roll') {
            $cost = (float) $this->price_sqft > 0
                ? (float) $this->price_sqft
                : (float) ($this->price ?? 0);
        } else {
            $cost = (float) ($this->price ?? 0) > 0
                ? (float) $this->price
                : (float) ($this->purchase_price ?? 0);
        }

        return round(max(0.0, $cost), 4);
    }

    public function materialWastes(): HasMany
    {
        return $this->hasMany(MaterialWaste::class);
    }
}
