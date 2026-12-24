<?php

namespace App\Services;

use App\Models\Order;
use App\Models\OrderAuditLog;
use App\Models\User;
use Illuminate\Http\Request;

class OrderAuditService
{
    private const FLOAT_EPSILON = 0.005;

    private const SCALAR_LABELS = [
        'customer_name' => 'Customer',
        'employee_name' => 'Assigned Employee',
        'order_date' => 'Order Date',
        'status' => 'Order Status',
        'payment_status' => 'Payment Status',
        'order_total' => 'Order Total',
        'discount_type' => 'Order Discount Type',
        'discount_value' => 'Order Discount Value',
        'discount_amount' => 'Order Discount Amount',
        'payment_amount' => 'Paid Amount',
        'order_notes' => 'Order Notes',
    ];

    private const NUMERIC_FIELDS = [
        'order_total',
        'discount_value',
        'discount_amount',
        'payment_amount',
    ];

    /**
     * Capture a normalized snapshot of an order's current state for auditing and diffs.
     */
    public function captureState(Order $order): array
    {
        $order->load([
            'customer:id,name',
            'employee:id,name',
            'items' => fn ($q) => $q->orderBy('id')->with([
                'service:id,name',
                'selectedInventoryItem:id,name',
            ]),
            'payments' => fn ($q) => $q->orderBy('id'),
            'invoice:id,order_id,invoice_number,status,total_amount',
        ]);

        return [
            'order_number' => (string) $order->order_number,
            'customer_name' => $order->customer?->name,
            'employee_name' => $order->employee?->name,
            'order_date' => $order->order_date?->toDateString(),
            'status' => (string) $order->status,
            'payment_status' => (string) $order->payment_status,
            'order_total' => round((float) ($order->order_total ?? 0), 2),
            'discount_type' => (string) ($order->discount_type ?: 'fixed'),
            'discount_value' => round((float) ($order->discount_value ?? 0), 2),
            'discount_amount' => round((float) ($order->discount_amount ?? 0), 2),
            'payment_amount' => round((float) ($order->payment_amount ?? 0), 2),
            'order_notes' => $order->order_notes !== null && trim((string) $order->order_notes) !== ''
                ? trim((string) $order->order_notes)
                : null,
            'items' => $order->items->map(fn ($item) => [
                'id' => (int) $item->id,
                'service_name' => $item->service?->name,
                'selected_material_name' => $item->selectedInventoryItem?->name,
                'description' => (string) ($item->description ?? ''),
                'quantity' => round((float) ($item->quantity ?? 0), 2),
                'width' => $item->width !== null && (float) $item->width > 0 ? round((float) $item->width, 2) : null,
                'height' => $item->height !== null && (float) $item->height > 0 ? round((float) $item->height, 2) : null,
                'unit_price' => round((float) ($item->unit_price ?? 0), 2),
                'discount_type' => (string) ($item->discount_type ?: 'fixed'),
                'discount_value' => round((float) ($item->discount_value ?? 0), 2),
                'discount_amount' => round((float) ($item->discount_amount ?? 0), 2),
                'total_price' => round((float) ($item->total_price ?? 0), 2),
            ])->values()->all(),
            'payments' => $order->payments->map(fn ($payment) => [
                'id' => (int) $payment->id,
                'payment_mode' => (string) ($payment->payment_mode ?? ''),
                'amount' => round((float) ($payment->amount ?? 0), 2),
                'reference_number' => $payment->reference_number !== null && trim((string) $payment->reference_number) !== ''
                    ? trim((string) $payment->reference_number)
                    : null,
                'payment_date' => $payment->payment_date?->toDateString(),
            ])->values()->all(),
            'invoice' => $order->invoice ? [
                'id' => (int) $order->invoice->id,
                'invoice_number' => (string) $order->invoice->invoice_number,
                'status' => (string) $order->invoice->status,
                'total_amount' => round((float) ($order->invoice->total_amount ?? 0), 2),
            ] : null,
        ];
    }

