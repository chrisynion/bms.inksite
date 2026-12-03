<?php

use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Invoice;
use App\Models\Order;
use App\Models\Service;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('unauthenticated users cannot create or update orders with discounts', function () {
    $customer = Customer::create(['name' => 'Guest Client', 'phone' => '09170000001']);
    $order = Order::create([
        'order_number' => 'ORD-AUTH01',
        'customer_id' => $customer->id,
        'status' => 'pending',
        'order_total' => 100,
        'payment_status' => 'unpaid',
    ]);

    $this->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [['description' => 'Banner', 'quantity' => 1, 'unit_price' => 100]],
    ])->assertRedirect(route('login'));

    $this->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [['description' => 'Banner', 'quantity' => 1, 'unit_price' => 100]],
    ])->assertRedirect(route('login'));
});

test('creating order with per-item fixed and percentage discounts computes totals on server', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Item Discount Client', 'phone' => '09170000002']);
    $service = Service::create(['name' => 'Tarpaulin Print', 'price' => 25]);

    $response = $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'order_total' => 99999, // tampered client value should be ignored
        'payment_status' => 'unpaid',
        'items' => [
            // Item 1: 2 x 3 x qty 2 x 25 = 300 gross; fixed 50 discount -> 250 net
            [
                'service_id' => $service->id,
                'description' => 'Large Tarp',
                'quantity' => 2,
                'width' => 2,
                'height' => 3,
                'unit_price' => 25,
                'discount_type' => 'fixed',
                'discount_value' => 50,
            ],
            // Item 2: qty 4 x 100 = 400 gross; 15% discount -> 60 discount -> 340 net
            [
                'service_id' => null,
                'description' => 'Stickers',
                'quantity' => 4,
                'unit_price' => 100,
                'discount_type' => 'percent',
                'discount_value' => 15,
            ],
        ],
    ]);

    $response->assertRedirect(route('orders.index'));
    $response->assertSessionHasNoErrors();

    $order = Order::with('items')->firstOrFail();
    expect((float) $order->order_total)->toBe(590.00)
        ->and($order->discount_type)->toBe('fixed')
        ->and((float) $order->discount_value)->toBe(0.00)
        ->and((float) $order->discount_amount)->toBe(0.00);

    $item1 = $order->items[0];
    $item2 = $order->items[1];

    expect($item1->discount_type)->toBe('fixed')
        ->and((float) $item1->discount_value)->toBe(50.00)
        ->and((float) $item1->discount_amount)->toBe(50.00)
        ->and((float) $item1->total_price)->toBe(250.00);

    expect($item2->discount_type)->toBe('percent')
        ->and((float) $item2->discount_value)->toBe(15.00)
        ->and((float) $item2->discount_amount)->toBe(60.00)
        ->and((float) $item2->total_price)->toBe(340.00);
});

