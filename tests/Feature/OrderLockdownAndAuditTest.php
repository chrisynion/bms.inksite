<?php

use App\Models\Customer;
use App\Models\InventoryItem;
use App\Models\Invoice;
use App\Models\Order;
use App\Models\OrderAuditLog;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use App\Services\ReportingService;
use Inertia\Testing\AssertableInertia as Assert;

function createLockdownOrderSetup(string $status = 'in_progress', string $paymentStatus = 'unpaid'): array
{
    $admin = User::factory()->create(['role' => 'admin', 'name' => 'Admin Boss']);
    $staff = User::factory()->create(['role' => 'staff', 'name' => 'Staff Juan']);
    $customer = Customer::create(['name' => 'Acme Print Client', 'phone' => '09170009999']);
    $material = InventoryItem::create([
        'name' => 'Sticker Sheet A4',
        'form' => 'Sheet',
        'price' => 20,
        'stock' => 100,
    ]);
    $service = Service::create(['name' => 'Sticker Print', 'price' => 100]);
    $service->inventoryItems()->attach($material->id, ['quantity' => 5]);

    return compact('admin', 'staff', 'customer', 'material', 'service');
}

test('unauthenticated users are redirected from admin order, invoice, payment, and audit routes', function () {
    $customer = Customer::create(['name' => 'Guest Client', 'phone' => '09170000001']);
    $order = Order::create([
        'order_number' => 'ORD-AUTH01',
        'customer_id' => $customer->id,
        'status' => 'pending',
        'order_total' => 250,
        'payment_status' => 'unpaid',
    ]);
    $invoice = Invoice::create([
        'order_id' => $order->id,
        'invoice_number' => 'INV-AUTH01',
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(7)->toDateString(),
        'subtotal' => 250,
        'discount_amount' => 0,
        'total_amount' => 250,
        'status' => 'draft',
    ]);
    $payment = Payment::create([
        'invoice_id' => $invoice->id,
        'amount' => 100,
        'payment_method' => 'Cash',
        'payment_date' => now()->toDateString(),
    ]);

    $this->delete(route('orders.destroy', $order->id))->assertRedirect(route('login'));
    $this->post(route('orders.restore', $order->id))->assertRedirect(route('login'));
    $this->delete(route('invoices.destroy', $invoice->id))->assertRedirect(route('login'));
    $this->delete(route('payments.destroy', $payment->id))->assertRedirect(route('login'));
    $this->get(route('activity-logs.index'))->assertRedirect(route('login'));
});

test('non-admin staff receive 403 on delete, restore, and activity log endpoints', function () {
    ['admin' => $admin, 'staff' => $staff, 'customer' => $customer] = createLockdownOrderSetup();

    $order = Order::create([
        'order_number' => 'ORD-RBAC01',
        'customer_id' => $customer->id,
        'status' => 'pending',
        'order_total' => 500,
        'payment_status' => 'unpaid',
    ]);
    $invoice = Invoice::create([
        'order_id' => $order->id,
        'invoice_number' => 'INV-RBAC01',
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(7)->toDateString(),
        'subtotal' => 500,
        'discount_amount' => 0,
        'total_amount' => 500,
        'status' => 'draft',
    ]);
    $payment = Payment::create([
        'invoice_id' => $invoice->id,
        'amount' => 200,
        'payment_method' => 'Cash',
        'payment_date' => now()->toDateString(),
    ]);

    $this->actingAs($staff)->delete(route('orders.destroy', $order->id))->assertForbidden();
    $this->actingAs($staff)->delete(route('invoices.destroy', $invoice->id))->assertForbidden();
    $this->actingAs($staff)->delete(route('payments.destroy', $payment->id))->assertForbidden();
    $this->actingAs($staff)->get(route('activity-logs.index'))->assertForbidden();

    // Soft-delete as admin, then ensure staff still cannot restore
    $this->actingAs($admin)->delete(route('orders.destroy', $order->id))->assertRedirect();
    $this->actingAs($staff)->post(route('orders.restore', $order->id))->assertForbidden();

    expect($order->fresh()->trashed())->toBeTrue()
        ->and(Invoice::find($invoice->id))->not->toBeNull()
        ->and(Payment::find($payment->id))->not->toBeNull();
});

