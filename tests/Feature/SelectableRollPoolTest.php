<?php

use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Order;
use App\Models\Service;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

function createTarpaulinSetup(): array
{
    $user = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create(['name' => 'Roll Client', 'phone' => '09170001111']);

    $roll33 = InventoryItem::create([
        'name' => 'Tarp 10oz 3.3ft',
        'form' => 'Roll',
        'price' => 15,
        'purchase_price' => 3000,
        'price_sqft' => 10,
        'roll_width' => 3.3,
        'roll_width_unit' => 'ft',
        'stock' => 200,
    ]);

    $roll45 = InventoryItem::create([
        'name' => 'Tarp 10oz 4.5ft',
        'form' => 'Roll',
        'price' => 18,
        'purchase_price' => 4000,
        'price_sqft' => 12,
        'roll_width' => 4.5,
        'roll_width_unit' => 'ft',
        'stock' => 200,
    ]);

    $ink = InventoryItem::create([
        'name' => 'Eco-Solvent Ink',
        'form' => 'ml',
        'price' => 2,
        'stock' => 500,
    ]);

    $service = Service::create(['name' => 'Tarpaulin Regular 10oz', 'price' => 25]);
    $service->inventoryItems()->sync([
        $roll33->id => ['quantity' => 1, 'is_selectable' => true],
        $roll45->id => ['quantity' => 1, 'is_selectable' => true],
        $ink->id => ['quantity' => 2, 'is_selectable' => false],
    ]);

    return compact('user', 'customer', 'roll33', 'roll45', 'ink', 'service');
}

test('creating and updating a service persists mixed fixed and selectable materials without duplicate pivots', function () {
    $user = User::factory()->create();
    $roll33 = InventoryItem::create(['name' => 'Tarp 3.3ft', 'form' => 'Roll', 'price' => 10, 'stock' => 100]);
    $roll45 = InventoryItem::create(['name' => 'Tarp 4.5ft', 'form' => 'Roll', 'price' => 12, 'stock' => 100]);
    $eyelets = InventoryItem::create(['name' => 'Eyelets', 'form' => 'Piece', 'price' => 1, 'stock' => 1000]);

    $this->actingAs($user)->post(route('services.store'), [
        'name' => 'Tarpaulin Regular 10oz',
        'price' => 25,
        'inventory' => [
            ['id' => $roll33->id, 'quantity' => 1, 'is_selectable' => true],
            ['id' => $roll45->id, 'quantity' => 1, 'is_selectable' => true],
            ['id' => $eyelets->id, 'quantity' => 4, 'is_selectable' => false],
            ['id' => $roll33->id, 'quantity' => 1, 'is_selectable' => true], // duplicate ID should sync cleanly
        ],
    ])->assertRedirect(route('services.index'));

    $service = Service::where('name', 'Tarpaulin Regular 10oz')->with('inventoryItems')->firstOrFail();
    expect($service->inventoryItems)->toHaveCount(3);
    expect((bool) $service->inventoryItems->firstWhere('id', $roll33->id)->pivot->is_selectable)->toBeTrue();
    expect((bool) $service->inventoryItems->firstWhere('id', $roll45->id)->pivot->is_selectable)->toBeTrue();
    expect((bool) $service->inventoryItems->firstWhere('id', $eyelets->id)->pivot->is_selectable)->toBeFalse();

    // Update mode and quantity
    $this->actingAs($user)->put(route('services.update', $service->id), [
        'name' => 'Tarpaulin Regular 10oz',
        'price' => 28,
        'inventory' => [
            ['id' => $roll33->id, 'quantity' => 1.5, 'is_selectable' => false],
            ['id' => $roll45->id, 'quantity' => 1, 'is_selectable' => true],
        ],
    ])->assertRedirect(route('services.index'));

    $service->refresh()->load('inventoryItems');
    expect($service->inventoryItems)->toHaveCount(2);
    expect((bool) $service->inventoryItems->firstWhere('id', $roll33->id)->pivot->is_selectable)->toBeFalse();
    expect((float) $service->inventoryItems->firstWhere('id', $roll33->id)->pivot->quantity)->toBe(1.5);
    expect((bool) $service->inventoryItems->firstWhere('id', $roll45->id)->pivot->is_selectable)->toBeTrue();
});

test('quote and pending orders allow blank roll selection, while transitioning to in_progress requires a roll', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'quote',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Banner Quote',
                'quantity' => 1,
                'width' => 3,
                'height' => 5,
                'unit_price' => 25,
                'selected_inventory_item_id' => null,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();

    expect($orderItem->selected_inventory_item_id)->toBeNull();
    expect($roll33->fresh()->stock)->toBe(200);
    expect($roll45->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(500);

    // Transitioning to in_progress without choosing a roll fails validation
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Banner Quote',
                'quantity' => 1,
                'width' => 3,
                'height' => 5,
                'unit_price' => 25,
                'selected_inventory_item_id' => null,
            ],
        ],
    ])->assertSessionHasErrors('items.0.selected_inventory_item_id');

    expect($order->fresh()->status)->toBe('quote');
});

