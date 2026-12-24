<?php

use App\Models\Customer;
use App\Models\Employee;
use App\Models\InventoryItem;
use App\Models\Invoice;
use App\Models\MaterialWaste;
use App\Models\Order;
use App\Models\Service;
use App\Models\User;
use App\Services\ReportingService;
use Inertia\Testing\AssertableInertia as Assert;

test('unauthenticated users cannot log or delete material waste', function () {
    $item = InventoryItem::create([
        'name' => 'A4 Paper',
        'price' => 5,
        'stock' => 100,
        'form' => 'Sheet',
    ]);

    $staff = User::factory()->create(['role' => 'staff']);
    $waste = MaterialWaste::recordWaste([
        'inventory_item_id' => $item->id,
        'quantity' => 2,
        'reason' => 'misprint',
    ], $staff);

    $this->post(route('material-wastes.store'), [
        'inventory_item_id' => $item->id,
        'quantity' => 5,
        'reason' => 'misprint',
    ])->assertRedirect(route('login'));

    $this->delete(route('material-wastes.destroy', $waste->id))
        ->assertRedirect(route('login'));
});

test('staff can log sheet and fractional roll waste on an order without changing billing or leaking costs', function () {
    $staff = User::factory()->create(['role' => 'staff']);
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create(['name' => 'Alpha Client', 'phone' => '09171112222']);
    $employee = Employee::create(['name' => 'Juan Operator', 'role' => 'Printer', 'status' => 'active']);

    $rollItem = InventoryItem::create([
        'name' => 'Tarpaulin 10oz Roll',
        'form' => 'Roll',
        'price' => 25,
        'purchase_price' => 5000, // Full roll cost — must NOT be used as per-sqft unit cost
        'price_sqft' => 12.50,
        'stock' => 100,
    ]);

    $sheetItem = InventoryItem::create([
        'name' => 'PVC Sheet',
        'form' => 'Sheet',
        'price' => 45,
        'stock' => 40,
    ]);

    $service = Service::create(['name' => 'Tarp Printing', 'price' => 30]);
    $service->inventoryItems()->attach($rollItem->id, ['quantity' => 1]);

    // Create in-progress order (deducts 2 * 3 * 1 = 6 sqft from rollItem -> 94)
    $this->actingAs($staff)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'assigned_to' => $employee->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Storefront Banner',
                'quantity' => 1,
                'width' => 2,
                'height' => 3,
                'unit_price' => 30,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();
    expect($rollItem->fresh()->stock)->toBe(94);
    expect((float) $order->order_total)->toBe(180.00);

    // Generate invoice before logging waste
    $this->actingAs($staff)->post(route('invoices.store'), ['order_id' => $order->id]);
    $invoice = Invoice::where('order_id', $order->id)->firstOrFail();
    expect((float) $invoice->total_amount)->toBe(180.00);

    // Log fractional Roll waste (2.5 x 2.5 x 1 = 6.25 sqft)
    $this->actingAs($staff)->post(route('material-wastes.store'), [
        'order_id' => $order->id,
        'order_item_id' => $orderItem->id,
        'inventory_item_id' => $rollItem->id,
        'quantity' => 1,
        'width' => 2.5,
        'height' => 2.5,
        'reason' => 'misprint',
        'employee_id' => $employee->id,
        'waste_date' => now()->toDateString(),
        'notes' => 'Banding due to nozzle misfire',
    ])->assertRedirect();

    // 94 - 6.25 = 87.75
    expect($rollItem->fresh()->stock)->toBe(87.75);

    $rollWaste = MaterialWaste::where('inventory_item_id', $rollItem->id)->firstOrFail();
    expect((float) $rollWaste->deducted_amount)->toBe(6.25)
        ->and((float) $rollWaste->unit_cost)->toBe(12.50) // price_sqft, NOT 5000 purchase_price
        ->and((float) $rollWaste->total_cost)->toBe(78.13)
        ->and($rollWaste->logged_by)->toBe($staff->id);

    // Log Sheet waste (qty 3 -> 40 - 3 = 37)
    $this->actingAs($staff)->post(route('material-wastes.store'), [
        'order_id' => $order->id,
        'inventory_item_id' => $sheetItem->id,
        'quantity' => 3,
        'reason' => 'cutting_error',
        'employee_id' => $employee->id,
    ])->assertRedirect();

    expect($sheetItem->fresh()->stock)->toBe(37);

    // Order total & invoice total remain untouched
    expect((float) $order->fresh()->order_total)->toBe(180.00)
        ->and((float) $invoice->fresh()->total_amount)->toBe(180.00);

    // Staff Inertia props hide waste costs (null) on orders.edit, orders.index, inventory.index, and dashboard
    $this->actingAs($staff)->get(route('orders.edit', $order->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Edit')
            ->where('can_manage_waste', false)
            ->where('waste_summary.count', 2)
            ->where('waste_summary.total_cost', null)
            ->where('material_wastes.0.total_cost', null)
            ->where('material_wastes.0.unit_cost', null)
            ->missing('inventory_items.0.price')
            ->missing('inventory_items.0.price_sqft')
        );

    $this->actingAs($staff)->get(route('orders.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Index')
            ->where('orders.0.material_wastes_count', 2)
            ->missing('orders.0.waste_cost_total')
        );

    $this->actingAs($staff)->get(route('inventory.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Inventory/Index')
            ->where('can_manage_waste', false)
            ->where('recent_wastes.0.total_cost', null)
        );

    $this->actingAs($staff)->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->where('reports.operations.waste_incidents_this_month', 2)
            ->where('reports.operations.waste_cost_this_month', null)
            ->missing('reports.operations.waste_by_reason.0.total_cost')
        );

    // Admin Inertia props expose waste costs
    $this->actingAs($admin)->get(route('orders.edit', $order->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Edit')
            ->where('can_manage_waste', true)
            ->where('waste_summary.count', 2)
            ->where('waste_summary.total_cost', 213.13) // 78.13 + (3 * 45 = 135)
        );

    $this->actingAs($admin)->get(route('orders.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Index')
            ->where('orders.0.material_wastes_count', 2)
            ->where('orders.0.waste_cost_total', fn ($val) => round((float) $val, 2) === 213.13)
        );

    $this->actingAs($admin)->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->where('reports.operations.waste_incidents_this_month', 2)
            ->where('reports.operations.waste_cost_this_month', 213.13)
        );
});

