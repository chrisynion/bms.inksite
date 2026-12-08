<?php

use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Order;
use App\Models\User;

test('unauthenticated users cannot access global search', function () {
    $this->get(route('global-search', ['q' => 'test']))
        ->assertRedirect(route('login'));
});

test('admin user receives matching orders with totals, customers, and inventory items', function () {
    $admin = User::factory()->create(['role' => 'admin']);

    $customer = Customer::create([
        'name' => 'InkJet Studio',
        'company_name' => 'InkJet Advertising Co',
        'phone' => '09175551234',
    ]);

    $order = Order::create([
        'order_number' => 'ORD-INK-901',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'order_total' => 4250.50,
        'payment_status' => 'unpaid',
    ]);

    $item = InventoryItem::create([
        'name' => 'InkJet Glossy Vinyl Roll',
        'type' => 'Sticker',
        'form' => 'Roll',
        'price' => 35,
        'stock' => 6,
    ]);

    $this->actingAs($admin)
        ->getJson(route('global-search', ['q' => 'InkJet']))
        ->assertOk()
        ->assertJsonPath('orders.0.id', $order->id)
        ->assertJsonPath('orders.0.order_number', 'ORD-INK-901')
        ->assertJsonPath('orders.0.customer_name', 'InkJet Studio')
        ->assertJsonPath('orders.0.order_total', 4250.5)
        ->assertJsonPath('orders.0.url', route('orders.edit', $order->id))
        ->assertJsonPath('customers.0.id', $customer->id)
        ->assertJsonPath('customers.0.name', 'InkJet Studio')
        ->assertJsonPath('customers.0.url', route('customers.edit', $customer->id))
        ->assertJsonPath('inventory.0.id', $item->id)
        ->assertJsonPath('inventory.0.name', 'InkJet Glossy Vinyl Roll')
        ->assertJsonPath('inventory.0.stock', 6)
        ->assertJsonPath('inventory.0.url', route('inventory.edit', $item->id));
});

test('non-admin staff does not receive order totals in global search', function () {
    $staff = User::factory()->create(['role' => 'staff']);

    $customer = Customer::create([
        'name' => 'Acme Banners',
        'phone' => '09170009999',
    ]);

    $order = Order::create([
        'order_number' => 'ORD-STAFF-1',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'order_total' => 9800,
        'payment_status' => 'unpaid',
    ]);

    $this->actingAs($staff)
        ->getJson(route('global-search', ['q' => 'ORD-STAFF']))
        ->assertOk()
        ->assertJsonPath('orders.0.id', $order->id)
        ->assertJsonPath('orders.0.order_total', null);
});

test('global search returns empty groups when query is shorter than two characters', function () {
    $admin = User::factory()->create(['role' => 'admin']);

    Customer::create([
        'name' => 'Aardvark Signs',
        'phone' => '09171112233',
    ]);

    $this->actingAs($admin)
        ->getJson(route('global-search', ['q' => 'A']))
        ->assertOk()
        ->assertExactJson([
            'orders' => [],
            'customers' => [],
            'inventory' => [],
        ]);
});
