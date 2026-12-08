import { Link } from '@inertiajs/react';
import DonutChartCard from './DonutChartCard';
import SummaryBanner from './SummaryBanner';
import {
    SEMANTIC_DONUT_COLORS,
    formatPeso,
    formatPesoExact,
} from './formatters';
import { HEALTH_BADGE_STYLES, OrderStatusBadge } from './statusBadges';

export function RevenueReport({ data = {} }) {
    const vsPct = data.vs_last_month_pct;
    const summaryItems = [
        {
            label: 'COLLECTED THIS MONTH',
            value: formatPeso(data.collected_this_month || 0, true),
            pill:
                vsPct !== null && vsPct !== undefined
                    ? `${vsPct >= 0 ? '+' : ''}${vsPct}% vs last month`
                    : `${data.orders_count_this_month || 0} orders`,
            tone: vsPct !== null && vsPct < 0 ? 'amber' : 'green',
        },
        {
            label: 'BILLED ORDERS',
            value: formatPeso(data.billed_this_month || 0, true),
            pill: `${data.collection_rate_pct || 0}% collection rate`,
            tone: 'blue',
        },
        {
            label: 'AVG ORDER VALUE',
            value: formatPeso(data.avg_order_value || 0),
            pill: `${data.orders_count_this_month || 0} print orders`,
            tone: 'slate',
        },
    ];

    const topServices = data.top_services || [];

    return (
        <div>
            <SummaryBanner items={summaryItems} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Top Print Services Revenue
                        </h3>
                        <Link
                            href={route('services.index')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                            Manage Services →
                        </Link>
                    </div>
                    {topServices.length > 0 ? (
                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Top print services revenue"
                            className="overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                                        <th scope="col" className="py-2.5 pr-3">
                                            Service
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-right"
                                        >
                                            Qty
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-right"
                                        >
                                            Revenue
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2.5 pl-2 text-right"
                                        >
                                            Share
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {topServices.map((svc) => (
                                        <tr
                                            key={svc.service_id}
                                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="py-3 pr-3 font-medium text-slate-800 dark:text-slate-200">
                                                {svc.service_name}
                                            </td>
                                            <td className="px-2 py-3 text-right text-slate-600 tabular-nums dark:text-slate-300">
                                                {Number(
                                                    svc.total_quantity,
                                                ).toLocaleString()}
                                            </td>
                                            <td className="px-2 py-3 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                                                {formatPesoExact(
                                                    svc.total_revenue,
                                                )}
                                            </td>
                                            <td className="py-3 pl-2 text-right">
                                                <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                                                    {svc.share_pct}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No service revenue recorded this month yet.
                        </p>
                    )}
                </div>

                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="By print service"
                        badge="THIS MONTH"
                        centerValue={formatPeso(
                            data.total_service_revenue || 0,
                            true,
                        )}
                        centerLabel="SERVICES"
                        segments={data.by_service_donut || []}
                        emptyText="No service breakdown available this month."
                    />
                </div>
            </div>
        </div>
    );
}

export function FinancialReport({ data = {} }) {
    const net = Number(data.net_cashflow || 0);
    const summaryItems = [
        {
            label: 'TOTAL CASH IN',
            value: formatPeso(data.total_cash_in || 0, true),
            pill: `${data.payment_modes_count || 0} active accounts`,
            tone: 'green',
        },
        {
            label: 'EXPENSES',
            value: formatPeso(data.ledger_expenses || 0, true),
            pill: `${data.expense_ratio_pct || 0}% of cash in`,
            tone: (data.expense_ratio_pct || 0) > 75 ? 'amber' : 'blue',
        },
        {
            label: 'RECEIVABLES',
            value: formatPeso(data.outstanding_receivables || 0, true),
            pill: `${data.unpaid_orders_count || 0} unpaid orders`,
            tone: (data.unpaid_orders_count || 0) > 0 ? 'red' : 'green',
        },
    ];

    const accounts = data.account_balances || [];

    return (
        <div>
            <SummaryBanner items={summaryItems} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                Payment Accounts & Cashflow
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                Net cashflow this month:{' '}
                                <span
                                    className={`font-semibold tabular-nums ${
                                        net >= 0
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                >
                                    {formatPesoExact(net)}
                                </span>
                            </p>
                        </div>
                        <Link
                            href={route('transactions.index')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                            Cashbook →
                        </Link>
                    </div>

                    {accounts.length > 0 ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {accounts.map((acc) => (
                                <div
                                    key={acc.name}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                                >
                                    <span className="truncate pr-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                        {acc.name}
                                    </span>
                                    <span className="shrink-0 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                                        {formatPesoExact(acc.balance)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No payment accounts configured.
                        </p>
                    )}
                </div>

                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="Expenses by category"
                        badge="THIS MONTH"
                        centerValue={formatPeso(
                            data.ledger_expenses || 0,
                            true,
                        )}
                        centerLabel="EXPENSES"
                        segments={data.expenses_by_category || []}
                        emptyText="No expenses recorded this month."
                    />
                </div>
            </div>
        </div>
    );
}

export function OperationsReport({ data = {}, isAdmin = false }) {
    const eq = data.equipment_summary || {};
    const wasteReasons = data.waste_by_reason || [];
    const wasteCount = data.waste_incidents_this_month || 0;
    const summaryItems = [
        {
            label: 'ACTIVE PRINT QUEUE',
            value: `${data.active_jobs_count || 0} Jobs`,
            pill:
                (data.watch_or_over_count || 0) > 0
                    ? `${data.watch_or_over_count} aging (4d+)`
                    : 'All on schedule',
            tone: (data.watch_or_over_count || 0) > 0 ? 'amber' : 'green',
        },
        {
            label: 'COMPLETED THIS MONTH',
            value: `${data.completed_this_month || 0} Jobs`,
            pill: `${data.on_time_rate_pct ?? 100}% queue healthy`,
            tone: 'blue',
        },
        {
            label: 'LOW STOCK MATERIALS',
            value: `${data.low_stock_count || 0} SKUs`,
            pill:
                (data.out_of_stock_count || 0) > 0
                    ? `${data.out_of_stock_count} out of stock`
                    : `${eq.operational || 0}/${
                          eq.total || 0
                      } machines operational`,
            tone: (data.out_of_stock_count || 0) > 0 ? 'red' : 'amber',
        },
    ];

    const queue = data.active_queue || [];
    const donutSegments = (data.inventory_donut || []).map((seg, idx) => ({
        ...seg,
        color:
            idx === 0
                ? SEMANTIC_DONUT_COLORS.emerald
                : idx === 1
                ? SEMANTIC_DONUT_COLORS.amber
                : SEMANTIC_DONUT_COLORS.rose,
    }));

    return (
        <div>
            <SummaryBanner items={summaryItems} />
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                        MATERIAL WASTE (THIS MONTH)
                    </span>
                    <span className="text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                        {wasteCount}{' '}
                        {wasteCount === 1 ? 'incident' : 'incidents'}
                    </span>
                    {isAdmin &&
                        data.waste_cost_this_month !== null &&
                        data.waste_cost_this_month !== undefined && (
                            <span className="text-sm font-bold text-rose-600 tabular-nums dark:text-rose-400">
                                ({formatPesoExact(data.waste_cost_this_month)})
                            </span>
                        )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {wasteReasons.length > 0 ? (
                        wasteReasons.map((reason) => (
                            <span
                                key={reason.reason}
                                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 tabular-nums dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            >
                                <span>{reason.label}:</span>
                                <span className="font-semibold">
                                    {reason.count}
                                </span>
                                {isAdmin &&
                                    reason.total_cost !== undefined && (
                                        <span className="opacity-85">
                                            ({formatPesoExact(reason.total_cost)}
                                            )
                                        </span>
                                    )}
                            </span>
                        ))
                    ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            No material waste logged this month.
                        </span>
                    )}
                    <Link
                        href={route('inventory.index')}
                        className="ml-2 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                    >
                        View Inventory &amp; Waste →
                    </Link>
                </div>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Production Queue &amp; Turnaround
                        </h3>
                        <Link
                            href={route('orders.index')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                            All Orders →
                        </Link>
                    </div>
                    {queue.length > 0 ? (
                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Production queue and turnaround"
                            className="overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                                        <th scope="col" className="py-2.5 pr-3">
                                            Job
                                        </th>
                                        <th scope="col" className="px-2 py-2.5">
                                            Client
                                        </th>
                                        <th scope="col" className="px-2 py-2.5">
                                            Operator
                                        </th>
                                        <th scope="col" className="px-2 py-2.5">
                                            Stage
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2.5 pl-2 text-right"
                                        >
                                            Age
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {queue.map((job) => (
                                        <tr
                                            key={job.id}
                                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="py-2.5 pr-3 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                <Link
                                                    href={route(
                                                        'orders.edit',
                                                        job.id,
                                                    )}
                                                    className="hover:text-blue-600 dark:hover:text-blue-400"
                                                >
                                                    {job.order_number ||
                                                        `#${job.id}`}
                                                </Link>
                                            </td>
                                            <td className="max-w-[140px] truncate px-2 py-2.5 text-slate-600 dark:text-slate-300">
                                                {job.customer_name}
                                            </td>
                                            <td className="px-2 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                                                {job.assigned_to}
                                            </td>
                                            <td className="px-2 py-2.5">
                                                <OrderStatusBadge
                                                    status={job.status}
                                                    size="xs"
                                                />
                                            </td>
                                            <td className="py-2.5 pl-2 text-right">
                                                <span
                                                    className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                                                        HEALTH_BADGE_STYLES[
                                                            job.health
                                                        ] ||
                                                        HEALTH_BADGE_STYLES.on
                                                    }`}
                                                >
                                                    {job.age_days}d
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            Production queue is clear!
                        </p>
                    )}
                </div>

                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="Material & ink stock health"
                        badge="INVENTORY"
                        centerValue={`${data.total_sku_count || 0}`}
                        centerLabel="TOTAL SKUS"
                        segments={donutSegments}
                        emptyText="No inventory items tracked yet."
                    />
                </div>
            </div>
        </div>
    );
}

export function CustomersReport({ data = {}, isAdmin = false }) {
    const summaryItems = [
        {
            label: 'TOTAL CLIENTS',
            value: `${data.total_customers || 0}`,
            pill: `+${data.new_this_month || 0} new this month`,
            tone: 'green',
        },
        {
            label: 'REPEAT CLIENTS',
            value: `${data.repeat_customers || 0}`,
            pill: `${data.repeat_rate_pct || 0}% repeat rate`,
            tone: 'blue',
        },
        {
            label: isAdmin ? 'OUTSTANDING BALANCES' : 'CLIENTS WITH BALANCE',
            value: isAdmin
                ? formatPeso(data.total_outstanding_balance || 0, true)
                : `${data.customers_with_balance_count || 0}`,
            pill: `${data.customers_with_balance_count || 0} clients pending`,
            tone:
                (data.customers_with_balance_count || 0) > 0 ? 'red' : 'green',
        },
    ];

    const clients = data.top_clients || [];

    return (
        <div>
            <SummaryBanner items={summaryItems} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Top Print Clients
                        </h3>
                        <Link
                            href={route('customers.index')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                            All Clients →
                        </Link>
                    </div>
                    {clients.length > 0 ? (
                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Top print clients"
                            className="overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                                        <th scope="col" className="py-2.5 pr-3">
                                            Client
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-center"
                                        >
                                            Segment
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-right"
                                        >
                                            Orders
                                        </th>
                                        {isAdmin && (
                                            <th
                                                scope="col"
                                                className="py-2.5 pl-2 text-right"
                                            >
                                                Paid
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {clients.map((c) => (
                                        <tr
                                            key={c.customer_id}
                                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="py-3 pr-3">
                                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                                    {c.name}
                                                </div>
                                                {c.company_name && (
                                                    <div className="text-xs text-slate-500 dark:text-slate-400">
                                                        {c.company_name}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-2 py-3 text-center">
                                                <span
                                                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                                        c.segment === 'Repeat'
                                                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                                            : c.segment ===
                                                              'One-time'
                                                            ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                                            : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {c.segment}
                                                </span>
                                            </td>
                                            <td className="px-2 py-3 text-right font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                                                {c.orders_count}
                                            </td>
                                            {isAdmin && (
                                                <td className="py-3 pl-2 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                                                    {formatPesoExact(
                                                        c.total_paid || 0,
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No customers found.
                        </p>
                    )}
                </div>

                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="Client mix"
                        badge="ALL TIME"
                        centerValue={`${data.total_customers || 0}`}
                        centerLabel="CLIENTS"
                        segments={data.mix_donut || []}
                        emptyText="No customer segments available."
                    />
                </div>
            </div>
        </div>
    );
}

export function PeopleReport({ data = {}, isAdmin = false }) {
    const summaryItems = [
        {
            label: 'ACTIVE STAFF',
            value: `${data.active_staff_count || 0}`,
            pill: `${data.total_staff_count || 0} total team`,
            tone: 'green',
        },
        {
            label: 'ASSIGNED ACTIVE JOBS',
            value: `${data.assigned_active_jobs || 0}`,
            pill:
                (data.unassigned_active_jobs || 0) > 0
                    ? `${data.unassigned_active_jobs} unassigned`
                    : 'All jobs assigned',
            tone: (data.unassigned_active_jobs || 0) > 0 ? 'amber' : 'blue',
        },
        {
            label: 'OVERTIME THIS MONTH',
            value: `${data.overtime_hours_this_month || 0} hrs`,
            pill: isAdmin
                ? `${formatPesoExact(data.overtime_pay_this_month || 0)} OT pay`
                : 'Logged this month',
            tone: 'slate',
        },
    ];

    const operators = data.operators || [];
    const totalQueueJobs =
        (data.assigned_active_jobs || 0) + (data.unassigned_active_jobs || 0);

    return (
        <div>
            <SummaryBanner items={summaryItems} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Print Operator Workload
                        </h3>
                        <Link
                            href={route('employees.index')}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                            Manage Team →
                        </Link>
                    </div>
                    {operators.length > 0 ? (
                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Print operator workload"
                            className="overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <table className="w-full text-left text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                                        <th scope="col" className="py-2.5 pr-3">
                                            Operator
                                        </th>
                                        <th scope="col" className="px-2 py-2.5">
                                            Role
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-right"
                                        >
                                            Active
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-2 py-2.5 text-right"
                                        >
                                            Done (Mo)
                                        </th>
                                        <th
                                            scope="col"
                                            className="py-2.5 pl-2 text-right"
                                        >
                                            OT Hrs
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {operators.map((emp) => (
                                        <tr
                                            key={emp.employee_id}
                                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="py-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                                                {emp.name}
                                            </td>
                                            <td className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400">
                                                {emp.role || 'Staff'}
                                            </td>
                                            <td className="px-2 py-3 text-right font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                                                {emp.currently_active_orders}
                                            </td>
                                            <td className="px-2 py-3 text-right text-slate-700 tabular-nums dark:text-slate-300">
                                                {emp.completed_in_period}
                                            </td>
                                            <td className="py-3 pl-2 text-right text-slate-600 tabular-nums dark:text-slate-300">
                                                {emp.overtime_hours_in_period}h
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No employees found.
                        </p>
                    )}
                </div>

                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="Active jobs by operator"
                        badge="OPEN"
                        centerValue={`${totalQueueJobs}`}
                        centerLabel="JOBS"
                        segments={data.jobs_donut || []}
                        emptyText="No active jobs assigned right now."
                    />
                </div>
            </div>
        </div>
    );
}