test('non-admin staff cannot delete waste entries while admin deletion restores stock', function () {
    $staff = User::factory()->create(['role' => 'staff']);
    $admin = User::factory()->create(['role' => 'admin']);

    $item = InventoryItem::create([
        'name' => 'Sticker Vinyl Roll',
        'form' => 'Roll',
        'price' => 20,
        'price_sqft' => 18,
        'stock' => 50,
    ]);

    $waste = MaterialWaste::recordWaste([
        'inventory_item_id' => $item->id,
        'quantity' => 2,
        'width' => 1.5,
        'height' => 2,
        'reason' => 'machine_fault',
    ], $staff);

    // 50 - (1.5 * 2 * 2 = 6) = 44
    expect($item->fresh()->stock)->toBe(44);

    // Staff receives 403 Forbidden and stock stays 44
    $this->actingAs($staff)
        ->delete(route('material-wastes.destroy', $waste->id))
        ->assertForbidden();

    expect($item->fresh()->stock)->toBe(44)
        ->and(MaterialWaste::find($waste->id))->not->toBeNull();

    // Admin deletes waste entry -> stock restored to 50
    $this->actingAs($admin)
        ->delete(route('material-wastes.destroy', $waste->id))
        ->assertRedirect();

    expect($item->fresh()->stock)->toBe(50)
        ->and(MaterialWaste::find($waste->id))->toBeNull();

    // Deleting a waste entry whose InventoryItem was already deleted succeeds cleanly
    $item2 = InventoryItem::create(['name' => 'Temp Board', 'price' => 100, 'stock' => 10, 'form' => 'Piece']);
    $waste2 = MaterialWaste::recordWaste([
        'inventory_item_id' => $item2->id,
        'quantity' => 2,
        'reason' => 'material_defect',
    ], $admin);
    $item2->delete();

    $this->actingAs($admin)
        ->delete(route('material-wastes.destroy', $waste2->id))
        ->assertRedirect();

    expect(MaterialWaste::find($waste2->id))->toBeNull();
});