    /**
     * Compute structured field/item/payment diffs and a concise human-readable summary.
     *
     * @return array{changes: array<int, array<string, mixed>>, summary: string}
     */
    public function diffStates(array $before, array $after): array
    {
        $changes = [];
        $summaryParts = [];

        foreach (self::SCALAR_LABELS as $field => $label) {
            $oldVal = $before[$field] ?? null;
            $newVal = $after[$field] ?? null;

            if (in_array($field, self::NUMERIC_FIELDS, true)) {
                $oldNum = round((float) ($oldVal ?? 0), 2);
                $newNum = round((float) ($newVal ?? 0), 2);
                if (abs($oldNum - $newNum) < self::FLOAT_EPSILON) {
                    continue;
                }

                $changes[] = [
                    'field' => $field,
                    'label' => $label,
                    'before' => $oldNum,
                    'after' => $newNum,
                ];

                if ($field === 'order_total') {
                    $summaryParts[] = 'Total '.$this->formatMoney($oldNum).' → '.$this->formatMoney($newNum);
                } elseif ($field === 'discount_amount') {
                    $summaryParts[] = 'Discount '.$this->formatMoney($oldNum).' → '.$this->formatMoney($newNum);
                } elseif ($field === 'payment_amount') {
                    $summaryParts[] = 'Paid '.$this->formatMoney($oldNum).' → '.$this->formatMoney($newNum);
                }

                continue;
            }

            if ($oldVal === $newVal) {
                continue;
            }

            $changes[] = [
                'field' => $field,
                'label' => $label,
                'before' => $oldVal,
                'after' => $newVal,
            ];

            if ($field === 'status') {
                $summaryParts[] = 'Status '.($oldVal ?: '—').' → '.($newVal ?: '—');
            } elseif ($field === 'payment_status') {
                $summaryParts[] = 'Payment '.($oldVal ?: '—').' → '.($newVal ?: '—');
            } elseif (! in_array($field, ['discount_type', 'discount_value'], true)) {
                $summaryParts[] = $label.' updated';
            }
        }

        // Diff line items by ID
        $itemDiffs = $this->diffItems($before['items'] ?? [], $after['items'] ?? []);
        foreach ($itemDiffs as $diff) {
            $changes[] = $diff;
        }
        if (! empty($itemDiffs)) {
            $summaryParts[] = count($itemDiffs).' line item change(s)';
        }

        // Diff payments by ID
        $paymentDiffs = $this->diffPayments($before['payments'] ?? [], $after['payments'] ?? []);
        foreach ($paymentDiffs as $diff) {
            $changes[] = $diff;
        }
        if (! empty($paymentDiffs)) {
            $summaryParts[] = count($paymentDiffs).' payment change(s)';
        }

        $summary = ! empty($summaryParts)
            ? implode(' · ', array_slice($summaryParts, 0, 4))
            : 'Order updated';

        return [
            'changes' => $changes,
            'summary' => $summary,
        ];
    }

    public function logCreated(Order $order, ?User $actor, ?Request $request = null): OrderAuditLog
    {
        $snapshot = $this->captureState($order);
        $summary = sprintf(
            'Created order (%s · %s · %s)',
            $this->formatMoney((float) $snapshot['order_total']),
            $snapshot['status'],
            $snapshot['payment_status']
        );

        return $this->record($order, 'created', $summary, $actor, null, [], $snapshot, $request);
    }

    public function logUpdated(Order $order, array $before, array $after, ?User $actor, ?Request $request = null): ?OrderAuditLog
    {
        $diff = $this->diffStates($before, $after);
        if (empty($diff['changes'])) {
            return null;
        }

        $action = ($before['status'] ?? null) !== 'cancelled' && ($after['status'] ?? null) === 'cancelled'
            ? 'cancelled'
            : 'updated';

        $summary = $action === 'cancelled'
            ? 'Cancelled order (was '.($before['status'] ?? 'unknown').')'
            : $diff['summary'];

        return $this->record($order, $action, $summary, $actor, null, $diff['changes'], $after, $request);
    }