test('in_progress order deducts only the selected roll plus fixed consumables', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll33->id,
                'description' => 'Store Banner',
                'quantity' => 2,
                'width' => 3,
                'height' => 5,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    // Selected roll: 3 * 5 * 2 * 1 = 30 deducted -> 170
    // Unselected roll: untouched -> 200
    // Fixed ink (non-roll): 2 * 2 = 4 deducted -> 496
    expect($roll33->fresh()->stock)->toBe(170);
    expect($roll45->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(496);
});

test('switching the selected roll on an in_progress order restores the old roll and deducts the new roll', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll33->id,
                'description' => 'Event Tarp',
                'quantity' => 1,
                'width' => 3,
                'height' => 4,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();

    expect($roll33->fresh()->stock)->toBe(188);
    expect($roll45->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(498);

    // Switch roll from 3.3ft to 4.5ft
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll45->id,
                'description' => 'Event Tarp',
                'quantity' => 1,
                'width' => 3,
                'height' => 4,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($roll33->fresh()->stock)->toBe(200);
    expect($roll45->fresh()->stock)->toBe(188);
    expect($ink->fresh()->stock)->toBe(498);
    expect($orderItem->fresh()->selected_inventory_item_id)->toBe($roll45->id);
});

test('reverting order status and deleting an order restore stock for the selected roll and fixed consumables', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll45->id,
                'description' => 'Outdoor Sign',
                'quantity' => 1,
                'width' => 4,
                'height' => 5,
                'unit_price' => 25,
            ],
        ],
    ]);

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();
    expect($roll45->fresh()->stock)->toBe(180);
    expect($ink->fresh()->stock)->toBe(498);

    // Revert to pending -> restores roll and ink
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll45->id,
                'description' => 'Outdoor Sign',
                'quantity' => 1,
                'width' => 4,
                'height' => 5,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($roll45->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(500);

    // Move back to ready (re-deducts), then delete order (restores)
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'ready',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll45->id,
                'description' => 'Outdoor Sign',
                'quantity' => 1,
                'width' => 4,
                'height' => 5,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($roll45->fresh()->stock)->toBe(180);
    expect($ink->fresh()->stock)->toBe(498);

    $this->actingAs($user)->delete(route('orders.destroy', $order->id));

    expect($roll33->fresh()->stock)->toBe(200);
    expect($roll45->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(500);
});

test('submitting a roll outside the service selectable pool fails validation', function () {
    ['user' => $user, 'customer' => $customer, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $unrelatedRoll = InventoryItem::create([
        'name' => 'Glossy Vinyl 4ft',
        'form' => 'Roll',
        'price' => 30,
        'stock' => 100,
    ]);

    // Unrelated inventory item rejected
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $unrelatedRoll->id,
                'description' => 'Wrong Roll',
                'quantity' => 1,
                'width' => 2,
                'height' => 3,
                'unit_price' => 25,
            ],
        ],
    ])->assertSessionHasErrors('items.0.selected_inventory_item_id');

    // Fixed (non-selectable) consumable on the same service is also rejected as a selectable roll
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $ink->id,
                'description' => 'Fixed Material Selected',
                'quantity' => 1,
                'width' => 2,
                'height' => 3,
                'unit_price' => 25,
            ],
        ],
    ])->assertSessionHasErrors('items.0.selected_inventory_item_id');
});

test('legacy already-deducted order can update unrelated fields without selecting a roll, while sync_inventory requires it', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'service' => $service] = createTarpaulinSetup();

    $order = Order::create([
        'order_number' => 'ORD-LEGROLL',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'order_total' => 300,
        'payment_status' => 'unpaid',
        'inventory_deducted' => true,
    ]);
    $orderItem = $order->items()->create([
        'service_id' => $service->id,
        'selected_inventory_item_id' => null,
        'description' => 'Legacy Tarp',
        'quantity' => 1,
        'width' => 3,
        'height' => 4,
        'unit_price' => 25,
        'total_price' => 300,
    ]);

    // Updating payment status/notes without touching item specs or checking sync_inventory succeeds
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'partial',
        'payments' => [
            [
                'payment_mode' => 'Cash',
                'amount' => 100,
                'payment_date' => now()->toDateString(),
            ],
        ],
        'order_notes' => 'Deposit paid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'selected_inventory_item_id' => null,
                'description' => 'Legacy Tarp',
                'quantity' => 1,
                'width' => 3,
                'height' => 4,
                'unit_price' => 25,
                'sync_inventory' => false,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($order->fresh()->payment_status)->toBe('partial');
    expect($roll33->fresh()->stock)->toBe(200);
    expect($roll45->fresh()->stock)->toBe(200);

    // Explicitly checking sync_inventory requires selecting a roll
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'partial',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'selected_inventory_item_id' => null,
                'description' => 'Legacy Tarp',
                'quantity' => 1,
                'width' => 3,
                'height' => 4,
                'unit_price' => 25,
                'sync_inventory' => true,
            ],
        ],
    ])->assertSessionHasErrors('items.0.selected_inventory_item_id');
});

