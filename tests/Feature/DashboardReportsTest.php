<?php

use App\Models\Customer;
use App\Models\Equipment;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPayment;
use App\Models\Service;
use App\Models\User;
use Carbon\Carbon;
use Inertia\Testing\AssertableInertia as Assert;

test('admin user receives full print shop reports on dashboard', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create([
        'name' => 'Northwind Print Co',
        'phone' => '09171234567',
    ]);

    $now = Carbon::now();

    // Recent in-progress order (On track)
    $order1 = Order::create([
        'order_number' => 'ORD-DASH-1',
        'customer_id' => $customer->id,
        'order_date' => $now->toDateString(),
        'status' => 'in_progress',
        'order_total' => 5000,
        'payment_status' => 'partial',
    ]);

    OrderPayment::create([
        'order_id' => $order1->id,
        'payment_mode' => 'Cash',
        'amount' => 1500,
        'payment_date' => $now->toDateString(),
    ]);

    OrderPayment::create([
        'order_id' => $order1->id,
        'payment_mode' => 'GCash',
        'amount' => 1000,
        'payment_date' => $now->toDateString(),
    ]);

    // Overdue pending order (8 days old -> At Risk / Over)
    Order::create([
        'order_number' => 'ORD-DASH-2',
        'customer_id' => $customer->id,
        'order_date' => $now->copy()->subDays(8)->toDateString(),
        'status' => 'pending',
        'order_total' => 2500,
        'payment_status' => 'unpaid',
    ]);

    $this->actingAs($admin)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->has('reports.pipeline', fn (Assert $pipeline) => $pipeline
                ->where('total_value', 7500)
                ->where('open_jobs_count', 2)
                ->where('at_risk_value', 2500)
                ->where('at_risk_count', 1)
                ->has('stages', 4)
                ->has('clients', 1)
                ->etc()
            )
            ->has('reports.revenue')
            ->has('reports.financial')
            ->has('reports.operations')
            ->has('reports.customers')
            ->has('reports.people')
            ->has('payment_summary', fn (Assert $ps) => $ps
                ->where('period', 'today')
                ->where('period_label', 'Today')
                ->where('default_mode', 'Cash')
                ->where('total', 2500)
                ->where('all_time_total', 2500)
                ->has('modes', 2)
                ->etc()
            )
        );
});

test('admin user can filter dashboard payment summary by week, month, and custom range', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create([
        'name' => 'Duration Client',
        'phone' => '09170001111',
    ]);

    $now = Carbon::now();
    $order = Order::create([
        'order_number' => 'ORD-DUR-1',
        'customer_id' => $customer->id,
        'order_date' => $now->toDateString(),
        'status' => 'in_progress',
        'order_total' => 5000,
        'payment_status' => 'partial',
    ]);

    // Payment today
    OrderPayment::create([
        'order_id' => $order->id,
        'payment_mode' => 'Cash',
        'amount' => 500,
        'payment_date' => $now->toDateString(),
    ]);

    // Payment 40 days ago (outside today/week/month)
    $oldDate = $now->copy()->subDays(40)->toDateString();
    OrderPayment::create([
        'order_id' => $order->id,
        'payment_mode' => 'Cash',
        'amount' => 1200,
        'payment_date' => $oldDate,
    ]);

    // Today only sees 500
    $this->actingAs($admin)
        ->get(route('dashboard', ['payment_period' => 'today']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('payment_summary.period', 'today')
            ->where('payment_summary.total', 500)
            ->where('payment_summary.all_time_total', 1700)
        );

    // Custom range covering oldDate..today sees 1700
    $this->actingAs($admin)
        ->get(route('dashboard', [
            'payment_period' => 'custom',
            'payment_start_date' => $oldDate,
            'payment_end_date' => $now->toDateString(),
        ]))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('payment_summary.period', 'custom')
            ->where('payment_summary.total', 1700)
        );
});

test('non-admin user does not receive restricted financial reports on dashboard', function () {
    $staff = User::factory()->create(['role' => 'staff']);

    $this->actingAs($staff)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->where('payment_summary', null)
            ->where('reports.revenue', null)
            ->where('reports.financial', null)
            ->where('reports.customers.total_outstanding_balance', null)
            ->where('reports.people.overtime_pay_this_month', null)
            ->has('reports.pipeline')
            ->where('reports.pipeline.kpis.active_pipeline.value', null)
            ->where('reports.pipeline.kpis.daily_revenue.value', null)
            ->where('reports.pipeline.kpis.overdue_jobs.value', null)
            ->has('reports.pipeline.revenue_volume_7d', 7, fn (Assert $day) => $day
                ->where('revenue', null)
                ->etc()
            )
            ->has('reports.operations')
        );
});