test('cancelling, reverting, or deleting an order restores planned item stock but preserves wasted stock', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create(['name' => 'Cancel Client', 'phone' => '09173334444']);

    $material = InventoryItem::create([
        'name' => 'Sintra Board 3mm',
        'form' => 'Sheet',
        'price' => 120,
        'stock' => 50,
    ]);

    $service = Service::create(['name' => 'Sintra Print', 'price' => 250]);
    $service->inventoryItems()->attach($material->id, ['quantity' => 2]);

    // Order in_progress uses 2 * 3 = 6 sheets -> stock 44
    $this->actingAs($admin)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Display Board',
                'quantity' => 3,
                'unit_price' => 250,
            ],
        ],
    ]);

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();
    expect($material->fresh()->stock)->toBe(44);

    // Log 2 sheets wasted during production -> stock 42
    $this->actingAs($admin)->post(route('material-wastes.store'), [
        'order_id' => $order->id,
        'order_item_id' => $orderItem->id,
        'inventory_item_id' => $material->id,
        'quantity' => 2,
        'reason' => 'cancelled_mid_production',
    ])->assertRedirect();

    expect($material->fresh()->stock)->toBe(42);

    // Revert order to pending -> restores 6 planned sheets (42 -> 48), keeps 2 wasted sheets deducted!
    $this->actingAs($admin)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Display Board',
                'quantity' => 3,
                'unit_price' => 250,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($material->fresh()->stock)->toBe(48)
        ->and($order->materialWastes()->count())->toBe(1);

    // Move back to in_progress (48 - 6 = 42), then cancel order -> restores 6 -> stock 48
    $this->actingAs($admin)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Display Board',
                'quantity' => 3,
                'unit_price' => 250,
            ],
        ],
    ]);
    expect($material->fresh()->stock)->toBe(42);

    $this->actingAs($admin)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'cancelled',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Display Board',
                'quantity' => 3,
                'unit_price' => 250,
            ],
        ],
    ]);
    expect($material->fresh()->stock)->toBe(48);

    // Move to in_progress again (42), then soft-delete the order -> restores 6 planned sheets (48), waste log preserved and linked to trashed order
    $this->actingAs($admin)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Display Board',
                'quantity' => 3,
                'unit_price' => 250,
            ],
        ],
    ]);
    expect($material->fresh()->stock)->toBe(42);

    $this->actingAs($admin)->delete(route('orders.destroy', $order->id))->assertRedirect();

    expect($order->fresh()->trashed())->toBeTrue()
        ->and($material->fresh()->stock)->toBe(48);
    $preservedWaste = MaterialWaste::with('order')->firstOrFail();
    expect($preservedWaste->order_id)->toBe($order->id)
        ->and($preservedWaste->order->order_number)->toBe($order->order_number)
        ->and((float) $preservedWaste->deducted_amount)->toBe(2.0);
});

test('standalone shop waste deducts stock and appears in inventory index', function () {
    $staff = User::factory()->create(['role' => 'staff']);
    $ink = InventoryItem::create([
        'name' => 'Eco-Solvent Cyan Ink',
        'form' => 'ml',
        'price' => 2.50,
        'stock' => 1000,
    ]);

    $this->actingAs($staff)->post(route('material-wastes.store'), [
        'inventory_item_id' => $ink->id,
        'quantity' => 12.5,
        'reason' => 'machine_fault',
        'notes' => 'Head purge & ink flush',
    ])->assertRedirect();

    expect($ink->fresh()->stock)->toBe(987.5);

    $this->actingAs($staff)->get(route('inventory.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Inventory/Index')
            ->has('recent_wastes', 1)
            ->where('recent_wastes.0.order_id', null)
            ->where('recent_wastes.0.inventory_item_name', 'Eco-Solvent Cyan Ink')
            ->where('recent_wastes.0.deducted_amount', 12.5)
        );
});