test('staff can create, edit, and cancel open orders with full audit diffs, then cancelled orders lock', function () {
    ['staff' => $staff, 'admin' => $admin, 'customer' => $customer, 'service' => $service, 'material' => $material] = createLockdownOrderSetup();

    // Staff creates an open order
    $this->actingAs($staff)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Vinyl Stickers',
                'quantity' => 2,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::with('items')->firstOrFail();
    $orderItem = $order->items->firstOrFail();

    expect($order->created_by)->toBe($staff->id)
        ->and($order->updated_by)->toBe($staff->id)
        ->and($material->fresh()->stock)->toBe(90);

    $createdLog = OrderAuditLog::where('order_id', $order->id)->where('action', 'created')->firstOrFail();
    expect($createdLog->user_id)->toBe($staff->id)
        ->and($createdLog->actor_name)->toBe($staff->name)
        ->and($createdLog->actor_role)->toBe('staff')
        ->and($createdLog->snapshot['order_total'])->toBe(200);

    // Saving unchanged order produces no noisy update log
    $this->actingAs($staff)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Vinyl Stickers',
                'quantity' => 2,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect(OrderAuditLog::where('order_id', $order->id)->count())->toBe(1);

    // Editing quantity, discount, and adding partial payment records accurate diff
    $this->actingAs($staff)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'partial',
        'discount_type' => 'fixed',
        'discount_value' => 50,
        'payments' => [
            [
                'payment_mode' => 'Cash',
                'amount' => 100,
                'payment_date' => now()->toDateString(),
                'reference_number' => 'OR-001',
            ],
        ],
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Vinyl Stickers',
                'quantity' => 3,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    $updatedLog = OrderAuditLog::where('order_id', $order->id)->where('action', 'updated')->firstOrFail();
    $changedFields = collect($updatedLog->changes)->pluck('field')->all();

    expect($changedFields)->toContain('order_total', 'discount_amount', 'payment_status', 'payment_amount', 'item_updated', 'payment_added');

    // Staff cancels the order -> logs 'cancelled' and locks it for staff
    $this->actingAs($staff)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'cancelled',
        'payment_status' => 'partial',
        'discount_type' => 'fixed',
        'discount_value' => 50,
        'payments' => [
            [
                'id' => $order->fresh()->payments()->first()->id,
                'payment_mode' => 'Cash',
                'amount' => 100,
                'payment_date' => now()->toDateString(),
                'reference_number' => 'OR-001',
            ],
        ],
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Vinyl Stickers',
                'quantity' => 3,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect(OrderAuditLog::where('order_id', $order->id)->where('action', 'cancelled')->exists())->toBeTrue();

    // Staff cannot modify cancelled order anymore
    $this->actingAs($staff)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'partial',
        'items' => [
            [
                'id' => $orderItem->id,
                'service_id' => $service->id,
                'description' => 'Vinyl Stickers',
                'quantity' => 3,
                'unit_price' => 100,
            ],
        ],
    ])->assertForbidden();

    // Admin CAN still edit cancelled order and sees audit_logs
    $this->actingAs($admin)->get(route('orders.edit', $order->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Edit')
            ->where('can_edit_order', true)
            ->where('is_locked_for_staff', true)
            ->where('can_delete_order', true)
            ->has('audit_logs', 3)
        );
});