    public function logDeleted(Order $order, array $snapshot, ?User $actor, ?string $reason = null, ?Request $request = null): OrderAuditLog
    {
        $summary = sprintf(
            'Deleted & archived order (%s · %s · %s)',
            $this->formatMoney((float) ($snapshot['order_total'] ?? 0)),
            $snapshot['status'] ?? 'unknown',
            $snapshot['payment_status'] ?? 'unknown'
        );

        return $this->record($order, 'deleted', $summary, $actor, $reason, [], $snapshot, $request);
    }

    public function logRestored(Order $order, array $snapshot, ?User $actor, ?Request $request = null): OrderAuditLog
    {
        $summary = sprintf(
            'Restored archived order (%s · %s · %s)',
            $this->formatMoney((float) ($snapshot['order_total'] ?? 0)),
            $snapshot['status'] ?? 'unknown',
            $snapshot['payment_status'] ?? 'unknown'
        );

        return $this->record($order, 'restored', $summary, $actor, null, [], $snapshot, $request);
    }

    public function logInvoiceEvent(
        Order $order,
        string $action,
        string $summary,
        ?User $actor,
        ?array $changes = null,
        ?Request $request = null
    ): OrderAuditLog {
        return $this->record($order, $action, $summary, $actor, null, $changes ?? [], null, $request);
    }

    public function logPaymentEvent(
        Order $order,
        string $action,
        string $summary,
        ?User $actor,
        ?array $changes = null,
        ?Request $request = null
    ): OrderAuditLog {
        return $this->record($order, $action, $summary, $actor, null, $changes ?? [], null, $request);
    }