test('creating order with order-level fixed and percentage discounts recomputes total and auto-fills paid amount', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Order Discount Client', 'phone' => '09170000003']);

    // Order-level fixed discount
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'completed',
        'payment_status' => 'paid',
        'discount_type' => 'fixed',
        'discount_value' => 120,
        'items' => [
            [
                'description' => 'Signage',
                'quantity' => 2,
                'unit_price' => 500,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $fixedOrder = Order::with('payments')->where('discount_type', 'fixed')->firstOrFail();
    expect((float) $fixedOrder->discount_amount)->toBe(120.00)
        ->and((float) $fixedOrder->order_total)->toBe(880.00)
        ->and((float) $fixedOrder->payment_amount)->toBe(880.00)
        ->and((float) $fixedOrder->payments->first()->amount)->toBe(880.00);

    // Combined item-level + order-level percentage discount with tampered order_total
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'completed',
        'payment_status' => 'paid',
        'order_total' => 5000, // tampered value
        'discount_type' => 'percent',
        'discount_value' => 10,
        'items' => [
            // 1000 gross - 20% = 800 net
            [
                'description' => 'Acrylic Box',
                'quantity' => 1,
                'unit_price' => 1000,
                'discount_type' => 'percent',
                'discount_value' => 20,
            ],
            // 500 gross - 100 fixed = 400 net
            [
                'description' => 'Installation',
                'quantity' => 1,
                'unit_price' => 500,
                'discount_type' => 'fixed',
                'discount_value' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    // Items subtotal = 800 + 400 = 1200; 10% order discount = 120; final order_total = 1080
    $percentOrder = Order::with('payments')->where('discount_type', 'percent')->firstOrFail();
    expect((float) $percentOrder->discount_value)->toBe(10.00)
        ->and((float) $percentOrder->discount_amount)->toBe(120.00)
        ->and((float) $percentOrder->order_total)->toBe(1080.00)
        ->and((float) $percentOrder->payment_amount)->toBe(1080.00)
        ->and((float) $percentOrder->payments->first()->amount)->toBe(1080.00);
});

test('updating order discounts syncs linked invoice without re-deducting inventory', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Invoice Sync Client', 'phone' => '09170000004']);
    $material = InventoryItem::create(['name' => 'Vinyl Roll', 'price' => 15, 'stock' => 50, 'form' => 'sheet']);
    $service = Service::create(['name' => 'Vinyl Cut', 'price' => 200]);
    $service->inventoryItems()->attach($material->id, ['quantity' => 2]);

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Vinyl Cut',
                'quantity' => 5,
                'unit_price' => 200,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();
    expect($material->fresh()->stock)->toBe(40);
    expect((float) $order->order_total)->toBe(1000.00);

    // Generate invoice
    $this->actingAs($user)->post(route('invoices.store'), ['order_id' => $order->id]);
    $invoice = Invoice::where('order_id', $order->id)->firstOrFail();
    expect((float) $invoice->total_amount)->toBe(1000.00);

    // Update order to add both item discount (100 fixed -> 900) and order discount (10% -> 90 -> 810 total)
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'discount_type' => 'percent',
        'discount_value' => 10,
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Vinyl Cut',
                'quantity' => 5,
                'unit_price' => 200,
                'discount_type' => 'fixed',
                'discount_value' => 100,
                'sync_inventory' => false,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    $order->refresh();
    $invoice->refresh();

    // Inventory should remain 40 (no double deduction on discount edit)
    expect($material->fresh()->stock)->toBe(40);
    expect((float) $order->discount_amount)->toBe(90.00)
        ->and((float) $order->order_total)->toBe(810.00);
    expect((float) $invoice->subtotal)->toBe(900.00)
        ->and((float) $invoice->discount_amount)->toBe(90.00)
        ->and((float) $invoice->total_amount)->toBe(810.00);
});

test('generating invoice for discounted order reflects item and order discounts in Inertia props', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Invoice View Client', 'phone' => '09170000005']);

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'discount_type' => 'fixed',
        'discount_value' => 75,
        'items' => [
            [
                'description' => 'Acrylic Logo',
                'quantity' => 1,
                'unit_price' => 1000,
                'discount_type' => 'percent',
                'discount_value' => 10, // 100 discount -> 900 net
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::firstOrFail();
    $invoiceResponse = $this->actingAs($user)->post(route('invoices.store'), ['order_id' => $order->id]);
    $invoice = Invoice::where('order_id', $order->id)->firstOrFail();
    $invoiceResponse->assertRedirect(route('invoices.show', $invoice->id));

    $this->actingAs($user)->get(route('invoices.show', $invoice->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Invoices/Show')
            ->where('invoice.subtotal', fn ($val) => (float) $val === 900.0)
            ->where('invoice.discount_amount', fn ($val) => (float) $val === 75.0)
            ->where('invoice.total_amount', fn ($val) => (float) $val === 825.0)
            ->where('invoice.order.items.0.discount_amount', fn ($val) => (float) $val === 100.0)
            ->where('invoice.order.items.0.total_price', fn ($val) => (float) $val === 900.0)
        );

    $this->actingAs($user)->get(route('orders.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Index')
            ->where('orders.0.discount_amount', fn ($val) => (float) $val === 75.0)
            ->where('orders.0.item_discounts_total', fn ($val) => (float) $val === 100.0)
        );
});

test('discount validation rejects negative, invalid type, over 100 percent, and excessive fixed discounts', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Validation Client', 'phone' => '09170000006']);

    // Negative values and invalid discount_type
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'discount_type' => 'bogus',
        'discount_value' => -10,
        'items' => [
            [
                'description' => 'Poster',
                'quantity' => 1,
                'unit_price' => 100,
                'discount_type' => 'bogus',
                'discount_value' => -5,
            ],
        ],
    ])->assertSessionHasErrors([
        'discount_type',
        'discount_value',
        'items.0.discount_type',
        'items.0.discount_value',
    ]);

    // Percentage > 100%
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'discount_type' => 'percent',
        'discount_value' => 105,
        'items' => [
            [
                'description' => 'Poster',
                'quantity' => 1,
                'unit_price' => 100,
                'discount_type' => 'percent',
                'discount_value' => 120,
            ],
        ],
    ])->assertSessionHasErrors(['discount_value', 'items.0.discount_value']);

    // Fixed item discount exceeding item gross
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'description' => 'Poster',
                'quantity' => 1,
                'unit_price' => 100,
                'discount_type' => 'fixed',
                'discount_value' => 150,
            ],
        ],
    ])->assertSessionHasErrors(['items.0.discount_value']);

    // Fixed order discount exceeding items subtotal
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'discount_type' => 'fixed',
        'discount_value' => 90,
        'items' => [
            [
                'description' => 'Poster',
                'quantity' => 1,
                'unit_price' => 100,
                'discount_type' => 'fixed',
                'discount_value' => 20, // net = 80 < order discount 90
            ],
        ],
    ])->assertSessionHasErrors(['discount_value']);
});

test('orders submitted without discount fields default cleanly to fixed zero', function () {
    $user = User::factory()->create();
    $customer = Customer::create(['name' => 'Legacy Client', 'phone' => '09170000007']);

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'description' => 'Standard Flyer',
                'quantity' => 2,
                'unit_price' => 150,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    expect($order->discount_type)->toBe('fixed')
        ->and((float) $order->discount_value)->toBe(0.00)
        ->and((float) $order->discount_amount)->toBe(0.00)
        ->and((float) $order->order_total)->toBe(300.00);

    $item = $order->items->firstOrFail();
    expect($item->discount_type)->toBe('fixed')
        ->and((float) $item->discount_value)->toBe(0.00)
        ->and((float) $item->discount_amount)->toBe(0.00)
        ->and((float) $item->total_price)->toBe(300.00);
});