test('staff are blocked from editing completed, cancelled, or paid orders and invoices or adding payments', function (string $status, string $paymentStatus) {
    ['staff' => $staff, 'admin' => $admin, 'customer' => $customer, 'service' => $service] = createLockdownOrderSetup();

    $order = Order::create([
        'order_number' => 'ORD-LCK-'.strtoupper($status).'-'.strtoupper($paymentStatus),
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => $status,
        'order_total' => 300,
        'payment_status' => $paymentStatus,
    ]);
    $item = $order->items()->create([
        'service_id' => $service->id,
        'description' => 'Locked Item',
        'quantity' => 3,
        'unit_price' => 100,
        'total_price' => 300,
    ]);
    $invoice = Invoice::create([
        'order_id' => $order->id,
        'invoice_number' => 'INV-LCK-'.strtoupper($status).'-'.strtoupper($paymentStatus),
        'issue_date' => now()->toDateString(),
        'due_date' => now()->addDays(7)->toDateString(),
        'subtotal' => 300,
        'discount_amount' => 0,
        'total_amount' => 300,
        'status' => $paymentStatus === 'paid' ? 'paid' : 'sent',
    ]);

    // Staff edit page shows read-only lock props and no audit_logs leakage
    $this->actingAs($staff)->get(route('orders.edit', $order->id))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Edit')
            ->where('can_edit_order', false)
            ->where('is_locked_for_staff', true)
            ->where('staff_lock_reason', fn ($val) => is_string($val) && $val !== '')
            ->where('can_delete_order', false)
            ->where('audit_logs', null)
        );

    // Staff mutating endpoints return 403
    $this->actingAs($staff)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'payment_status' => 'unpaid',
        'items' => [
            [
                'id' => $item->id,
                'service_id' => $service->id,
                'description' => 'Tampered',
                'quantity' => 1,
                'unit_price' => 1,
            ],
        ],
    ])->assertForbidden();

    $this->actingAs($staff)->put(route('invoices.update', $invoice->id), [
        'status' => 'draft',
        'due_date' => now()->addDays(14)->toDateString(),
    ])->assertForbidden();

    $this->actingAs($staff)->post(route('payments.store'), [
        'invoice_id' => $invoice->id,
        'amount' => 50,
        'payment_method' => 'Cash',
        'payment_date' => now()->toDateString(),
    ])->assertForbidden();

    // Admin can still update the locked order
    $this->actingAs($admin)->put(route('orders.update', $order->id), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => $status,
        'payment_status' => $paymentStatus,
        'order_notes' => 'Admin override note',
        'items' => [
            [
                'id' => $item->id,
                'service_id' => $service->id,
                'description' => 'Locked Item',
                'quantity' => 3,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.edit', $order->id));

    expect($order->fresh()->order_notes)->toBe('Admin override note');
})->with([
    'completed and paid' => ['completed', 'paid'],
    'cancelled and unpaid' => ['cancelled', 'unpaid'],
    'in_progress and paid' => ['in_progress', 'paid'],
]);

test('staff cannot view deleted orders archive via orders.index', function () {
    ['admin' => $admin, 'staff' => $staff, 'customer' => $customer] = createLockdownOrderSetup();

    $active = Order::create([
        'order_number' => 'ORD-ACTIVE-1',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'order_total' => 100,
        'payment_status' => 'unpaid',
    ]);
    $archived = Order::create([
        'order_number' => 'ORD-ARCHIVED-1',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'order_total' => 200,
        'payment_status' => 'unpaid',
    ]);

    $this->actingAs($admin)->delete(route('orders.destroy', $archived->id), [
        'deletion_reason' => 'Duplicate entry',
    ])->assertRedirect();

    $this->actingAs($staff)->get(route('orders.index', ['view' => 'deleted']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Index')
            ->where('filters.view', 'active')
            ->where('can_delete_orders', false)
            ->where('deleted_orders_count', 0)
            ->has('orders', 1)
            ->where('orders.0.id', $active->id)
        );
});

test('admin soft-delete and restore reconcile stock, reports, invoices, customers, and audit logs', function () {
    ['admin' => $admin, 'customer' => $customer, 'material' => $material, 'service' => $service] = createLockdownOrderSetup();

    // Create in_progress paid order -> deducts 2 * 5 = 10 sheets -> stock 90
    $this->actingAs($admin)->post(route('orders.store'), [
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'in_progress',
        'payment_status' => 'paid',
        'payments' => [
            [
                'payment_mode' => 'Cash',
                'amount' => 200,
                'payment_date' => now()->toDateString(),
            ],
        ],
        'items' => [
            [
                'service_id' => $service->id,
                'description' => 'Banner Order',
                'quantity' => 2,
                'unit_price' => 100,
            ],
        ],
    ])->assertRedirect(route('orders.index'));

    $order = Order::firstOrFail();
    expect($material->fresh()->stock)->toBe(90);

    $this->actingAs($admin)->post(route('invoices.store'), ['order_id' => $order->id]);
    $invoice = Invoice::where('order_id', $order->id)->firstOrFail();

    $reporting = app(ReportingService::class);
    $start = now()->startOfMonth()->toDateString();
    $end = now()->endOfMonth()->toDateString();
    expect($reporting->getFinancialSummary($start, $end)['order_payments_collected'])->toBe(200.0);

    // Soft delete with reason
    $this->actingAs($admin)->delete(route('orders.destroy', $order->id), [
        'deletion_reason' => 'Created by mistake during training',
    ])->assertRedirect();

    $deletedOrder = Order::withTrashed()->findOrFail($order->id);
    expect($deletedOrder->trashed())->toBeTrue()
        ->and($deletedOrder->deleted_by)->toBe($admin->id)
        ->and($deletedOrder->deletion_reason)->toBe('Created by mistake during training')
        ->and($material->fresh()->stock)->toBe(100);

    // Deleted audit log captures snapshot & reason
    $deleteLog = OrderAuditLog::where('order_id', $order->id)->where('action', 'deleted')->firstOrFail();
    expect($deleteLog->reason)->toBe('Created by mistake during training')
        ->and($deleteLog->snapshot['order_total'])->toBe(200);

    // Reporting excludes soft-deleted order payments
    expect($reporting->getFinancialSummary($start, $end)['order_payments_collected'])->toBe(0.0);

    // Invoices index hides invoice for soft-deleted order, show returns 404
    $this->actingAs($admin)->get(route('invoices.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Invoices/Index')
            ->has('invoices', 0)
            ->where('can_delete_invoices', true)
        );
    $this->actingAs($admin)->get(route('invoices.show', $invoice->id))->assertNotFound();

    // Deleting customer with soft-deleted order fails gracefully instead of SQL FK error
    $this->actingAs($admin)->delete(route('customers.destroy', $customer->id))
        ->assertRedirect()
        ->assertSessionHas('error');
    expect(Customer::find($customer->id))->not->toBeNull();

    // Admin sees archived order in Deleted Archive tab
    $this->actingAs($admin)->get(route('orders.index', ['view' => 'deleted']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Orders/Index')
            ->where('filters.view', 'deleted')
            ->where('deleted_orders_count', 1)
            ->has('orders', 1)
            ->where('orders.0.deletion_reason', 'Created by mistake during training')
            ->where('orders.0.deleted_by.name', $admin->name)
        );

    // Admin restores order -> clears deletion metadata, re-deducts stock, re-includes payments & invoice, logs 'restored'
    $this->actingAs($admin)->post(route('orders.restore', $order->id))->assertRedirect();

    $restoredOrder = Order::findOrFail($order->id);
    expect($restoredOrder->trashed())->toBeFalse()
        ->and($restoredOrder->deleted_by)->toBeNull()
        ->and($restoredOrder->deletion_reason)->toBeNull()
        ->and($material->fresh()->stock)->toBe(90)
        ->and($reporting->getFinancialSummary($start, $end)['order_payments_collected'])->toBe(200.0)
        ->and(OrderAuditLog::where('order_id', $order->id)->where('action', 'restored')->exists())->toBeTrue();

    $this->actingAs($admin)->get(route('invoices.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Invoices/Index')
            ->has('invoices', 1)
        );
});

test('admin activity logs page filters by action, user, search, and date range, and logs invoice and payment deletions', function () {
    ['admin' => $admin, 'staff' => $staff, 'customer' => $customer] = createLockdownOrderSetup();

    $order = Order::create([
        'order_number' => 'ORD-FILTER-99',
        'customer_id' => $customer->id,
        'order_date' => now()->toDateString(),
        'status' => 'pending',
        'order_total' => 400,
        'payment_status' => 'unpaid',
    ]);

    $this->actingAs($staff)->post(route('invoices.store'), ['order_id' => $order->id]);
    $invoice = Invoice::where('order_id', $order->id)->firstOrFail();

    $this->actingAs($staff)->post(route('payments.store'), [
        'invoice_id' => $invoice->id,
        'amount' => 150,
        'payment_method' => 'GCash',
        'payment_date' => now()->toDateString(),
    ])->assertRedirect();
    $payment = Payment::where('invoice_id', $invoice->id)->firstOrFail();

    $this->actingAs($admin)->delete(route('payments.destroy', $payment->id))->assertRedirect();
    $this->actingAs($admin)->delete(route('invoices.destroy', $invoice->id))->assertRedirect(route('invoices.index'));

    expect(OrderAuditLog::where('order_id', $order->id)->where('action', 'payment_deleted')->exists())->toBeTrue()
        ->and(OrderAuditLog::where('order_id', $order->id)->where('action', 'invoice_deleted')->exists())->toBeTrue();

    // Filter by action = payment_deleted
    $this->actingAs($admin)->get(route('activity-logs.index', [
        'action' => 'payment_deleted',
        'user_id' => $admin->id,
        'search' => 'ORD-FILTER-99',
        'date_from' => now()->toDateString(),
        'date_to' => now()->toDateString(),
    ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ActivityLogs/Index')
            ->has('logs.data', 1)
            ->where('logs.data.0.action', 'payment_deleted')
            ->where('logs.data.0.order_number', 'ORD-FILTER-99')
            ->where('logs.data.0.actor_name', $admin->name)
        );
});