test('order create and edit inertia props include safe roll metadata without leaking costs and prioritize selected roll for waste modal', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'roll45' => $roll45, 'ink' => $ink, 'service' => $service] = createTarpaulinSetup();

    $staff = User::factory()->create(['role' => 'staff']);

    // Check Orders/Create props for staff
    $this->actingAs($staff)->get(route('orders.create'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Create')
            ->has('services', 1)
            ->has('services.0.inventory_items', 3)
            ->where('services.0.inventory_items', function ($items) {
                $collection = collect($items);
                $roll = $collection->firstWhere('name', 'Tarp 10oz 3.3ft');

                return $roll !== null
                    && (float) $roll['roll_width'] === 3.3
                    && $roll['roll_width_unit'] === 'ft'
                    && (int) $roll['stock'] === 200
                    && (bool) $roll['pivot']['is_selectable'] === true
                    && ! array_key_exists('price', $roll)
                    && ! array_key_exists('purchase_price', $roll)
                    && ! array_key_exists('price_sqft', $roll);
            })
        );

    // Create order using roll45
    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'selected_inventory_item_id' => $roll45->id,
                'description' => 'Selected Roll Job',
                'quantity' => 1,
                'width' => 4,
                'height' => 5,
                'unit_price' => 25,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();

    // Check Orders/Edit props for staff
    $this->actingAs($staff)->get(route('orders.edit', $order->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Edit')
            ->where('order_item_materials.'.$orderItem->id, [$roll45->id, $ink->id])
            ->where('order_material_ids', [$roll45->id, $ink->id])
            ->where('order.items.0.selected_inventory_item', function ($selected) use ($roll45) {
                $data = collect($selected)->all();

                return $data['id'] === $roll45->id
                    && (float) $data['roll_width'] === 4.5
                    && $data['roll_width_unit'] === 'ft'
                    && ! array_key_exists('price', $data)
                    && ! array_key_exists('purchase_price', $data)
                    && ! array_key_exists('price_sqft', $data);
            })
            ->where('services.0.inventory_items', function ($items) use ($roll33) {
                $roll = collect($items)->firstWhere('id', $roll33->id);

                return $roll !== null
                    && ! array_key_exists('price', $roll)
                    && ! array_key_exists('purchase_price', $roll)
                    && ! array_key_exists('price_sqft', $roll);
            })
        );
});

test('switching from a selectable service to a non-selectable service clears selected_inventory_item_id and reconciles stock', function () {
    ['user' => $user, 'customer' => $customer, 'roll33' => $roll33, 'ink' => $ink, 'service' => $tarpService] = createTarpaulinSetup();

    $sheet = InventoryItem::create([
        'name' => 'A3 Cardstock',
        'form' => 'Sheet',
        'price' => 5,
        'stock' => 100,
    ]);
    $flyerService = Service::create(['name' => 'Flyer Print', 'price' => 20]);
    $flyerService->inventoryItems()->sync([
        $sheet->id => ['quantity' => 5, 'is_selectable' => false],
    ]);

    $this->actingAs($user)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $tarpService->id,
                'selected_inventory_item_id' => $roll33->id,
                'description' => 'Job 1',
                'quantity' => 1,
                'width' => 3,
                'height' => 4,
                'unit_price' => 25,
            ],
        ],
    ]);

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();

    expect($roll33->fresh()->stock)->toBe(188);
    expect($ink->fresh()->stock)->toBe(498);
    expect($sheet->fresh()->stock)->toBe(100);

    // Switch to flyerService (even if stale selected_inventory_item_id is sent, it must be cleared)
    $this->actingAs($user)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $flyerService->id,
                'selected_inventory_item_id' => $roll33->id,
                'description' => 'Job 1 Changed',
                'quantity' => 2,
                'unit_price' => 20,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($orderItem->fresh()->selected_inventory_item_id)->toBeNull();
    expect($roll33->fresh()->stock)->toBe(200);
    expect($ink->fresh()->stock)->toBe(500);
    expect($sheet->fresh()->stock)->toBe(90);
});