test('material waste validation rejects invalid inputs and mismatched order items', function () {
    $staff = User::factory()->create(['role' => 'staff']);
    $customer = Customer::create(['name' => 'Val Client', 'phone' => '09175556666']);
    $item = InventoryItem::create(['name' => 'Banner Roll', 'form' => 'Roll', 'price' => 15, 'stock' => 50]);

    $orderA = Order::create([
        'order_number' => 'ORD-VAL-A',
        'customer_id' => $customer->id,
        'status' => 'in_progress',
        'order_total' => 100,
        'payment_status' => 'unpaid',
    ]);
    $orderB = Order::create([
        'order_number' => 'ORD-VAL-B',
        'customer_id' => $customer->id,
        'status' => 'in_progress',
        'order_total' => 100,
        'payment_status' => 'unpaid',
    ]);
    $orderBItem = $orderB->items()->create([
        'description' => 'Order B Item',
        'quantity' => 1,
        'unit_price' => 100,
        'total_price' => 100,
    ]);

    // Invalid reason, zero quantity, width without height, mismatched order_item_id
    $this->actingAs($staff)->post(route('material-wastes.store'), [
        'order_id' => $orderA->id,
        'order_item_id' => $orderBItem->id,
        'inventory_item_id' => $item->id,
        'quantity' => 0,
        'width' => 4,
        'reason' => 'not_a_valid_reason',
    ])->assertSessionHasErrors([
        'order_item_id',
        'quantity',
        'height',
        'reason',
    ]);

    // order_item_id supplied without order_id
    $this->actingAs($staff)->post(route('material-wastes.store'), [
        'order_item_id' => $orderBItem->id,
        'inventory_item_id' => $item->id,
        'quantity' => 1,
        'reason' => 'misprint',
    ])->assertSessionHasErrors(['order_item_id']);
});

test('reporting service and reports page summarize material waste within date range', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create(['name' => 'Report Client', 'phone' => '09177778888']);
    $emp = Employee::create(['name' => 'Ana Operator', 'role' => 'Operator', 'status' => 'active']);

    $vinyl = InventoryItem::create([
        'name' => 'Gloss Vinyl',
        'form' => 'Roll',
        'price' => 20,
        'price_sqft' => 10,
        'stock' => 200,
    ]);
    $board = InventoryItem::create([
        'name' => 'Foam Board',
        'form' => 'Sheet',
        'price' => 150,
        'stock' => 50,
    ]);

    $order = Order::create([
        'order_number' => 'ORD-RPT-1',
        'customer_id' => $customer->id,
        'status' => 'in_progress',
        'order_total' => 500,
        'payment_status' => 'unpaid',
    ]);

    // In-period order waste: 4 x 5 x 1 = 20 sqft * 10 = 200
    MaterialWaste::recordWaste([
        'order_id' => $order->id,
        'inventory_item_id' => $vinyl->id,
        'quantity' => 1,
        'width' => 4,
        'height' => 5,
        'reason' => 'misprint',
        'employee_id' => $emp->id,
        'waste_date' => now()->toDateString(),
    ], $admin);

    // In-period shop waste: 2 * 150 = 300
    MaterialWaste::recordWaste([
        'inventory_item_id' => $board->id,
        'quantity' => 2,
        'reason' => 'storage_damage',
        'waste_date' => now()->toDateString(),
    ], $admin);

    // Out-of-period old waste (should be excluded from period summary)
    MaterialWaste::recordWaste([
        'inventory_item_id' => $board->id,
        'quantity' => 5,
        'reason' => 'other',
        'waste_date' => now()->subMonths(3)->toDateString(),
    ], $admin);

    $reporting = app(ReportingService::class);
    $start = now()->startOfMonth()->toDateString();
    $end = now()->endOfMonth()->toDateString();

    $snapshot = $reporting->getFullBusinessSnapshot($start, $end);
    $waste = $snapshot['material_waste'];

    expect($waste['total_incidents'])->toBe(2)
        ->and($waste['total_waste_cost'])->toBe(500.0)
        ->and($waste['order_linked_count'])->toBe(1)
        ->and($waste['order_linked_cost'])->toBe(200.0)
        ->and($waste['shop_general_count'])->toBe(1)
        ->and($waste['shop_general_cost'])->toBe(300.0)
        ->and($waste['by_reason'])->toHaveCount(2)
        ->and($waste['top_wasted_materials'][0]['inventory_item_name'])->toBe('Foam Board')
        ->and($waste['by_employee'])->toHaveCount(2);

    $this->actingAs($admin)->get(route('reports.index', ['start_date' => $start, 'end_date' => $end]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Reports/Index')
            ->where('snapshot.material_waste.total_incidents', 2)
            ->where('snapshot.material_waste.total_waste_cost', 500)
        );
});
