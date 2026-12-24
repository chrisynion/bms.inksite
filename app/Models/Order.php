<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class Order extends Model
{
    use SoftDeletes;

    public const INVENTORY_DEDUCTION_STATUSES = ['in_progress', 'ready', 'completed'];

    public const DISCOUNT_TYPES = ['fixed', 'percent'];

    public const LOCKED_STATUSES = ['completed', 'cancelled'];

    public const LOCKED_PAYMENT_STATUSES = ['paid'];

    protected $guarded = [];

    protected $casts = [
        'tags' => 'array',
        'order_date' => 'date',
        'fully_paid_at' => 'datetime',
        'payment_date' => 'date',
        'inventory_deducted' => 'boolean',
        'inventory_deductions' => 'array',
    ];

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'assigned_to')->withTrashed();
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function invoice()
    {
        return $this->hasOne(Invoice::class);
    }

    public function payments()
    {
        return $this->hasMany(OrderPayment::class);
    }

    public function materialWastes()
    {
        return $this->hasMany(MaterialWaste::class)->orderByDesc('waste_date')->orderByDesc('id');
    }

    public function createdBy()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updatedBy()
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function deletedBy()
    {
        return $this->belongsTo(User::class, 'deleted_by');
    }

    public function auditLogs()
    {
        return $this->hasMany(OrderAuditLog::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    /**
     * Determine whether this order is locked against modifications by non-admin staff.
     */
    public function isLockedForStaff(): bool
    {
        return $this->trashed()
            || in_array($this->status, self::LOCKED_STATUSES, true)
            || in_array($this->payment_status, self::LOCKED_PAYMENT_STATUSES, true);
    }

    /**
     * Return a human-readable explanation when an order is locked for non-admin staff.
     */
    public function getStaffLockReason(): ?string
    {
        if ($this->trashed()) {
            return 'This order has been deleted and archived. Only an administrator can restore or review it.';
        }

        if ($this->status === 'completed') {
            return 'This order is marked as completed and is locked. Please ask an administrator to make any changes.';
        }

        if ($this->status === 'cancelled') {
            return 'This order is cancelled and is locked. Please ask an administrator to make any changes.';
        }

        if ($this->payment_status === 'paid') {
            return 'This order is fully paid and is locked. Please ask an administrator to make any changes.';
        }

        return null;
    }

    /**
     * Calculate the monetary discount amount for a given base amount.
     */
    public static function calculateDiscountAmount(float $baseAmount, string $discountType = 'fixed', float $discountValue = 0.0): float
    {
        $normalizedBase = round(max(0.0, $baseAmount), 2);
        $normalizedValue = round(max(0.0, $discountValue), 2);
        $type = in_array($discountType, self::DISCOUNT_TYPES, true) ? $discountType : 'fixed';

        if ($normalizedBase <= 0.0 || $normalizedValue <= 0.0) {
            return 0.0;
        }

        if ($type === 'percent') {
            return round($normalizedBase * (min(100.0, $normalizedValue) / 100), 2);
        }

        return round(min($normalizedValue, $normalizedBase), 2);
    }

    /**
     * Deduct inventory based on services in the order.
     */
    public function deductInventory(): void
    {
        $this->syncInventory();
    }

    /**
     * Reconcile inventory deductions for this order.
     * When the order was already deducted, only items in $syncItemIds are re-synced.
     */
    public function syncInventory(array $syncItemIds = []): void
    {
        DB::transaction(function () use ($syncItemIds) {
            if (! in_array($this->status, self::INVENTORY_DEDUCTION_STATUSES, true)) {
                $this->restoreRecordedDeductions();
                $this->update([
                    'inventory_deducted' => false,
                    'inventory_deductions' => [],
                ]);

                return;
            }

            $wasDeducted = (bool) $this->inventory_deducted;
            $this->load('items.service.inventoryItems');

            foreach ($this->items as $item) {
                if (! $wasDeducted || in_array($item->id, $syncItemIds, true)) {
                    $item->syncInventory();
                }
            }

            if (! $wasDeducted) {
                $this->update([
                    'inventory_deducted' => true,
                ]);
            }
        });
    }

    /**
     * Restore any previously recorded inventory deductions for this order.
     * Logged material waste is intentionally preserved on cancellation or re-sync.
     */
    public function restoreInventory(): void
    {
        DB::transaction(function () {
            $this->restoreRecordedDeductions();

            $this->update([
                'inventory_deducted' => false,
                'inventory_deductions' => [],
            ]);
        });
    }

    private function restoreRecordedDeductions(): void
    {
        $this->load('items');
        foreach ($this->items as $item) {
            $item->restoreInventory();
        }

        // Legacy fallback: restore order-level deductions if any exist
        $previousDeductions = $this->inventory_deductions ?? [];
        if (empty($previousDeductions)) {
            return;
        }

        $itemsById = InventoryItem::whereIn('id', array_keys($previousDeductions))
            ->get()
            ->keyBy('id');

        foreach ($previousDeductions as $inventoryItemId => $amount) {
            if (isset($itemsById[$inventoryItemId]) && $amount > 0) {
                $itemsById[$inventoryItemId]->increment('stock', $amount);
            }
        }
    }
}