test('admin receives enriched pipeline kpis, 7-day trend, category breakdown, and cell metadata', function () {
    $admin = User::factory()->create(['role' => 'admin']);
    $customer = Customer::create([
        'name' => 'InkWorks Studio',
        'phone' => '09175550123',
    ]);

    $printer = Equipment::create([
        'name' => 'Tarpaulin / Large Format',
        'status' => 'operational',
    ]);

    $service = Service::create([
        'name' => 'Tarpaulin Printing',
        'price' => 350,
    ]);
    $service->equipment()->attach($printer->id, ['hours_used' => 1.5]);

    $now = Carbon::now();

    $activeOrder = Order::create([
        'order_number' => 'ORD-PIPE-101',
        'customer_id' => $customer->id,
        'order_date' => $now->toDateString(),
        'status' => 'in_progress',
        'order_total' => 2000,
        'payment_status' => 'partial',
    ]);

    OrderItem::create([
        'order_id' => $activeOrder->id,
        'service_id' => $service->id,
        'description' => '4x8 Tarpaulin Banner',
        'quantity' => 2,
        'unit_price' => 1000,
        'total_price' => 2000,
    ]);

    $overdueOrder = Order::create([
        'order_number' => 'ORD-PIPE-102',
        'customer_id' => $customer->id,
        'order_date' => $now->copy()->subDays(8)->toDateString(),
        'status' => 'pending',
        'order_total' => 1000,
        'payment_status' => 'unpaid',
    ]);

    OrderPayment::create([
        'order_id' => $activeOrder->id,
        'payment_mode' => 'Cash',
        'amount' => 1200,
        'payment_date' => $now->toDateString(),
    ]);

    $completedOrder = Order::create([
        'order_number' => 'ORD-PIPE-100',
        'customer_id' => $customer->id,
        'order_date' => $now->copy()->subDays(2)->toDateString(),
        'status' => 'completed',
        'order_total' => 1500,
        'payment_status' => 'paid',
    ]);

    $this->actingAs($admin)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('Dashboard')
            ->has('reports.pipeline', fn (Assert $pipeline) => $pipeline
                ->where('total_value', 3000)
                ->where('open_jobs_count', 2)
                ->where('has_real_revenue_volume_7d', true)
                ->where('has_real_category_breakdown', true)
                ->has('kpis.active_pipeline', fn (Assert $ap) => $ap
                    ->where('value', 3000)
                    ->where('open_jobs_count', 2)
                    ->has('sparkline', 7)
                    ->etc()
                )
                ->has('kpis.daily_revenue', fn (Assert $dr) => $dr
                    ->where('value', 1200)
                    ->where('completed_today_count', 1)
                    ->has('sparkline', 7)
                    ->etc()
                )
                ->has('kpis.avg_turnaround', fn (Assert $tat) => $tat
                    ->where('has_real_data', true)
                    ->whereType('avg_hours', 'integer|double')
                    ->has('sparkline', 7)
                    ->etc()
                )
                ->has('kpis.overdue_jobs', fn (Assert $ov) => $ov
                    ->where('count', 1)
                    ->where('value', 1000)
                    ->has('sparkline', 7)
                    ->etc()
                )
                ->has('revenue_volume_7d', 7)
                ->where('revenue_volume_7d.6.revenue', 1200)
                ->where('revenue_volume_7d.6.jobs', 1)
                ->has('category_breakdown', 1, fn (Assert $cat) => $cat
                    ->where('label', 'Tarpaulin / Large Format')
                    ->where('revenue', 2000)
                    ->where('jobs_count', 1)
                    ->where('pct', 100)
                )
                ->has('clients.0', fn (Assert $client) => $client
                    ->where('name', 'InkWorks Studio')
                    ->where('stages.in_progress.status_subtitle', 'Due today')
                    ->where('stages.in_progress.order_ids.0', $activeOrder->id)
                    ->where('stages.in_progress.order_numbers.0', 'ORD-PIPE-101')
                    ->where('stages.pending.status_subtitle', 'Overdue 2d')
                    ->where('stages.pending.order_ids.0', $overdueOrder->id)
                    ->where('stages.pending.order_numbers.0', 'ORD-PIPE-102')
                    ->etc()
                )
                ->etc()
            )
        );
});

test('non-admin staff sees zero revenue values on enriched pipeline breakdown', function () {
    $staff = User::factory()->create(['role' => 'staff']);
    $customer = Customer::create([
        'name' => 'Staff View Client',
        'phone' => '09171112233',
    ]);
    $service = Service::create([
        'name' => 'Sticker Die-Cut',
        'price' => 500,
    ]);
    $order = Order::create([
        'order_number' => 'ORD-STAFF-1',
        'customer_id' => $customer->id,
        'order_date' => Carbon::now()->toDateString(),
        'status' => 'in_progress',
        'order_total' => 500,
        'payment_status' => 'unpaid',
    ]);
    OrderItem::create([
        'order_id' => $order->id,
        'service_id' => $service->id,
        'description' => 'Vinyl Stickers',
        'quantity' => 1,
        'unit_price' => 500,
        'total_price' => 500,
    ]);

    $this->actingAs($staff)
        ->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('reports.pipeline.kpis.active_pipeline.value', null)
            ->where('reports.pipeline.kpis.daily_revenue.value', null)
            ->where('reports.pipeline.kpis.overdue_jobs.value', null)
            ->where('reports.pipeline.category_breakdown.0.label', 'Sticker Die-Cut')
            ->where('reports.pipeline.category_breakdown.0.revenue', null)
            ->where('reports.pipeline.category_breakdown.0.jobs_count', 1)
            ->has('reports.pipeline.revenue_volume_7d', 7, fn (Assert $day) => $day
                ->where('revenue', null)
                ->etc()
            )
        );
});
