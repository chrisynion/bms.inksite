<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderAuditLog extends Model
{
    public const UPDATED_AT = null;

    public const ACTIONS = [
        'created' => 'Created',
        'updated' => 'Updated',
        'cancelled' => 'Cancelled',
        'deleted' => 'Deleted',
        'restored' => 'Restored',
        'invoice_created' => 'Invoice Created',
        'invoice_updated' => 'Invoice Updated',
        'invoice_deleted' => 'Invoice Deleted',
        'payment_added' => 'Payment Added',
        'payment_deleted' => 'Payment Deleted',
    ];

    protected $fillable = [
        'order_id',
        'order_number',
        'customer_name',
        'user_id',
        'actor_name',
        'actor_role',
        'action',
        'summary',
        'reason',
        'changes',
        'snapshot',
        'ip_address',
        'created_at',
    ];

    protected $casts = [
        'changes' => 'array',
        'snapshot' => 'array',
        'created_at' => 'datetime',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class)->withTrashed();
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Serialize an explicit DTO array for Admin-only Inertia props.
     */
    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'order_id' => $this->order_id,
            'order_number' => $this->order_number,
            'order_deleted' => $this->relationLoaded('order') ? (bool) $this->order?->trashed() : false,
            'customer_name' => $this->customer_name,
            'user_id' => $this->user_id,
            'actor_name' => $this->actor_name,
            'actor_role' => $this->actor_role,
            'action' => $this->action,
            'action_label' => self::ACTIONS[$this->action] ?? ucfirst(str_replace('_', ' ', (string) $this->action)),
            'summary' => $this->summary,
            'reason' => $this->reason,
            'changes' => $this->changes ?? [],
            'snapshot' => $this->snapshot,
            'ip_address' => $this->ip_address,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
