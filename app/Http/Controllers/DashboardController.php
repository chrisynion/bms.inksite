<?php

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Equipment;
use App\Models\InventoryItem;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPayment;
use App\Models\Setting;
use App\Services\ReportingService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function __construct(protected ReportingService $reporting) {}

    public function index(Request $request)
    {
        $now = Carbon::now();
        $startOfMonth = $now->copy()->startOfMonth();
        $isAdmin = $request->user() && strtolower((string) $request->user()->role) === 'admin';

        // 1. Current Month Actual Income (Admin only)
        $currentMonthRevenue = 0.0;
        if ($isAdmin) {
            $currentMonthRevenue = (float) OrderPayment::whereHas('order', function ($q) {
                $q->where('status', '!=', 'cancelled');
            })
                ->whereBetween('payment_date', [$startOfMonth->toDateString(), $now->toDateString()])
                ->sum('amount');
        }

        // 2. Pending & Active Orders
        $pendingOrdersCount = Order::whereIn('status', ['quote', 'pending'])->count();
        $activeOrdersCount = Order::whereIn('status', ['in_progress', 'ready'])->count();
        $totalCustomers = Customer::count();

        // 3. Recent Orders (Last 5)
        $recentOrders = Order::with('customer')
            ->orderBy('created_at', 'desc')
            ->take(5)
            ->get();

        // 4. Low Stock Alerts (Stock <= 10)
        $lowStockItems = InventoryItem::where('stock', '<=', 10)
            ->orderBy('stock', 'asc')
            ->take(8)
            ->get();

        // 5. Account Balances (Admin only)
        $accountBalances = $isAdmin ? $this->reporting->getAccountBalances() : [];

        // 6. Top 10 Bought Services
        $topServices = OrderItem::whereHas('order', function ($q) {
            $q->where('status', '!=', 'cancelled');
        })
            ->whereNotNull('service_id')
            ->with('service')
            ->selectRaw('service_id, COUNT(*) as orders_count, SUM(quantity) as total_quantity')
            ->groupBy('service_id')
            ->orderByDesc('total_quantity')
            ->take(10)
            ->get();

        $metrics = [
            'pending_orders_count' => $pendingOrdersCount,
            'active_orders_count' => $activeOrdersCount,
            'total_customers' => $totalCustomers,
        ];

        if ($isAdmin) {
            $metrics['current_month_revenue'] = $currentMonthRevenue;
        }

        return Inertia::render('Dashboard', [
            'metrics' => $metrics,
            'recent_orders' => $recentOrders,
            'low_stock_items' => $lowStockItems,
            'account_balances' => $accountBalances,
            'top_services' => $topServices,
            'payment_summary' => $isAdmin ? $this->buildPaymentSummary($request, $now) : null,
            'reports' => $this->buildPrintShopReports($now, $isAdmin, $accountBalances),
        ]);
    }

    private function resolvePaymentPeriod(Request $request, Carbon $now): array
    {
        $period = strtolower((string) $request->query('payment_period', 'today'));
        if (! in_array($period, ['today', 'week', 'month', 'custom'], true)) {
            $period = 'today';
        }

        if ($period === 'week') {
            $start = $now->copy()->startOfWeek();
            $end = $now->copy()->endOfWeek();
            $label = 'This Week';
        } elseif ($period === 'month') {
            $start = $now->copy()->startOfMonth();
            $end = $now->copy()->endOfMonth();
            $label = 'This Month';
        } elseif ($period === 'custom') {
            try {
                $rawStart = $request->query('payment_start_date');
                $rawEnd = $request->query('payment_end_date');
                $start = $rawStart ? Carbon::parse($rawStart)->startOfDay() : $now->copy()->startOfDay();
                $end = $rawEnd ? Carbon::parse($rawEnd)->endOfDay() : $now->copy()->endOfDay();
                if ($start->gt($end)) {
                    [$start, $end] = [$end->copy()->startOfDay(), $start->copy()->endOfDay()];
                }
                $label = $start->format('M j').' – '.$end->format('M j, Y');
            } catch (\Throwable $e) {
                $period = 'today';
                $start = $now->copy()->startOfDay();
                $end = $now->copy()->endOfDay();
                $label = 'Today';
            }
        } else {
            $start = $now->copy()->startOfDay();
            $end = $now->copy()->endOfDay();
            $label = 'Today';
        }

        return [
            'period' => $period,
            'label' => $label,
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
        ];
    }

    private function buildPaymentSummary(Request $request, Carbon $now): array
    {
        $range = $this->resolvePaymentPeriod($request, $now);
        $settings = Setting::where('key', 'payment_modes')->first();
        $configuredModes = $settings ? json_decode($settings->value, true) : [];

        $modesMap = [];
        if (is_array($configuredModes)) {
            foreach ($configuredModes as $mode) {
                $name = is_array($mode) && isset($mode['name'])
                    ? (string) $mode['name']
                    : (is_string($mode) ? $mode : null);
                if ($name && ! isset($modesMap[$name])) {
                    $modesMap[$name] = [
                        'name' => $name,
                        'total' => 0.0,
                        'count' => 0,
                        'all_time_total' => 0.0,
                        'all_time_count' => 0,
                    ];
                }
            }
        }

        $baseQuery = OrderPayment::whereHas('order', fn ($q) => $q->where('status', '!=', 'cancelled'));

        $periodRows = (clone $baseQuery)
            ->whereDate('payment_date', '>=', $range['start_date'])
            ->whereDate('payment_date', '<=', $range['end_date'])
            ->selectRaw('payment_mode, SUM(amount) as total, COUNT(*) as count')
            ->groupBy('payment_mode')
            ->get();

        foreach ($periodRows as $row) {
            $name = (string) ($row->payment_mode ?: 'Cash');
            if (! isset($modesMap[$name])) {
                $modesMap[$name] = [
                    'name' => $name,
                    'total' => 0.0,
                    'count' => 0,
                    'all_time_total' => 0.0,
                    'all_time_count' => 0,
                ];
            }
            $modesMap[$name]['total'] += (float) $row->total;
            $modesMap[$name]['count'] += (int) $row->count;
        }

        $allTimeRows = (clone $baseQuery)
            ->selectRaw('payment_mode, SUM(amount) as total, COUNT(*) as count')
            ->groupBy('payment_mode')
            ->get();

        foreach ($allTimeRows as $row) {
            $name = (string) ($row->payment_mode ?: 'Cash');
            if (! isset($modesMap[$name])) {
                $modesMap[$name] = [
                    'name' => $name,
                    'total' => 0.0,
                    'count' => 0,
                    'all_time_total' => 0.0,
                    'all_time_count' => 0,
                ];
            }
            $modesMap[$name]['all_time_total'] += (float) $row->total;
            $modesMap[$name]['all_time_count'] += (int) $row->count;
        }

        if (empty($modesMap)) {
            $modesMap['Cash'] = [
                'name' => 'Cash',
                'total' => 0.0,
                'count' => 0,
                'all_time_total' => 0.0,
                'all_time_count' => 0,
            ];
        }

        $modes = array_values($modesMap);
        $defaultMode = 'Cash';
        foreach ($modes as $m) {
            if (strcasecmp($m['name'], 'Cash') === 0) {
                $defaultMode = $m['name'];
                break;
            }
        }
        if (collect($modes)->every(fn ($m) => strcasecmp($m['name'], $defaultMode) !== 0)) {
            $defaultMode = $modes[0]['name'];
        }

        // Put default mode (Cash) first, then sort remaining by all_time_total desc
        usort($modes, function ($a, $b) use ($defaultMode) {
            if ($a['name'] === $defaultMode) {
                return -1;
            }
            if ($b['name'] === $defaultMode) {
                return 1;
            }

            return $b['all_time_total'] <=> $a['all_time_total'];
        });

        $periodTotal = (float) collect($modes)->sum('total');
        $periodCount = (int) collect($modes)->sum('count');
        $allTimeTotal = (float) collect($modes)->sum('all_time_total');
        $allTimeCount = (int) collect($modes)->sum('all_time_count');

        return [
            'period' => $range['period'],
            'period_label' => $range['label'],
            'start_date' => $range['start_date'],
            'end_date' => $range['end_date'],
            'default_mode' => $defaultMode,
            'total' => $periodTotal,
            'count' => $periodCount,
            'all_time_total' => $allTimeTotal,
            'all_time_count' => $allTimeCount,
            'modes' => $modes,
        ];
    }

    private function buildPrintShopReports(Carbon $now, bool $isAdmin, array $accountBalances): array
    {
        $startOfMonth = $now->copy()->startOfMonth();
        $prevStart = $now->copy()->subMonthNoOverflow()->startOfMonth();
        $prevEnd = $now->copy()->subMonthNoOverflow()->endOfMonth();

        return [
            'period_label' => $now->format('F Y'),
            'pipeline' => $this->buildPipelineReport($now, $startOfMonth, $prevStart, $prevEnd, $isAdmin),
            'revenue' => $isAdmin ? $this->buildRevenueReport($now, $startOfMonth, $prevStart, $prevEnd) : null,
            'financial' => $isAdmin ? $this->buildFinancialReport($now, $startOfMonth, $accountBalances) : null,
            'operations' => $this->buildOperationsReport($now, $startOfMonth, $isAdmin),
            'customers' => $this->buildCustomersReport($startOfMonth, $isAdmin),
            'people' => $this->buildPeopleReport($now, $startOfMonth, $isAdmin),
        ];
    }

    private function computeOrderAgeDays(Order $order, Carbon $now): int
    {
        $refDate = $order->order_date ?? $order->created_at;
        if (! $refDate) {
            return 0;
        }

        return max(0, (int) Carbon::parse($refDate)->startOfDay()->diffInDays($now->copy()->startOfDay(), false));
    }

    private function computeOrderAgeHours(Order $order, Carbon $now): int
    {
        if ($order->order_date) {
            $orderDate = Carbon::parse($order->order_date);
            $refDateTime = $order->created_at && $orderDate->isSameDay($order->created_at)
                ? $order->created_at
                : $orderDate->startOfDay();
        } else {
            $refDateTime = $order->created_at;
        }

        if (! $refDateTime) {
            return 0;
        }

        return max(0, (int) Carbon::parse($refDateTime)->diffInHours($now, false));
    }

    private function classifyJobHealth(string $status, int $ageDays): string
    {
        if ($status === 'ready' || $status === 'completed') {
            return 'on';
        }
        if ($ageDays >= 7) {
            return 'over';
        }
        if ($ageDays >= 4) {
            return 'watch';
        }

        return 'on';
    }

    private function worstHealth(?string $current, string $incoming): string
    {
        $rank = ['on' => 1, 'watch' => 2, 'over' => 3];
        if (! $current || ($rank[$incoming] ?? 0) > ($rank[$current] ?? 0)) {
            return $incoming;
        }

        return $current;
    }

    private function buildPipelineReport(Carbon $now, Carbon $startOfMonth, Carbon $prevStart, Carbon $prevEnd, bool $isAdmin = false): array
    {
        $stageDefs = [
            'quote' => ['label' => 'Quote', 'weight' => 0.25],
            'pending' => ['label' => 'Queued', 'weight' => 0.60],
            'in_progress' => ['label' => 'Printing', 'weight' => 0.85],
            'ready' => ['label' => 'Ready', 'weight' => 0.95],
        ];

        $openOrders = Order::with(['customer', 'items.service.equipment'])
            ->whereIn('status', array_keys($stageDefs))
            ->get();

        $totalValue = 0.0;
        $weightedValue = 0.0;
        $atRiskValue = 0.0;
        $atRiskCount = 0;

        $stageBuckets = [];
        foreach ($stageDefs as $key => $meta) {
            $stageBuckets[$key] = ['key' => $key, 'label' => $meta['label'], 'value' => 0.0, 'count' => 0];
        }

        $emptyStageCell = fn () => [
            'value' => 0.0,
            'count' => 0,
            'health' => null,
            'max_age_days' => 0,
            'max_age_hours' => 0,
            'status_subtitle' => '',
            'order_ids' => [],
            'order_numbers' => [],
        ];

        $clientRows = [];
        $categoryBuckets = [];

        foreach ($openOrders as $order) {
            $val = (float) ($order->order_total ?? 0);
            $status = $order->status;
            $ageDays = $this->computeOrderAgeDays($order, $now);
            $ageHours = $this->computeOrderAgeHours($order, $now);
            $health = $this->classifyJobHealth($status, $ageDays);

            $totalValue += $val;
            $weightedValue += $val * ($stageDefs[$status]['weight'] ?? 0.5);

            if ($health === 'over') {
                $atRiskValue += $val;
                $atRiskCount++;
            }

            $stageBuckets[$status]['value'] += $val;
            $stageBuckets[$status]['count']++;

            $custId = $order->customer_id ?? 0;
            $custName = $order->customer?->name ?? 'Walk-in Client';

            if (! isset($clientRows[$custId])) {
                $clientRows[$custId] = [
                    'customer_id' => $custId,
                    'name' => $custName,
                    'total_value' => 0.0,
                    'total_jobs' => 0,
                    'stages' => [
                        'quote' => $emptyStageCell(),
                        'pending' => $emptyStageCell(),
                        'in_progress' => $emptyStageCell(),
                        'ready' => $emptyStageCell(),
                    ],
                ];
            }

            $clientRows[$custId]['total_value'] += $val;
            $clientRows[$custId]['total_jobs']++;
            $cell = &$clientRows[$custId]['stages'][$status];
            $cell['value'] += $val;
            $cell['count']++;
            $cell['health'] = $this->worstHealth($cell['health'], $health);
            $cell['max_age_days'] = max($cell['max_age_days'], $ageDays);
            $cell['max_age_hours'] = max($cell['max_age_hours'], $ageHours);
            if (count($cell['order_ids']) < 3) {
                $cell['order_ids'][] = $order->id;
                $cell['order_numbers'][] = $order->order_number ?: '#'.str_pad((string) $order->id, 4, '0', STR_PAD_LEFT);
            }
            unset($cell);

            foreach ($order->items as $item) {
                $catLabel = $item->service?->equipment?->first()?->name;
                if (! $catLabel && is_array($item->service?->tags)) {
                    foreach ($item->service->tags as $tag) {
                        if (is_string($tag) && trim($tag) !== '') {
                            $catLabel = trim($tag);
                            break;
                        }
                    }
                }
                if (! $catLabel && $item->service?->name) {
                    $catLabel = $item->service->name;
                }
                if (! $catLabel && is_string($item->description) && trim($item->description) !== '') {
                    $trimmed = trim($item->description);
                    $catLabel = mb_strlen($trimmed) > 28 ? mb_substr($trimmed, 0, 25).'...' : $trimmed;
                }
                if (! $catLabel) {
                    $catLabel = 'Custom Print';
                }

                $itemRev = (float) ($item->total_price ?: ((float) $item->quantity * (float) $item->unit_price));
                if (! isset($categoryBuckets[$catLabel])) {
                    $categoryBuckets[$catLabel] = [
                        'label' => $catLabel,
                        'revenue' => 0.0,
                        'order_ids' => [],
                    ];
                }
                $categoryBuckets[$catLabel]['revenue'] += $itemRev;
                $categoryBuckets[$catLabel]['order_ids'][$order->id] = true;
            }
        }

        foreach ($clientRows as &$clientRow) {
            foreach ($clientRow['stages'] as $stageKey => &$stageCell) {
                if ($stageCell['count'] <= 0) {
                    continue;
                }

                $cellHealth = $stageCell['health'] ?? 'on';
                $maxAgeDays = $stageCell['max_age_days'];
                $maxAgeHours = $stageCell['max_age_hours'];

                if ($cellHealth === 'over') {
                    if ($maxAgeHours >= 144 && $maxAgeHours < 168) {
                        $overdueHours = max(1, $maxAgeHours - 144);
                        $stageCell['status_subtitle'] = "Overdue {$overdueHours}h";
                    } else {
                        $overdueDays = max(1, $maxAgeDays - 6);
                        $stageCell['status_subtitle'] = "Overdue {$overdueDays}d";
                    }
                } elseif ($stageKey === 'ready') {
                    $stageCell['status_subtitle'] = 'Ready for pickup';
                } elseif ($cellHealth === 'watch') {
                    $stageCell['status_subtitle'] = "Watch · {$maxAgeDays}d";
                } elseif ($maxAgeDays === 0) {
                    $stageCell['status_subtitle'] = 'Due today';
                } else {
                    $stageCell['status_subtitle'] = "{$maxAgeDays}d active";
                }
            }
            unset($stageCell);
        }
        unset($clientRow);

        $stagesList = array_map(function ($bucket) use ($totalValue) {
            $bucket['pct'] = $totalValue > 0 ? round(($bucket['value'] / $totalValue) * 100) : 0;

            return $bucket;
        }, array_values($stageBuckets));

        usort($stagesList, fn ($a, $b) => $b['value'] <=> $a['value']);

        $clientsList = array_values($clientRows);
        usort($clientsList, fn ($a, $b) => $b['total_value'] <=> $a['total_value']);
        $clientsList = array_slice($clientsList, 0, 12);

        $thisMonthCreated = (float) Order::where('status', '!=', 'cancelled')
            ->whereBetween('order_date', [$startOfMonth->toDateString(), $now->toDateString()])
            ->sum('order_total');

        $prevMonthCreated = (float) Order::where('status', '!=', 'cancelled')
            ->whereBetween('order_date', [$prevStart->toDateString(), $prevEnd->toDateString()])
            ->sum('order_total');

        $vsLastMonthPct = $prevMonthCreated > 0
            ? round((($thisMonthCreated - $prevMonthCreated) / $prevMonthCreated) * 100)
            : null;

        // 7-Day Revenue vs. Job Volume (grouped in PHP for MySQL + SQLite parity)
        $fourteenDaysStart = $now->copy()->subDays(13)->toDateString();
        $todayDateStr = $now->toDateString();

        $payments14d = $isAdmin
            ? OrderPayment::whereHas('order', fn ($q) => $q->where('status', '!=', 'cancelled'))
                ->whereDate('payment_date', '>=', $fourteenDaysStart)
                ->whereDate('payment_date', '<=', $todayDateStr)
                ->get(['amount', 'payment_date'])
            : collect();

        $revenueByDay = [];
        foreach ($payments14d as $payment) {
            if (! $payment->payment_date) {
                continue;
            }
            $dateKey = Carbon::parse($payment->payment_date)->toDateString();
            $revenueByDay[$dateKey] = ($revenueByDay[$dateKey] ?? 0.0) + (float) $payment->amount;
        }

        $completed14d = Order::where('status', 'completed')
            ->where('updated_at', '>=', $now->copy()->subDays(13)->startOfDay())
            ->where('updated_at', '<=', $now->copy()->endOfDay())
            ->get(['id', 'updated_at']);

        $completedByDay = [];
        foreach ($completed14d as $ord) {
            if (! $ord->updated_at) {
                continue;
            }
            $dateKey = $ord->updated_at->toDateString();
            $completedByDay[$dateKey] = ($completedByDay[$dateKey] ?? 0) + 1;
        }

        $revenueVolume7d = [];
        $hasRealRevenueVolume7d = false;
        for ($i = 6; $i >= 0; $i--) {
            $day = $now->copy()->subDays($i);
            $dateStr = $day->toDateString();
            $dayRev = (float) ($revenueByDay[$dateStr] ?? 0.0);
            $dayJobs = (int) ($completedByDay[$dateStr] ?? 0);
            if (($isAdmin && $dayRev > 0) || $dayJobs > 0) {
                $hasRealRevenueVolume7d = true;
            }
            $revenueVolume7d[] = [
                'date' => $dateStr,
                'label' => $day->format('D'),
                'full_label' => $day->format('M j'),
                'revenue' => $isAdmin ? round($dayRev, 2) : null,
                'jobs' => $dayJobs,
            ];
        }

        // Top KPI Summary Strip metrics
        $orders14d = Order::where('status', '!=', 'cancelled')
            ->where(function ($q) use ($fourteenDaysStart, $todayDateStr, $now) {
                $q->whereBetween('order_date', [$fourteenDaysStart, $todayDateStr])
                    ->orWhere(function ($sub) use ($now) {
                        $sub->whereNull('order_date')
                            ->where('created_at', '>=', $now->copy()->subDays(13)->startOfDay());
                    });
            })
            ->get(['id', 'order_date', 'created_at', 'order_total']);

        $createdValByDay = [];
        $createdCountByDay = [];
        foreach ($orders14d as $ord) {
            $ref = $ord->order_date ?? $ord->created_at;
            if (! $ref) {
                continue;
            }
            $dateKey = Carbon::parse($ref)->toDateString();
            $createdValByDay[$dateKey] = ($createdValByDay[$dateKey] ?? 0.0) + (float) ($ord->order_total ?? 0);
            $createdCountByDay[$dateKey] = ($createdCountByDay[$dateKey] ?? 0) + 1;
        }

        $curr7dPipeline = 0.0;
        $prev7dPipeline = 0.0;
        $activePipelineSparkline = [];
        $curr7dRevMetric = 0.0;
        $prev7dRevMetric = 0.0;
        $dailyRevSparkline = [];

        for ($i = 13; $i >= 0; $i--) {
            $dateStr = $now->copy()->subDays($i)->toDateString();
            $pipelineMetric = $isAdmin
                ? (float) ($createdValByDay[$dateStr] ?? 0.0)
                : (float) ($createdCountByDay[$dateStr] ?? 0);
            $revMetric = $isAdmin
                ? (float) ($revenueByDay[$dateStr] ?? 0.0)
                : (float) ($completedByDay[$dateStr] ?? 0);

            if ($i <= 6) {
                $curr7dPipeline += $pipelineMetric;
                $curr7dRevMetric += $revMetric;
                $activePipelineSparkline[] = round($pipelineMetric, 2);
                $dailyRevSparkline[] = round($revMetric, 2);
            } else {
                $prev7dPipeline += $pipelineMetric;
                $prev7dRevMetric += $revMetric;
            }
        }

        $activePipelineDeltaPct = $prev7dPipeline > 0
            ? round((($curr7dPipeline - $prev7dPipeline) / $prev7dPipeline) * 100, 1)
            : null;

        $dailyRevDeltaPct = $prev7dRevMetric > 0
            ? round((($curr7dRevMetric - $prev7dRevMetric) / $prev7dRevMetric) * 100, 1)
            : null;

        // Average Turnaround Time (completed orders over last 30 days)
        $completed30d = Order::where('status', 'completed')
            ->where('updated_at', '>=', $now->copy()->subDays(29)->startOfDay())
            ->where('updated_at', '<=', $now->copy()->endOfDay())
            ->get(['id', 'order_date', 'created_at', 'updated_at']);

        $turnaroundAllHours = [];
        $turnaroundHoursByDay = [];
        $turnaroundCurr7d = [];
        $turnaroundPrev7d = [];
        $sevenDaysStartBoundary = $now->copy()->subDays(6)->startOfDay();
        $fourteenDaysStartBoundary = $now->copy()->subDays(13)->startOfDay();

        foreach ($completed30d as $ord) {
            if (! $ord->updated_at) {
                continue;
            }
            if ($ord->order_date) {
                $orderDate = Carbon::parse($ord->order_date);
                $startAt = $ord->created_at && $orderDate->isSameDay($ord->created_at)
                    ? $ord->created_at
                    : $orderDate->startOfDay();
            } else {
                $startAt = $ord->created_at ?? $ord->updated_at;
            }

            $hours = max(1, (int) Carbon::parse($startAt)->diffInHours($ord->updated_at, false));
            $turnaroundAllHours[] = $hours;
            $dayKey = $ord->updated_at->toDateString();
            $turnaroundHoursByDay[$dayKey][] = $hours;

            if ($ord->updated_at->gte($sevenDaysStartBoundary)) {
                $turnaroundCurr7d[] = $hours;
            } elseif ($ord->updated_at->gte($fourteenDaysStartBoundary)) {
                $turnaroundPrev7d[] = $hours;
            }
        }

        $hasTurnaroundData = count($turnaroundAllHours) > 0;
        $avgTurnaroundHours = $hasTurnaroundData
            ? round(array_sum($turnaroundAllHours) / count($turnaroundAllHours), 1)
            : null;
        $avgTurnaroundDays = $avgTurnaroundHours !== null
            ? round($avgTurnaroundHours / 24, 1)
            : null;

        $turnaroundDeltaPct = null;
        if (count($turnaroundCurr7d) > 0 && count($turnaroundPrev7d) > 0) {
            $currAvg = array_sum($turnaroundCurr7d) / count($turnaroundCurr7d);
            $prevAvg = array_sum($turnaroundPrev7d) / count($turnaroundPrev7d);
            if ($prevAvg > 0) {
                $turnaroundDeltaPct = round((($currAvg - $prevAvg) / $prevAvg) * 100, 1);
            }
        }

        $turnaroundSparkline = [];
        if ($hasTurnaroundData) {
            for ($i = 6; $i >= 0; $i--) {
                $dayKey = $now->copy()->subDays($i)->toDateString();
                $dayList = $turnaroundHoursByDay[$dayKey] ?? [];
                $turnaroundSparkline[] = count($dayList) > 0
                    ? round(array_sum($dayList) / count($dayList), 1)
                    : $avgTurnaroundHours;
            }
        }

        // Overdue Jobs 7-day trend
        $sevenDaysAgoStart = $now->copy()->subDays(7)->startOfDay();
        $prevOverdueCount = 0;
        foreach ($openOrders as $order) {
            if ($order->status === 'ready' || $order->status === 'completed') {
                continue;
            }
            $ref = $order->order_date ?? $order->created_at;
            if (! $ref) {
                continue;
            }
            $refStart = Carbon::parse($ref)->startOfDay();
            if ($refStart->lte($sevenDaysAgoStart) && $refStart->diffInDays($sevenDaysAgoStart, false) >= 7) {
                $prevOverdueCount++;
            }
        }

        $overdueSparkline = [];
        for ($i = 6; $i >= 0; $i--) {
            $dayStart = $now->copy()->subDays($i)->startOfDay();
            $dayOverdue = 0;
            foreach ($openOrders as $order) {
                if ($order->status === 'ready' || $order->status === 'completed') {
                    continue;
                }
                $ref = $order->order_date ?? $order->created_at;
                if (! $ref) {
                    continue;
                }
                $refStart = Carbon::parse($ref)->startOfDay();
                if ($refStart->lte($dayStart) && $refStart->diffInDays($dayStart, false) >= 7) {
                    $dayOverdue++;
                }
            }
            $overdueSparkline[] = $dayOverdue;
        }

        $overdueDeltaPct = $prevOverdueCount > 0
            ? round((($atRiskCount - $prevOverdueCount) / $prevOverdueCount) * 100, 1)
            : null;

        // Print Category / Machine Breakdown
        $categoryList = array_values($categoryBuckets);
        usort($categoryList, function ($a, $b) {
            $revCmp = $b['revenue'] <=> $a['revenue'];

            return $revCmp !== 0 ? $revCmp : count($b['order_ids']) <=> count($a['order_ids']);
        });

        if (count($categoryList) > 4) {
            $topFourCats = array_slice($categoryList, 0, 4);
            $otherCats = array_slice($categoryList, 4);
            $otherOrderIds = [];
            $otherRevenue = 0.0;
            foreach ($otherCats as $cat) {
                $otherRevenue += $cat['revenue'];
                $otherOrderIds += $cat['order_ids'];
            }
            $topFourCats[] = [
                'label' => 'Other Print Jobs',
                'revenue' => $otherRevenue,
                'order_ids' => $otherOrderIds,
            ];
            $categoryList = $topFourCats;
        }

        $totalCatRevenue = array_sum(array_column($categoryList, 'revenue'));
        $totalCatJobs = array_sum(array_map(fn ($c) => count($c['order_ids']), $categoryList));

        $categoryBreakdown = array_map(function ($cat) use ($totalCatRevenue, $totalCatJobs, $isAdmin) {
            $jobsCount = count($cat['order_ids']);
            if ($totalCatRevenue > 0) {
                $pct = (int) round(($cat['revenue'] / $totalCatRevenue) * 100);
            } elseif ($totalCatJobs > 0) {
                $pct = (int) round(($jobsCount / $totalCatJobs) * 100);
            } else {
                $pct = 0;
            }

            return [
                'label' => $cat['label'],
                'revenue' => $isAdmin ? round($cat['revenue'], 2) : null,
                'jobs_count' => $jobsCount,
                'pct' => $pct,
            ];
        }, $categoryList);

        return [
            'total_value' => $totalValue,
            'open_jobs_count' => $openOrders->count(),
            'weighted_value' => $weightedValue,
            'weighted_pct' => $totalValue > 0 ? round(($weightedValue / $totalValue) * 100) : 0,
            'at_risk_value' => $atRiskValue,
            'at_risk_count' => $atRiskCount,
            'vs_last_month_pct' => $vsLastMonthPct,
            'stages' => $stagesList,
            'clients' => $clientsList,
            'kpis' => [
                'active_pipeline' => [
                    'value' => $isAdmin ? round($totalValue, 2) : null,
                    'open_jobs_count' => $openOrders->count(),
                    'delta_pct' => $activePipelineDeltaPct,
                    'sparkline' => $activePipelineSparkline,
                ],
                'daily_revenue' => [
                    'value' => $isAdmin ? round((float) ($revenueByDay[$todayDateStr] ?? 0.0), 2) : null,
                    'completed_today_count' => (int) ($completedByDay[$todayDateStr] ?? 0),
                    'delta_pct' => $dailyRevDeltaPct,
                    'sparkline' => $dailyRevSparkline,
                ],
                'avg_turnaround' => [
                    'avg_hours' => $avgTurnaroundHours,
                    'avg_days' => $avgTurnaroundDays,
                    'has_real_data' => $hasTurnaroundData,
                    'delta_pct' => $turnaroundDeltaPct,
                    'sparkline' => $turnaroundSparkline,
                ],
                'overdue_jobs' => [
                    'count' => $atRiskCount,
                    'value' => $isAdmin ? round($atRiskValue, 2) : null,
                    'delta_pct' => $overdueDeltaPct,
                    'sparkline' => $overdueSparkline,
                ],
            ],
            'revenue_volume_7d' => $revenueVolume7d,
            'has_real_revenue_volume_7d' => $hasRealRevenueVolume7d,
            'category_breakdown' => $categoryBreakdown,
            'has_real_category_breakdown' => count($categoryBreakdown) > 0,
        ];
    }

    private function buildRevenueReport(Carbon $now, Carbon $startOfMonth, Carbon $prevStart, Carbon $prevEnd): array
    {
        $collectedThisMonth = (float) OrderPayment::whereHas('order', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->whereBetween('payment_date', [$startOfMonth->toDateString(), $now->toDateString()])
            ->sum('amount');

        $collectedLastMonth = (float) OrderPayment::whereHas('order', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->whereBetween('payment_date', [$prevStart->toDateString(), $prevEnd->toDateString()])
            ->sum('amount');

        $vsLastMonthPct = $collectedLastMonth > 0
            ? round((($collectedThisMonth - $collectedLastMonth) / $collectedLastMonth) * 100)
            : null;

        $monthOrders = Order::whereNotIn('status', ['cancelled', 'quote'])
            ->whereBetween('order_date', [$startOfMonth->toDateString(), $now->toDateString()])
            ->get();

        $billedThisMonth = (float) $monthOrders->sum('order_total');
        $ordersCount = $monthOrders->count();
        $avgOrderValue = $ordersCount > 0 ? $billedThisMonth / $ordersCount : 0.0;
        $collectionRatePct = $billedThisMonth > 0 ? min(100, round(($collectedThisMonth / $billedThisMonth) * 100)) : 0;

        $ordersAnalysis = $this->reporting->analyzeOrdersAndServices($startOfMonth->toDateString(), $now->toDateString());
        $topServices = $ordersAnalysis['top_services'] ?? [];
        $totalServiceRev = (float) collect($topServices)->sum('total_revenue');

        $topServicesFormatted = array_map(function ($svc) use ($totalServiceRev) {
            $svc['share_pct'] = $totalServiceRev > 0 ? round(($svc['total_revenue'] / $totalServiceRev) * 100) : 0;

            return $svc;
        }, array_slice($topServices, 0, 6));

        // Donut: top 4 services + Other
        $donut = [];
        $topFour = array_slice($topServices, 0, 4);
        $topFourSum = 0.0;
        foreach ($topFour as $svc) {
            $topFourSum += $svc['total_revenue'];
            $donut[] = [
                'label' => $svc['service_name'],
                'value' => $svc['total_revenue'],
                'pct' => $totalServiceRev > 0 ? round(($svc['total_revenue'] / $totalServiceRev) * 100) : 0,
            ];
        }
        $otherRev = max(0.0, $totalServiceRev - $topFourSum);
        if ($otherRev > 0) {
            $donut[] = [
                'label' => 'Other Services',
                'value' => $otherRev,
                'pct' => $totalServiceRev > 0 ? round(($otherRev / $totalServiceRev) * 100) : 0,
            ];
        }

        return [
            'collected_this_month' => $collectedThisMonth,
            'vs_last_month_pct' => $vsLastMonthPct,
            'billed_this_month' => $billedThisMonth,
            'collection_rate_pct' => $collectionRatePct,
            'avg_order_value' => $avgOrderValue,
            'orders_count_this_month' => $ordersCount,
            'total_service_revenue' => $totalServiceRev,
            'top_services' => $topServicesFormatted,
            'by_service_donut' => $donut,
        ];
    }

    private function buildFinancialReport(Carbon $now, Carbon $startOfMonth, array $accountBalances): array
    {
        $summary = $this->reporting->getFinancialSummary($startOfMonth->toDateString(), $now->toDateString());
        $totalCashIn = (float) ($summary['total_cash_in'] ?? 0);
        $expenses = (float) ($summary['ledger_expenses'] ?? 0);
        $expenseRatioPct = $totalCashIn > 0 ? round(($expenses / $totalCashIn) * 100) : 0;

        $expensesByCat = array_map(function ($row) use ($expenses) {
            return [
                'label' => $row['category'] ?: 'Uncategorized',
                'value' => (float) $row['total'],
                'count' => (int) $row['count'],
                'pct' => $expenses > 0 ? round(($row['total'] / $expenses) * 100) : 0,
            ];
        }, array_slice($summary['expenses_by_category'] ?? [], 0, 5));

        return [
            'total_cash_in' => $totalCashIn,
            'payment_modes_count' => count($accountBalances),
            'ledger_expenses' => $expenses,
            'expense_ratio_pct' => $expenseRatioPct,
            'net_cashflow' => (float) ($summary['net_cashflow'] ?? 0),
            'outstanding_receivables' => (float) ($summary['outstanding_receivables_total'] ?? 0),
            'unpaid_orders_count' => (int) ($summary['unpaid_orders_count'] ?? 0),
            'account_balances' => $accountBalances,
            'expenses_by_category' => $expensesByCat,
        ];
    }

    private function buildOperationsReport(Carbon $now, Carbon $startOfMonth, bool $isAdmin): array
    {
        $activeOrders = Order::with(['customer', 'employee'])
            ->whereIn('status', ['quote', 'pending', 'in_progress', 'ready'])
            ->orderByRaw('COALESCE(order_date, DATE(created_at)) asc')
            ->get();

        $watchOrOver = 0;
        $activeQueue = [];

        foreach ($activeOrders as $order) {
            $ageDays = $this->computeOrderAgeDays($order, $now);
            $health = $this->classifyJobHealth($order->status, $ageDays);
            if ($health === 'watch' || $health === 'over') {
                $watchOrOver++;
            }
            if (count($activeQueue) < 8) {
                $activeQueue[] = [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'customer_name' => $order->customer?->name ?? 'Walk-in Client',
                    'assigned_to' => $order->employee?->name ?? 'Unassigned',
                    'status' => $order->status,
                    'age_days' => $ageDays,
                    'health' => $health,
                ];
            }
        }

        $completedThisMonth = Order::where('status', 'completed')
            ->whereBetween('updated_at', [$startOfMonth->copy()->startOfDay(), $now->copy()->endOfDay()])
            ->count();

        $inventory = $this->reporting->getInventoryReport(10);
        $totalSku = (int) ($inventory['total_sku_count'] ?? 0);
        $outOfStock = (int) ($inventory['out_of_stock_count'] ?? 0);
        $lowStockOnly = max(0, (int) ($inventory['low_stock_count'] ?? 0) - $outOfStock);
        $healthyStock = max(0, $totalSku - $outOfStock - $lowStockOnly);

        $inventoryDonut = [
            [
                'label' => 'Healthy Stock',
                'value' => $healthyStock,
                'pct' => $totalSku > 0 ? round(($healthyStock / $totalSku) * 100) : 0,
            ],
            [
                'label' => 'Low Stock (≤10)',
                'value' => $lowStockOnly,
                'pct' => $totalSku > 0 ? round(($lowStockOnly / $totalSku) * 100) : 0,
            ],
            [
                'label' => 'Out of Stock',
                'value' => $outOfStock,
                'pct' => $totalSku > 0 ? round(($outOfStock / $totalSku) * 100) : 0,
            ],
        ];

        $equipmentTotal = Equipment::count();
        $equipmentOperational = Equipment::where('status', 'operational')->count();
        $equipmentMaintenance = max(0, $equipmentTotal - $equipmentOperational);

        $wasteReport = $this->reporting->getMaterialWasteReport($startOfMonth->toDateString(), $now->toDateString());
        $wasteByReason = array_map(function (array $row) use ($isAdmin): array {
            if (! $isAdmin) {
                unset($row['total_cost']);
            }

            return $row;
        }, array_slice($wasteReport['by_reason'] ?? [], 0, 4));

        return [
            'active_jobs_count' => $activeOrders->count(),
            'watch_or_over_count' => $watchOrOver,
            'completed_this_month' => $completedThisMonth,
            'on_time_rate_pct' => $activeOrders->count() > 0
                ? round((($activeOrders->count() - $watchOrOver) / $activeOrders->count()) * 100)
                : 100,
            'low_stock_count' => (int) ($inventory['low_stock_count'] ?? 0),
            'out_of_stock_count' => $outOfStock,
            'total_sku_count' => $totalSku,
            'active_queue' => $activeQueue,
            'inventory_donut' => $inventoryDonut,
            'equipment_summary' => [
                'total' => $equipmentTotal,
                'operational' => $equipmentOperational,
                'maintenance' => $equipmentMaintenance,
            ],
            'waste_incidents_this_month' => (int) ($wasteReport['total_incidents'] ?? 0),
            'waste_cost_this_month' => $isAdmin ? (float) ($wasteReport['total_waste_cost'] ?? 0) : null,
            'waste_by_reason' => $wasteByReason,
        ];
    }

    private function buildCustomersReport(Carbon $startOfMonth, bool $isAdmin): array
    {
        $customers = Customer::with(['orders' => fn ($q) => $q->where('status', '!=', 'cancelled')])->get();
        $totalCustomers = $customers->count();
        $newThisMonth = $customers->filter(fn ($c) => $c->created_at && $c->created_at->gte($startOfMonth))->count();

        $repeatCount = 0;
        $oneTimeCount = 0;
        $prospectCount = 0;
        $withBalanceCount = 0;
        $totalBalance = 0.0;
        $ranked = [];

        foreach ($customers as $c) {
            $nonQuoteOrders = $c->orders->where('status', '!=', 'quote');
            $ordersCount = $nonQuoteOrders->count();

            if ($ordersCount >= 2) {
                $repeatCount++;
                $segment = 'Repeat';
            } elseif ($ordersCount === 1) {
                $oneTimeCount++;
                $segment = 'One-time';
            } else {
                $prospectCount++;
                $segment = 'Prospect';
            }

            $totalBilled = (float) $nonQuoteOrders->sum('order_total');
            $totalPaid = (float) $nonQuoteOrders->sum(fn ($o) => $o->payment_status === 'paid'
                ? (float) $o->order_total
                : (float) ($o->payment_amount ?? 0));
            $balanceDue = max(0.0, $totalBilled - $totalPaid);

            if ($balanceDue > 0) {
                $withBalanceCount++;
                $totalBalance += $balanceDue;
            }

            $ranked[] = [
                'customer_id' => $c->id,
                'name' => $c->name,
                'company_name' => $c->company_name,
                'orders_count' => $ordersCount,
                'segment' => $segment,
                'total_paid' => $isAdmin ? $totalPaid : null,
                'balance_due' => $isAdmin ? $balanceDue : null,
                '_sort_key' => $isAdmin ? $totalPaid : $ordersCount,
            ];
        }

        usort($ranked, fn ($a, $b) => $b['_sort_key'] <=> $a['_sort_key']);
        $topClients = array_map(function ($row) {
            unset($row['_sort_key']);

            return $row;
        }, array_slice($ranked, 0, 6));

        $mixDonut = [
            [
                'label' => 'Repeat Clients',
                'value' => $repeatCount,
                'pct' => $totalCustomers > 0 ? round(($repeatCount / $totalCustomers) * 100) : 0,
            ],
            [
                'label' => 'One-time Clients',
                'value' => $oneTimeCount,
                'pct' => $totalCustomers > 0 ? round(($oneTimeCount / $totalCustomers) * 100) : 0,
            ],
            [
                'label' => 'Quotes / Prospects',
                'value' => $prospectCount,
                'pct' => $totalCustomers > 0 ? round(($prospectCount / $totalCustomers) * 100) : 0,
            ],
        ];

        return [
            'total_customers' => $totalCustomers,
            'new_this_month' => $newThisMonth,
            'repeat_customers' => $repeatCount,
            'repeat_rate_pct' => $totalCustomers > 0 ? round(($repeatCount / $totalCustomers) * 100) : 0,
            'customers_with_balance_count' => $withBalanceCount,
            'total_outstanding_balance' => $isAdmin ? $totalBalance : null,
            'top_clients' => $topClients,
            'mix_donut' => $mixDonut,
        ];
    }

    private function buildPeopleReport(Carbon $now, Carbon $startOfMonth, bool $isAdmin): array
    {
        $workload = $this->reporting->getEmployeeWorkload($startOfMonth->toDateString(), $now->toDateString());
        $employees = $workload['employees'] ?? [];

        $activeStaffCount = collect($employees)->where('status', 'active')->count();
        $assignedActiveJobs = (int) collect($employees)->sum('currently_active_orders');
        $unassignedActiveJobs = Order::whereIn('status', ['pending', 'in_progress', 'ready'])
            ->whereNull('assigned_to')
            ->count();

        usort($employees, fn ($a, $b) => $b['currently_active_orders'] <=> $a['currently_active_orders']);

        $totalActive = $assignedActiveJobs + $unassignedActiveJobs;
        $jobsDonut = [];
        foreach (array_slice($employees, 0, 4) as $emp) {
            if ($emp['currently_active_orders'] > 0) {
                $jobsDonut[] = [
                    'label' => $emp['name'],
                    'value' => $emp['currently_active_orders'],
                    'pct' => $totalActive > 0 ? round(($emp['currently_active_orders'] / $totalActive) * 100) : 0,
                ];
            }
        }
        if ($unassignedActiveJobs > 0) {
            $jobsDonut[] = [
                'label' => 'Unassigned',
                'value' => $unassignedActiveJobs,
                'pct' => $totalActive > 0 ? round(($unassignedActiveJobs / $totalActive) * 100) : 0,
            ];
        }

        return [
            'active_staff_count' => $activeStaffCount,
            'total_staff_count' => count($employees),
            'assigned_active_jobs' => $assignedActiveJobs,
            'unassigned_active_jobs' => $unassignedActiveJobs,
            'overtime_hours_this_month' => (float) ($workload['total_overtime_hours'] ?? 0),
            'overtime_pay_this_month' => $isAdmin ? (float) ($workload['total_overtime_pay'] ?? 0) : null,
            'operators' => array_slice($employees, 0, 8),
            'jobs_donut' => $jobsDonut,
        ];
    }
}
