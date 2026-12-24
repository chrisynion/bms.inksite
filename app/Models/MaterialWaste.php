<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class MaterialWaste extends Model
{
    public const REASONS = [
        'misprint' => 'Misprint / Color Error',
        'cutting_error' => 'Cutting / Alignment Error',
        'machine_fault' => 'Machine / Printhead Fault',
        'material_defect' => 'Material Defect',
        'trim_offcut' => 'Trim / Unusable Offcut',
        'cancelled_mid_production' => 'Cancelled Mid-Production',
        'storage_damage' => 'Handling / Storage Damage',
        'other' => 'Other',
    ];

    protected $fillable = [
        'order_id',
        'order_item_id',
        'inventory_item_id',
        'inventory_item_name',
        'material_form',
        'quantity',
        'width',
        'height',
        'deducted_amount',
        'unit_cost',
        'total_cost',
        'reason',
        'employee_id',
        'logged_by',
        'waste_date',
        'notes',
    ];

    protected $casts = [
        'waste_date' => 'date',
        'quantity' => 'float',
        'width' => 'float',
        'height' => 'float',
        'deducted_amount' => 'float',
        'unit_cost' => 'float',
        'total_cost' => 'float',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class)->withTrashed();
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }

    public function inventoryItem(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class)->withTrashed();
    }

    public function logger(): BelongsTo
    {
        return $this->belongsTo(User::class, 'logged_by');
    }

    /**
     * Calculate stock deduction amount and cost snapshot for a wasted material entry.
     *
     * @return array{deducted_amount: float, unit_cost: float, total_cost: float, width: float|null, height: float|null}
     */
    public static function calculateDeduction(
        InventoryItem $item,
        float $quantity,
        ?float $width = null,
        ?float $height = null
    ): array {
        $isRoll = strtolower((string) $item->form) === 'roll';

        if ($isRoll && $width !== null && $width > 0 && $height !== null && $height > 0) {
            $deductedAmount = round($width * $height * $quantity, 2);
            $storedWidth = round($width, 2);
            $storedHeight = round($height, 2);
        } else {
            $deductedAmount = round($quantity, 2);
            $storedWidth = null;
            $storedHeight = null;
        }

        $unitCost = $item->resolveUnitCost();
        $totalCost = round($deductedAmount * $unitCost, 2);

        return [
            'deducted_amount' => $deductedAmount,
            'unit_cost' => $unitCost,
            'total_cost' => $totalCost,
            'width' => $storedWidth,
            'height' => $storedHeight,
        ];
    }

    /**
     * Record a material waste entry and immediately decrement inventory stock in a transaction.
     */
    public static function recordWaste(array $data, User $actor): self
    {
        return DB::transaction(function () use ($data, $actor): self {
            $item = InventoryItem::lockForUpdate()->findOrFail($data['inventory_item_id']);

            $width = isset($data['width']) && $data['width'] !== '' ? (float) $data['width'] : null;
            $height = isset($data['height']) && $data['height'] !== '' ? (float) $data['height'] : null;
            $quantity = (float) $data['quantity'];

            $calc = self::calculateDeduction($item, $quantity, $width, $height);

            $waste = self::create([
                'order_id' => $data['order_id'] ?? null,
                'order_item_id' => $data['order_item_id'] ?? null,
                'inventory_item_id' => $item->id,
                'inventory_item_name' => $item->name,
                'material_form' => $item->form,
                'quantity' => round($quantity, 2),
                'width' => $calc['width'],
                'height' => $calc['height'],
                'deducted_amount' => $calc['deducted_amount'],
                'unit_cost' => $calc['unit_cost'],
                'total_cost' => $calc['total_cost'],
                'reason' => $data['reason'],
                'employee_id' => $data['employee_id'] ?? null,
                'logged_by' => $actor->id,
                'waste_date' => $data['waste_date'] ?? now()->toDateString(),
                'notes' => $data['notes'] ?? null,
            ]);

            $item->decrement('stock', $calc['deducted_amount']);

            return $waste;
        });
    }

    /**
     * Delete this waste entry and restore its deducted stock back to inventory.
     */
    public function deleteAndRestoreStock(): void
    {
        DB::transaction(function (): void {
            if ($this->inventory_item_id && $this->deducted_amount > 0) {
                $item = InventoryItem::lockForUpdate()->find($this->inventory_item_id);
                if ($item) {
                    $item->increment('stock', $this->deducted_amount);
                }
            }

            $this->delete();
        });
    }

    /**
     * Serialize an explicit DTO array for Inertia props without leaking raw models or sensitive costs.
     */
    public function toFrontendArray(bool $includeCosts = false): array
    {
        return [
            'id' => $this->id,
            'order_id' => $this->order_id,
            'order_number' => $this->relationLoaded('order') ? $this->order?->order_number : null,
            'order_deleted' => $this->relationLoaded('order') ? (bool) $this->order?->trashed() : false,
            'order_item_id' => $this->order_item_id,
            'inventory_item_id' => $this->inventory_item_id,
            'inventory_item_name' => $this->inventory_item_name,
            'material_form' => $this->material_form,
            'quantity' => (float) $this->quantity,
            'width' => $this->width !== null ? (float) $this->width : null,
            'height' => $this->height !== null ? (float) $this->height : null,
            'deducted_amount' => (float) $this->deducted_amount,
            'unit_cost' => $includeCosts ? (float) $this->unit_cost : null,
            'total_cost' => $includeCosts ? (float) $this->total_cost : null,
            'reason' => $this->reason,
            'reason_label' => self::REASONS[$this->reason] ?? $this->reason,
            'employee_id' => $this->employee_id,
            'employee_name' => $this->relationLoaded('employee') ? $this->employee?->name : null,
            'logged_by_name' => $this->relationLoaded('logger') ? $this->logger?->name : null,
            'waste_date' => $this->waste_date?->toDateString(),
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
