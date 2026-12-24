<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Employee;
use App\Models\InventoryItem;
use App\Models\MaterialWaste;
use App\Models\Order;
use App\Models\OrderAuditLog;
use App\Models\OrderItem;
use App\Models\Service;
use App\Models\Setting;
use App\Services\OrderAuditService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class OrderController extends Controller
{
    public function __construct(protected OrderAuditService $auditService) {}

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
        $view = ($isAdmin && $request->query('view') === 'deleted') ? 'deleted' : 'active';

        if ($view === 'deleted') {
            $orders = Order::onlyTrashed()
                ->with(['customer', 'employee', 'payments', 'deletedBy:id,name'])
                ->withSum('items as item_discounts_total', 'discount_amount')
                ->withCount('materialWastes')
                ->withSum('materialWastes as waste_cost_total', 'total_cost')
                ->orderByDesc('deleted_at')
                ->get();
        } else {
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
        }

        $orders->each(fn (Order $order) => $order->setAttribute('is_locked_for_staff', $order->isLockedForStaff()));

        return Inertia::render('Orders/Index', [
            'orders' => $orders,
            'filters' => [
                'period' => $period,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'view' => $view,
            ],
            'can_delete_orders' => $isAdmin,
            'deleted_orders_count' => $isAdmin ? Order::onlyTrashed()->count() : 0,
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
            'services' => $this->loadServicesForOrderForm(),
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
            'created_by' => $request->user()?->id,
            'updated_by' => $request->user()?->id,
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
                'selected_inventory_item_id' => $item['selected_inventory_item_id'] ?? null,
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

        $this->auditService->logCreated($order->fresh(), $request->user(), $request);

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

        $order->load(['items.selectedInventoryItem:id,name,form,stock,roll_width,roll_width_unit', 'invoice', 'payments']);

        $itemsWithMaterials = $order->items()->with(['service.inventoryItems' => function ($q) {
            $q->select('inventory_items.id');
        }])->get();
        $orderItemMaterials = [];
        $orderMaterialIds = [];

        foreach ($itemsWithMaterials as $orderItem) {
            $fixedIds = [];
            $selectableIds = [];

            foreach ($orderItem->service?->inventoryItems ?? [] as $material) {
                if ((bool) ($material->pivot->is_selectable ?? false)) {
                    $selectableIds[] = (int) $material->id;
                } else {
                    $fixedIds[] = (int) $material->id;
                }
            }

            if ($orderItem->selected_inventory_item_id) {
                $materialIds = array_values(array_unique(array_merge(
                    [(int) $orderItem->selected_inventory_item_id],
                    $fixedIds
                )));
            } else {
                $materialIds = array_values(array_unique(array_merge($fixedIds, $selectableIds)));
            }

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

        $isLockedForStaff = $order->isLockedForStaff();
        $canEditOrder = $isAdmin || ! $isLockedForStaff;
        $staffLockReason = $isLockedForStaff ? $order->getStaffLockReason() : null;
        $auditLogs = $isAdmin
            ? $order->auditLogs()
                ->with('order:id,order_number,deleted_at')
                ->limit(50)
                ->get()
                ->map(fn (OrderAuditLog $log) => $log->toFrontendArray())
                ->values()
                ->all()
            : null;

        return Inertia::render('Orders/Edit', [
            'order' => $order,
            'customers' => Customer::orderBy('name')->get(),
            'employees' => Employee::orderBy('name')->get(),
            'services' => $this->loadServicesForOrderForm(true),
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
            'can_edit_order' => $canEditOrder,
            'is_locked_for_staff' => $isLockedForStaff,
            'staff_lock_reason' => $staffLockReason,
            'can_delete_order' => $isAdmin,
            'audit_logs' => $auditLogs,
        ]);
    }

    public function update(Request $request, Order $order)
    {
        if (! ($request->user()?->isAdmin() ?? false) && $order->isLockedForStaff()) {
            abort(403, $order->getStaffLockReason() ?? 'This order is locked and can only be modified by an administrator.');
        }

        $validated = $this->validateOrderRequest($request, true, $order);
        $pricing = $this->calculateOrderPricing($validated);
        $beforeState = $this->auditService->captureState($order);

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
            'updated_by' => $request->user()?->id,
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
                (int) ($existingItem->selected_inventory_item_id ?? 0) !== (int) ($item['selected_inventory_item_id'] ?? 0) ||
                (float) $existingItem->quantity !== (float) $item['quantity'] ||
                (float) ($existingItem->width ?? 0) !== (float) ($item['width'] ?? 0) ||
                (float) ($existingItem->height ?? 0) !== (float) ($item['height'] ?? 0)
            );

            $savedItem = $order->items()->updateOrCreate(
                ['id' => $item['id'] ?? null],
                [
                    'service_id' => $item['service_id'] ?? null,
                    'selected_inventory_item_id' => $item['selected_inventory_item_id'] ?? null,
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

        $afterState = $this->auditService->captureState($order->fresh());
        $this->auditService->logUpdated($order->fresh(), $beforeState, $afterState, $request->user(), $request);

        return redirect()->route('orders.edit', $order->id)->with('success', 'Order updated successfully.');
    }

    /**
     * Load services with non-sensitive inventory metadata for order forms.
     */
    private function loadServicesForOrderForm(bool $withTrashed = false)
    {
        $query = $withTrashed ? Service::withTrashed() : Service::query();

        return $query->with(['inventoryItems' => function ($q) {
            $q->select(
                'inventory_items.id',
                'inventory_items.name',
                'inventory_items.form',
                'inventory_items.stock',
                'inventory_items.roll_width',
                'inventory_items.roll_width_unit'
            );
        }])->get();
    }

    /**
     * Validate incoming order creation or update payload.
     */
    private function validateOrderRequest(Request $request, bool $isUpdate = false, ?Order $order = null): array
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
            'items.*.selected_inventory_item_id' => 'nullable|integer|exists:inventory_items,id',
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

        $validated = $request->validate($rules);

        return $this->validateAndNormalizeSelectedMaterials($validated, $order);
    }

    /**
     * Validate selectable roll/material choices against each line item's service pool
     * while preserving legacy already-deducted orders when untouched.
     */
    private function validateAndNormalizeSelectedMaterials(array $validated, ?Order $order = null): array
    {
        $serviceIds = collect($validated['items'])
            ->pluck('service_id')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $servicesById = ! empty($serviceIds)
            ? Service::withTrashed()
                ->whereIn('id', $serviceIds)
                ->with(['inventoryItems' => function ($q) {
                    $q->select('inventory_items.id');
                }])
                ->get()
                ->keyBy('id')
            : collect();

        $existingItemsById = $order
            ? $order->items()->get()->keyBy('id')
            : collect();

        $isDeductionStatus = in_array($validated['status'], Order::INVENTORY_DEDUCTION_STATUSES, true);
        $errors = [];

        foreach ($validated['items'] as $idx => $item) {
            $serviceId = ! empty($item['service_id']) ? (int) $item['service_id'] : null;
            $selectedId = isset($item['selected_inventory_item_id']) && $item['selected_inventory_item_id'] !== ''
                ? (int) $item['selected_inventory_item_id']
                : null;

            $service = $serviceId ? $servicesById->get($serviceId) : null;
            $selectableIds = $service
                ? $service->inventoryItems
                    ->filter(fn ($material) => (bool) ($material->pivot->is_selectable ?? false))
                    ->pluck('id')
                    ->map(fn ($id) => (int) $id)
                    ->values()
                    ->all()
                : [];

            if (empty($selectableIds)) {
                $validated['items'][$idx]['selected_inventory_item_id'] = null;

                continue;
            }

            $existingItem = ! empty($item['id']) ? $existingItemsById->get((int) $item['id']) : null;
            $specsChanged = $existingItem && (
                (int) ($existingItem->service_id ?? 0) !== (int) ($serviceId ?? 0) ||
                (int) ($existingItem->selected_inventory_item_id ?? 0) !== (int) ($selectedId ?? 0) ||
                (float) $existingItem->quantity !== (float) $item['quantity'] ||
                (float) ($existingItem->width ?? 0) !== (float) ($item['width'] ?? 0) ||
                (float) ($existingItem->height ?? 0) !== (float) ($item['height'] ?? 0)
            );

            $willSyncThisItem = ! $order
                || ! $order->inventory_deducted
                || ! $existingItem
                || ! empty($item['sync_inventory'])
                || ($specsChanged && $existingItem->inventory_deductions !== null);

            if ($selectedId !== null && ! in_array($selectedId, $selectableIds, true)) {
                $isUnchangedLegacy = $existingItem
                    && (int) ($existingItem->selected_inventory_item_id ?? 0) === $selectedId
                    && ! $willSyncThisItem;

                if (! $isUnchangedLegacy) {
                    $errors["items.{$idx}.selected_inventory_item_id"] = 'The selected material/roll is not valid for this service.';
                }
            }

            if ($selectedId === null && $isDeductionStatus && $willSyncThisItem) {
                $errors["items.{$idx}.selected_inventory_item_id"] = 'Please select a roll/material size for this service before moving the order to production.';
            }

            $validated['items'][$idx]['selected_inventory_item_id'] = $selectedId;
        }

        if (! empty($errors)) {
            throw ValidationException::withMessages($errors);
        }

        return $validated;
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

    public function destroy(Request $request, Order $order)
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        $validated = $request->validate([
            'deletion_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $reason = isset($validated['deletion_reason']) && trim($validated['deletion_reason']) !== ''
            ? trim($validated['deletion_reason'])
            : null;

        DB::transaction(function () use ($order, $request, $reason) {
            $snapshot = $this->auditService->captureState($order);
            $order->restoreInventory();
            $order->deleted_by = $request->user()->id;
            $order->updated_by = $request->user()->id;
            $order->deletion_reason = $reason;
            $order->save();
            $order->delete();

            $this->auditService->logDeleted($order, $snapshot, $request->user(), $reason, $request);
        });

        return redirect()->back(fallback: route('orders.index'))->with('success', 'Order deleted and archived.');
    }

    public function restore(Request $request, Order $order)
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Unauthorized access. Admins only.');

        if (! $order->trashed()) {
            return redirect()->back(fallback: route('orders.index'))->with('error', 'Order is not deleted.');
        }

        DB::transaction(function () use ($order, $request) {
            $order->restore();
            $order->deleted_by = null;
            $order->deletion_reason = null;
            $order->updated_by = $request->user()->id;
            $order->save();

            if (in_array($order->status, Order::INVENTORY_DEDUCTION_STATUSES, true)) {
                $order->syncInventory();
            }

            $snapshot = $this->auditService->captureState($order->fresh());
            $this->auditService->logRestored($order->fresh(), $snapshot, $request->user(), $request);
        });

        return redirect()->back(fallback: route('orders.index'))->with('success', 'Order restored successfully.');
    }
}
