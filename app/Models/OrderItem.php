<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OrderItem extends Model
{
    protected $guarded = [];

    protected $casts = [
        'inventory_deductions' => 'array',
    ];

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function service()
    {
        return $this->belongsTo(Service::class)->withTrashed();
    }

    public function selectedInventoryItem()
    {
        return $this->belongsTo(InventoryItem::class, 'selected_inventory_item_id');
    }

    /**
     * Calculate gross, discount, and net totals for a single order line item.
     */
    public static function calculatePricing(
        float $quantity,
        float $unitPrice,
        ?float $width = null,
        ?float $height = null,
        string $discountType = 'fixed',
        float $discountValue = 0.0
    ): array {
        $w = ($width !== null && $width > 0) ? (float) $width : 1.0;
        $h = ($height !== null && $height > 0) ? (float) $height : 1.0;
        $grossTotal = round($w * $h * $quantity * $unitPrice, 2);
        $normalizedType = in_array($discountType, Order::DISCOUNT_TYPES, true) ? $discountType : 'fixed';
        $normalizedValue = round(max(0.0, $discountValue), 2);
        $discountAmount = Order::calculateDiscountAmount($grossTotal, $normalizedType, $normalizedValue);
        $totalPrice = round(max(0.0, $grossTotal - $discountAmount), 2);

        return [
            'gross_total' => $grossTotal,
            'discount_type' => $normalizedType,
            'discount_value' => $normalizedValue,
            'discount_amount' => $discountAmount,
            'total_price' => $totalPrice,
        ];
    }

    /**
     * Restore any previously recorded inventory deductions for this line item.
     */
    public function restoreInventory(): void
    {
        $previousDeductions = $this->inventory_deductions ?? [];
        if (! empty($previousDeductions)) {
            $itemsById = InventoryItem::whereIn('id', array_keys($previousDeductions))
                ->get()
                ->keyBy('id');

            foreach ($previousDeductions as $inventoryItemId => $amount) {
                if (isset($itemsById[$inventoryItemId]) && $amount > 0) {
                    $itemsById[$inventoryItemId]->increment('stock', $amount);
                }
            }
        }

        if ($this->inventory_deductions !== null) {
            $this->update(['inventory_deductions' => null]);
        }
    }

    /**
     * Restore previous deductions for this item and deduct current service materials.
     */
    public function syncInventory(): void
    {
        $this->restoreInventory();
        $this->load('service.inventoryItems');

        $newDeductions = [];
        $selectedMaterialId = $this->selected_inventory_item_id ? (int) $this->selected_inventory_item_id : null;
        if ($this->service) {
            foreach ($this->service->inventoryItems as $material) {
                $isSelectable = (bool) ($material->pivot->is_selectable ?? false);
                if ($isSelectable && ($selectedMaterialId === null || (int) $material->id !== $selectedMaterialId)) {
                    continue;
                }

                $multiplier = $this->quantity;

                // If the material is a Roll and the order item has dimensions, deduct by Area
                if (strtolower((string) $material->form) === 'roll' && $this->width && $this->height) {
                    $multiplier = $this->width * $this->height * $this->quantity;
                }

                $deductAmount = $material->pivot->quantity * $multiplier;
                if ($deductAmount > 0) {
                    $newDeductions[$material->id] = ($newDeductions[$material->id] ?? 0) + $deductAmount;
                }
            }
        }

        if (! empty($newDeductions)) {
            $itemsById = InventoryItem::whereIn('id', array_keys($newDeductions))
                ->get()
                ->keyBy('id');

            foreach ($newDeductions as $inventoryItemId => $amount) {
                if (isset($itemsById[$inventoryItemId])) {
                    $itemsById[$inventoryItemId]->decrement('stock', $amount);
                }
            }
        }

        $this->update(['inventory_deductions' => $newDeductions]);
    }
}
