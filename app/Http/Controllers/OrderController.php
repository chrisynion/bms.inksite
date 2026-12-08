<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Employee;
use App\Models\InventoryItem;
use App\Models\MaterialWaste;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Service;
use App\Models\Setting;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class OrderController extends Controller
{
    public function index(Request $request)
    {
        $period = $request->query('period', 'current_month');
        $now = Carbon::now();
        $startDate = null;
        $endDate = null;

        switch ($period) {
            case 'last_month':
                $startDate = $now->copy()->subMonthNoOverflow()->startOfMonth()->toDateString();
                $endDate = $now->copy()->subMonthNoOverflow()->endOfMonth()->toDateString();
                break;
            case 'last_3_months':
                $startDate = $now->copy()->subMonths(3)->startOfMonth()->toDateString();
                $endDate = $now->copy()->endOfMonth()->toDateString();
                break;
            case 'last_6_months':
                $startDate = $now->copy()->subMonths(6)->startOfMonth()->toDateString();
                $endDate = $now->copy()->endOfMonth()->toDateString();
                break;
            case 'full_year':
                $startDate = $now->copy()->startOfYear()->toDateString();
                $endDate = $now->copy()->endOfYear()->toDateString();
                break;
            case 'all':
                $startDate = null;
                $endDate = null;
                break;
            case 'current_month':
            default:
                $period = 'current_month';
                $startDate = $now->copy()->startOfMonth()->toDateString();
                $endDate = $now->copy()->endOfMonth()->toDateString();
                break;
        }

        $isAdmin = $request->user()?->isAdmin() ?? false;

        $query = Order::with(['customer', 'employee', 'payments'])
            ->withSum('items as item_discounts_total', 'discount_amount')
            ->withCount('materialWastes');

        if ($isAdmin) {
            $query->withSum('materialWastes as waste_cost_total', 'total_cost');
        }

        if ($startDate && $endDate) {
            $query->where(function ($q) use ($startDate, $endDate) {
                $q->whereBetween('order_date', [$startDate, $endDate])
                    ->orWhere(function ($sub) use ($startDate, $endDate) {
                        $sub->whereNull('order_date')
                            ->whereDate('created_at', '>=', $startDate)
                            ->whereDate('created_at', '<=', $endDate);
                    });
            });
        }

        $orders = $query->orderBy('order_date', 'desc')->orderBy('created_at', 'desc')->get();

        return Inertia::render('Orders/Index', [
            'orders' => $orders,
            'filters' => [
                'period' => $period,
                'start_date' => $startDate,
                'end_date' => $endDate,
            ],
        ]);
    }

    public function create()
    {
        $settings = Setting::where('key', 'payment_modes')->first();
        $paymentModes = $settings ? json_decode($settings->value, true) : [['name' => 'Cash', 'initial_amount' => 0], ['name' => 'GCash', 'initial_amount' => 0], ['name' => 'Bank Transfer', 'initial_amount' => 0]];
        $paymentModeNames = array_map(function ($mode) {
            return is_array($mode) && isset($mode['name']) ? $mode['name'] : (is_string($mode) ? $mode : 'Unknown');
        }, $paymentModes);

        return Inertia::render('Orders/Create', [
            'customers' => Customer::orderBy('name')->get(),
            'employees' => Employee::orderBy('name')->get(),
            'services' => Service::all(),
            'payment_modes' => $paymentModeNames,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $this->validateOrderRequest($request);
        $pricing = $this->calculateOrderPricing($validated);

        $validated['order_number'] = 'ORD-'.strtoupper(Str::random(8));

        $paymentAmount = 0;
        if (! empty($validated['payments'])) {
            foreach ($validated['payments'] as $p) {
                $paymentAmount += $p['amount'];
            }
        }

        $isFullyPaid = ($validated['payment_status'] === 'paid');

        if ($isFullyPaid) {
            $orderTotal = $pricing['order_total'];
            if ($paymentAmount < $orderTotal) {
                $missing = round($orderTotal - $paymentAmount, 2);
                $defaultMode = ! empty($validated['payments'][0]['payment_mode'])
                    ? $validated['payments'][0]['payment_mode']
                    : 'Cash';
                $validated['payments'][] = [
                    'payment_mode' => $defaultMode,
                    'amount' => $missing,
                    'reference_number' => 'Full Payment',
                    'payment_date' => $validated['order_date'] ?? now()->toDateString(),
                ];
                $paymentAmount = $orderTotal;
            }
        }

        $order = Order::create([
            'order_number' => $validated['order_number'],
            'customer_id' => $validated['customer_id'],
            'assigned_to' => $validated['assigned_to'] ?? null,
            'order_date' => $validated['order_date'] ?? now()->toDateString(),
            'status' => $validated['status'],
            'order_total' => $pricing['order_total'],
            'discount_type' => $pricing['discount_type'],
            'discount_value' => $pricing['discount_value'],
            'discount_amount' => $pricing['discount_amount'],
            'payment_status' => $validated['payment_status'],
            'payment_amount' => $paymentAmount,
            'fully_paid_at' => $isFullyPaid ? now() : null,
            'order_notes' => $validated['order_notes'] ?? null,
        ]);

        if (! empty($validated['payments'])) {
            foreach ($validated['payments'] as $p) {
                $order->payments()->create([
                    'payment_mode' => $p['payment_mode'],
                    'amount' => $p['amount'],
                    'reference_number' => $p['reference_number'] ?? null,
                    'payment_date' => $p['payment_date'] ?? now()->toDateString(),
                ]);
            }
        }

        foreach ($validated['items'] as $idx => $item) {
            $itemPricing = $pricing['items'][$idx];
            $order->items()->create([
                'service_id' => $item['service_id'] ?? null,
                'description' => $item['description'] ?? '',
                'quantity' => $item['quantity'],
                'width' => $item['width'] ?? null,
                'height' => $item['height'] ?? null,
                'unit_price' => $item['unit_price'],
                'discount_type' => $itemPricing['discount_type'],
                'discount_value' => $itemPricing['discount_value'],
                'discount_amount' => $itemPricing['discount_amount'],
                'total_price' => $itemPricing['total_price'],
            ]);
        }

        if (in_array($order->status, Order::INVENTORY_DEDUCTION_STATUSES, true)) {
            $order->syncInventory();
        }

        return redirect()->route('orders.index')->with('success', 'Order created successfully.');
    }

    public function edit(Request $request, Order $order)
    {
        $isAdmin = $request->user()?->isAdmin() ?? false;

        $settings = Setting::where('key', 'payment_modes')->first();
        $paymentModes = $settings ? json_decode($settings->value, true) : [['name' => 'Cash', 'initial_amount' => 0], ['name' => 'GCash', 'initial_amount' => 0], ['name' => 'Bank Transfer', 'initial_amount' => 0]];
        $paymentModeNames = array_map(function ($mode) {
            return is_array($mode) && isset($mode['name']) ? $mode['name'] : (is_string($mode) ? $mode : 'Unknown');
        }, $paymentModes);

        $order->load(['items', 'invoice', 'payments']);

        $itemsWithMaterials = $order->items()->with('service.inventoryItems:id')->get();
        $orderItemMaterials = [];
        $orderMaterialIds = [];

        foreach ($itemsWithMaterials as $orderItem) {
            $materialIds = $orderItem->service?->inventoryItems?->pluck('id')->values()->all() ?? [];
            $orderItemMaterials[$orderItem->id] = $materialIds;
            foreach ($materialIds as $materialId) {
                $orderMaterialIds[] = $materialId;
            }
        }
        $orderMaterialIds = array_values(array_unique($orderMaterialIds));

        $wastes = $order->materialWastes()
            ->with(['employee', 'logger:id,name'])
            ->get();

        $inventoryColumns = $isAdmin
            ? ['id', 'name', 'form', 'stock', 'price', 'price_sqft']
            : ['id', 'name', 'form', 'stock'];

        return Inertia::render('Orders/Edit', [
            'order' => $order,
            'customers' => Customer::orderBy('name')->get(),
            'employees' => Employee::orderBy('name')->get(),
            'services' => Service::withTrashed()->get(),
            'payment_modes' => $paymentModeNames,
            'material_wastes' => $wastes->map(fn (MaterialWaste $waste) => $waste->toFrontendArray($isAdmin))->values()->all(),
            'waste_summary' => [
                'count' => $wastes->count(),
                'total_cost' => $isAdmin ? round((float) $wastes->sum('total_cost'), 2) : null,
            ],
            'inventory_items' => InventoryItem::orderBy('name')->get($inventoryColumns),
            'order_material_ids' => $orderMaterialIds,
            'order_item_materials' => $orderItemMaterials,
            'waste_reasons' => MaterialWaste::REASONS,
            'can_manage_waste' => $isAdmin,
        ]);
    }

    public function update(Request $request, Order $order)
    {
        $validated = $this->validateOrderRequest($request, true);
        $pricing = $this->calculateOrderPricing($validated);

        $paymentAmount = 0;
        if (! empty($validated['payments'])) {
            foreach ($validated['payments'] as $p) {
                $paymentAmount += $p['amount'];
            }
        }

        $isFullyPaid = ($validated['payment_status'] === 'paid');

        if ($isFullyPaid) {
            $orderTotal = $pricing['order_total'];
            if ($paymentAmount < $orderTotal) {
                $missing = round($orderTotal - $paymentAmount, 2);
                $defaultMode = ! empty($validated['payments'][0]['payment_mode'])
                    ? $validated['payments'][0]['payment_mode']
                    : 'Cash';
                $validated['payments'][] = [
                    'payment_mode' => $defaultMode,
                    'amount' => $missing,
                    'reference_number' => 'Full Payment',
                    'payment_date' => $validated['order_date'] ?? now()->toDateString(),
                ];
                $paymentAmount = $orderTotal;
            }
        }
        $fullyPaidAt = $isFullyPaid ? ($order->fully_paid_at ?? now()) : null;

        $order->update([
            'customer_id' => $validated['customer_id'],
            'assigned_to' => $validated['assigned_to'] ?? null,
            'order_date' => $validated['order_date'] ?? ($order->order_date ?? now()->toDateString()),
            'status' => $validated['status'],
            'order_total' => $pricing['order_total'],
            'discount_type' => $pricing['discount_type'],
            'discount_value' => $pricing['discount_value'],
            'discount_amount' => $pricing['discount_amount'],
            'payment_status' => $validated['payment_status'],
            'payment_amount' => $paymentAmount,
            'fully_paid_at' => $fullyPaidAt,
            'order_notes' => $validated['order_notes'] ?? null,
        ]);

        // Sync payments
        $currentPaymentIds = collect($validated['payments'] ?? [])->pluck('id')->filter()->toArray();
        $order->payments()->whereNotIn('id', $currentPaymentIds)->delete();

        if (! empty($validated['payments'])) {
            foreach ($validated['payments'] as $p) {
                $order->payments()->updateOrCreate(
                    ['id' => $p['id'] ?? null],
                    [
                        'payment_mode' => $p['payment_mode'],
                        'amount' => $p['amount'],
                        'reference_number' => $p['reference_number'] ?? null,
                        'payment_date' => $p['payment_date'] ?? now()->toDateString(),
                    ]
                );
            }
        }

        // Sync items (restore inventory and delete removed items)
        $currentItemIds = collect($validated['items'])->pluck('id')->filter()->toArray();
        $removedItems = $order->items()->whereNotIn('id', $currentItemIds)->get();
        foreach ($removedItems as $removedItem) {
            $removedItem->restoreInventory();
            $removedItem->delete();
        }

        $syncItemIds = [];
        foreach ($validated['items'] as $idx => $item) {
            $itemPricing = $pricing['items'][$idx];
            $existingItem = ! empty($item['id']) ? $order->items()->find($item['id']) : null;
            $isNew = ! $existingItem;
            $specsChanged = $existingItem && (
                (int) ($existingItem->service_id ?? 0) !== (int) ($item['service_id'] ?? 0) ||
                (float) $existingItem->quantity !== (float) $item['quantity'] ||
                (float) ($existingItem->width ?? 0) !== (float) ($item['width'] ?? 0) ||
                (float) ($existingItem->height ?? 0) !== (float) ($item['height'] ?? 0)
            );

            $savedItem = $order->items()->updateOrCreate(
                ['id' => $item['id'] ?? null],
                [
                    'service_id' => $item['service_id'] ?? null,
                    'description' => $item['description'] ?? '',
                    'quantity' => $item['quantity'],
                    'width' => $item['width'] ?? null,
                    'height' => $item['height'] ?? null,
                    'unit_price' => $item['unit_price'],
                    'discount_type' => $itemPricing['discount_type'],
                    'discount_value' => $itemPricing['discount_value'],
                    'discount_amount' => $itemPricing['discount_amount'],
                    'total_price' => $itemPricing['total_price'],
                ]
            );

            if (! empty($item['sync_inventory']) || $isNew || ($specsChanged && $existingItem->inventory_deductions !== null)) {
                $syncItemIds[] = $savedItem->id;
            }
        }

        $order->syncInventory($syncItemIds);

        $invoice = $order->invoice;
        if ($invoice) {
            $taxRate = (float) ($invoice->tax_rate ?? 0);
            $taxableBase = max(0.0, round($pricing['items_subtotal'] - $pricing['discount_amount'], 2));
            $taxAmount = round($taxableBase * ($taxRate / 100), 2);
            $invoice->update([
                'subtotal' => $pricing['items_subtotal'],
                'discount_amount' => $pricing['discount_amount'],
                'tax_amount' => $taxAmount,
                'total_amount' => round($taxableBase + $taxAmount, 2),
            ]);
        }

        return redirect()->route('orders.edit', $order->id)->with('success', 'Order updated successfully.');
    }

    /**
     * Validate incoming order creation or update payload.
     */
    private function validateOrderRequest(Request $request, bool $isUpdate = false): array
    {
        $rules = [
            'customer_id' => 'required|exists:customers,id',
            'assigned_to' => 'nullable|exists:employees,id',
            'order_date' => 'nullable|date',
            'status' => [
                'required',
                'string',
                function ($attribute, $value, $fail) use ($request) {
                    if ($value === 'completed' && $request->input('payment_status') !== 'paid') {
                        $fail('The Status cannot be "COMPLETED" if the order is not Fully Paid.');
                    }
                },
            ],
            'order_total' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:fixed,percent',
            'discount_value' => [
                'nullable',
                'numeric',
                'min:0',
                function ($attribute, $value, $fail) use ($request) {
                    if (($request->input('discount_type') ?: 'fixed') === 'percent' && (float) $value > 100) {
                        $fail('Order percentage discount cannot exceed 100%.');
                    }
                },
            ],
            'payment_status' => 'required|string',
            'payments' => 'nullable|array',
            'payments.*.payment_mode' => 'required_with:payments|string',
            'payments.*.amount' => 'required_with:payments|numeric|min:0',
            'payments.*.reference_number' => 'nullable|string',
            'payments.*.payment_date' => 'nullable|date',
            'order_notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.service_id' => 'nullable|exists:services,id',
            'items.*.description' => 'nullable|string|max:255',
            'items.*.quantity' => 'required|numeric|min:0.1',
            'items.*.unit_price' => 'required|numeric|min:0',
            'items.*.discount_type' => 'nullable|in:fixed,percent',
            'items.*.discount_value' => [
                'nullable',
                'numeric',
                'min:0',
                function ($attribute, $value, $fail) use ($request) {
                    if (preg_match('/^items\.(\d+)\.discount_value$/', $attribute, $matches)) {
                        $idx = $matches[1];
                        $itemType = $request->input("items.{$idx}.discount_type") ?: 'fixed';
                        if ($itemType === 'percent' && (float) $value > 100) {
                            $fail('Item percentage discount cannot exceed 100%.');
                        }
                    }
                },
            ],
            'items.*.width' => 'nullable|numeric|min:0',
            'items.*.height' => 'nullable|numeric|min:0',
            'items.*.sync_inventory' => 'nullable|boolean',
        ];

        if ($isUpdate) {
            $rules['payments.*.id'] = 'nullable|exists:order_payments,id';
            $rules['items.*.id'] = 'nullable|exists:order_items,id';
        }

        return $request->validate($rules);
    }

    /**
     * Compute authoritative item and order pricing and enforce discount bounds.
     */
    private function calculateOrderPricing(array $validated): array
    {
        $computedItems = [];
        $itemsSubtotal = 0.0;
        $errors = [];

        foreach ($validated['items'] as $idx => $item) {
            $itemDiscountType = ! empty($item['discount_type']) ? (string) $item['discount_type'] : 'fixed';
            $itemDiscountValue = (float) ($item['discount_value'] ?? 0);
            $width = isset($item['width']) && $item['width'] !== '' ? (float) $item['width'] : null;
            $height = isset($item['height']) && $item['height'] !== '' ? (float) $item['height'] : null;

            $pricing = OrderItem::calculatePricing(
                (float) $item['quantity'],
                (float) $item['unit_price'],
                $width,
                $height,
                $itemDiscountType,
                $itemDiscountValue
            );

            if ($itemDiscountType === 'fixed' && round($itemDiscountValue, 2) > $pricing['gross_total']) {
                $errors["items.{$idx}.discount_value"] = 'Item discount cannot exceed the item subtotal (₱'.number_format($pricing['gross_total'], 2, '.', '').').';
            }

            $computedItems[$idx] = $pricing;
            $itemsSubtotal += $pricing['total_price'];
        }

        $itemsSubtotal = round($itemsSubtotal, 2);
        $orderDiscountType = ! empty($validated['discount_type']) ? (string) $validated['discount_type'] : 'fixed';
        $orderDiscountValue = (float) ($validated['discount_value'] ?? 0);

        if ($orderDiscountType === 'fixed' && round($orderDiscountValue, 2) > $itemsSubtotal) {
            $errors['discount_value'] = 'Order discount cannot exceed the items subtotal (₱'.number_format($itemsSubtotal, 2, '.', '').').';
        }

        if (! empty($errors)) {
            throw ValidationException::withMessages($errors);
        }

        $orderDiscountAmount = Order::calculateDiscountAmount($itemsSubtotal, $orderDiscountType, $orderDiscountValue);
        $orderTotal = round(max(0.0, $itemsSubtotal - $orderDiscountAmount), 2);

        return [
            'items' => $computedItems,
            'items_subtotal' => $itemsSubtotal,
            'discount_type' => $orderDiscountType,
            'discount_value' => round($orderDiscountValue, 2),
            'discount_amount' => $orderDiscountAmount,
            'order_total' => $orderTotal,
        ];
    }

    public function destroy(Order $order)
    {
        $order->restoreInventory();
        $order->delete();

        return redirect()->back(fallback: route('orders.index'))->with('success', 'Order deleted successfully.');
    }
}