    private function record(
        Order $order,
        string $action,
        string $summary,
        ?User $actor,
        ?string $reason,
        array $changes,
        ?array $snapshot,
        ?Request $request
    ): OrderAuditLog {
        $customerName = $snapshot['customer_name'] ?? null;
        if ($customerName === null && $order->relationLoaded('customer')) {
            $customerName = $order->customer?->name;
        } elseif ($customerName === null && $order->customer_id) {
            $customerName = $order->customer()->value('name');
        }

        $trimmedReason = $reason !== null && trim($reason) !== '' ? trim($reason) : null;

        return OrderAuditLog::create([
            'order_id' => $order->id,
            'order_number' => (string) $order->order_number,
            'customer_name' => $customerName,
            'user_id' => $actor?->id,
            'actor_name' => $actor?->name ?? 'System',
            'actor_role' => $actor?->role ?? 'system',
            'action' => $action,
            'summary' => mb_substr($summary, 0, 255),
            'reason' => $trimmedReason,
            'changes' => ! empty($changes) ? $changes : null,
            'snapshot' => $snapshot,
            'ip_address' => $request?->ip(),
            'created_at' => now(),
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function diffItems(array $beforeItems, array $afterItems): array
    {
        $diffs = [];
        $beforeById = collect($beforeItems)->keyBy('id');
        $afterById = collect($afterItems)->keyBy('id');

        foreach ($beforeById as $id => $oldItem) {
            if (! $afterById->has($id)) {
                $diffs[] = [
                    'field' => 'item_removed',
                    'label' => 'Item Removed',
                    'before' => $this->formatItemSummary($oldItem),
                    'after' => null,
                ];

                continue;
            }

            $newItem = $afterById->get($id);
            $itemChanged = false;
            $itemFields = [
                'service_name',
                'selected_material_name',
                'description',
                'discount_type',
            ];
            foreach ($itemFields as $f) {
                if (($oldItem[$f] ?? null) !== ($newItem[$f] ?? null)) {
                    $itemChanged = true;
                    break;
                }
            }

            if (! $itemChanged) {
                foreach (['quantity', 'width', 'height', 'unit_price', 'discount_value', 'discount_amount', 'total_price'] as $f) {
                    if (abs((float) ($oldItem[$f] ?? 0) - (float) ($newItem[$f] ?? 0)) >= self::FLOAT_EPSILON) {
                        $itemChanged = true;
                        break;
                    }
                }
            }

            if ($itemChanged) {
                $diffs[] = [
                    'field' => 'item_updated',
                    'label' => 'Item Modified',
                    'before' => $this->formatItemSummary($oldItem),
                    'after' => $this->formatItemSummary($newItem),
                ];
            }
        }

        foreach ($afterById as $id => $newItem) {
            if (! $beforeById->has($id)) {
                $diffs[] = [
                    'field' => 'item_added',
                    'label' => 'Item Added',
                    'before' => null,
                    'after' => $this->formatItemSummary($newItem),
                ];
            }
        }

        return $diffs;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function diffPayments(array $beforePayments, array $afterPayments): array
    {
        $diffs = [];
        $beforeById = collect($beforePayments)->keyBy('id');
        $afterById = collect($afterPayments)->keyBy('id');

        foreach ($beforeById as $id => $oldPayment) {
            if (! $afterById->has($id)) {
                $diffs[] = [
                    'field' => 'payment_removed',
                    'label' => 'Payment Removed',
                    'before' => $this->formatPaymentSummary($oldPayment),
                    'after' => null,
                ];

                continue;
            }

            $newPayment = $afterById->get($id);
            $changed = ($oldPayment['payment_mode'] ?? null) !== ($newPayment['payment_mode'] ?? null)
                || ($oldPayment['reference_number'] ?? null) !== ($newPayment['reference_number'] ?? null)
                || ($oldPayment['payment_date'] ?? null) !== ($newPayment['payment_date'] ?? null)
                || abs((float) ($oldPayment['amount'] ?? 0) - (float) ($newPayment['amount'] ?? 0)) >= self::FLOAT_EPSILON;

            if ($changed) {
                $diffs[] = [
                    'field' => 'payment_updated',
                    'label' => 'Payment Modified',
                    'before' => $this->formatPaymentSummary($oldPayment),
                    'after' => $this->formatPaymentSummary($newPayment),
                ];
            }
        }

        foreach ($afterById as $id => $newPayment) {
            if (! $beforeById->has($id)) {
                $diffs[] = [
                    'field' => 'payment_added',
                    'label' => 'Payment Added',
                    'before' => null,
                    'after' => $this->formatPaymentSummary($newPayment),
                ];
            }
        }

        return $diffs;
    }

    private function formatItemSummary(array $item): string
    {
        $label = $item['description'] !== ''
            ? $item['description']
            : ($item['service_name'] ?? 'Custom Item');

        $parts = [$label, 'Qty '.rtrim(rtrim(number_format((float) ($item['quantity'] ?? 0), 2, '.', ''), '0'), '.')];

        if (! empty($item['width']) && ! empty($item['height'])) {
            $parts[] = $item['width'].'×'.$item['height'].' ft';
        }

        if (! empty($item['selected_material_name'])) {
            $parts[] = $item['selected_material_name'];
        }

        if ((float) ($item['discount_amount'] ?? 0) > 0) {
            $parts[] = 'Disc -'.$this->formatMoney((float) $item['discount_amount']);
        }

        $parts[] = $this->formatMoney((float) ($item['total_price'] ?? 0));

        return implode(' · ', $parts);
    }

    private function formatPaymentSummary(array $payment): string
    {
        $parts = [
            $payment['payment_mode'] ?: 'Payment',
            $this->formatMoney((float) ($payment['amount'] ?? 0)),
        ];

        if (! empty($payment['payment_date'])) {
            $parts[] = $payment['payment_date'];
        }

        if (! empty($payment['reference_number'])) {
            $parts[] = 'Ref: '.$payment['reference_number'];
        }

        return implode(' · ', $parts);
    }

    private function formatMoney(float $amount): string
    {
        return '₱'.number_format($amount, 2);
    }
}
