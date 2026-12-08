import PaymentSummaryCard from '@/Components/Dashboard/PaymentSummaryCard';
import PipelineReport from '@/Components/Dashboard/PipelineReport';
import {
    CustomersReport,
    FinancialReport,
    OperationsReport,
    PeopleReport,
    RevenueReport,
} from '@/Components/Dashboard/ReportTabs';
import { formatPesoExact } from '@/Components/Dashboard/formatters';
import { OrderStatusBadge } from '@/Components/Dashboard/statusBadges';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link } from '@inertiajs/react';
import { useMemo, useState } from 'react';

export default function Dashboard({
    auth,
    metrics = {},
    recent_orders = [],
    low_stock_items = [],
    account_balances = [],
    top_services = [],
    payment_summary = null,
    reports = {},
}) {
    const isAdmin = auth.user?.role?.toLowerCase() === 'admin';
    const [activeTab, setActiveTab] = useState('pipeline');

    const tabs = useMemo(() => {
        const list = [{ id: 'overview', label: 'Overview' }];
        if (isAdmin) {
            list.push({ id: 'revenue', label: 'Revenue' });
        }
        list.push({ id: 'pipeline', label: 'Pipeline' });
        if (isAdmin) {
            list.push({ id: 'financial', label: 'Financial' });
        }
        list.push(
            { id: 'operations', label: 'Operations' },
            { id: 'customers', label: 'Customers' },
            { id: 'people', label: 'People' },
        );
        return list;
    }, [isAdmin]);

    const formattedRevenue =
        isAdmin &&
        metrics.current_month_revenue !== undefined &&
        metrics.current_month_revenue !== null
            ? '₱' +
              new Intl.NumberFormat('en-PH').format(
                  metrics.current_month_revenue,
              )
            : null;

    const kpiCards = useMemo(() => {
        const cards = [];

        if (isAdmin && formattedRevenue !== null) {
            cards.push({
                key: 'revenue',
                label: 'Monthly Gross Income',
                value: formattedRevenue,
                statusText: reports.period_label || 'This Month',
                statusClass:
                    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
                icon: (
                    <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.75"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941"
                        />
                    </svg>
                ),
            });
        }

        cards.push(
            {
                key: 'active',
                label: 'Active Production',
                value: `${metrics.active_orders_count || 0} Jobs`,
                statusText: 'In production & ready',
                statusClass:
                    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
                icon: (
                    <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.75"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659"
                        />
                    </svg>
                ),
            },
            {
                key: 'pending',
                label: 'Pending Approvals',
                value: `${metrics.pending_orders_count || 0} Quotes`,
                statusText:
                    (metrics.pending_orders_count || 0) > 0
                        ? 'Needs review'
                        : 'Queue clear',
                statusClass:
                    (metrics.pending_orders_count || 0) > 0
                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                icon: (
                    <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.75"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                        />
                    </svg>
                ),
            },
            {
                key: 'customers',
                label: 'Total Audience',
                value: `${metrics.total_customers || 0} Clients`,
                statusText: 'Registered accounts',
                statusClass:
                    'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                icon: (
                    <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.75"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
                        />
                    </svg>
                ),
            },
        );

        return cards;
    }, [isAdmin, formattedRevenue, metrics, reports.period_label]);

    return (
        <AuthenticatedLayout user={auth.user}>
            <Head title="Dashboard" />

            <div className="py-6">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                    {/* Unified Flat Dashboard Header & Underline Tab Strip */}
                    <div className="mb-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                                    Dashboard
                                </h1>
                                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                                    Welcome back, {auth.user.name}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 tabular-nums dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                                    {metrics.active_orders_count || 0} active
                                </span>
                                {(metrics.pending_orders_count || 0) > 0 && (
                                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                        {metrics.pending_orders_count} pending
                                    </span>
                                )}
                                <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                                    {reports.period_label || 'This Month'}
                                </span>
                            </div>
                        </div>

                        <nav
                            className="flex items-center gap-5 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
                            role="tablist"
                            aria-label="Print shop reports"
                        >
                            {tabs.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 pt-1 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                            isActive
                                                ? 'border-slate-900 font-semibold text-slate-900 dark:border-white dark:text-white'
                                                : 'border-transparent font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </nav>
                    </div>

                    {/* Admin Payments Summary */}
                    {isAdmin && payment_summary && (
                        <PaymentSummaryCard summary={payment_summary} />
                    )}

                    {/* Tab Panels */}
                    {activeTab === 'pipeline' && (
                        <PipelineReport
                            data={reports.pipeline || {}}
                            isAdmin={isAdmin}
                        />
                    )}

                    {activeTab === 'revenue' && isAdmin && (
                        <RevenueReport data={reports.revenue || {}} />
                    )}

                    {activeTab === 'financial' && isAdmin && (
                        <FinancialReport data={reports.financial || {}} />
                    )}

                    {activeTab === 'operations' && (
                        <OperationsReport
                            data={reports.operations || {}}
                            isAdmin={isAdmin}
                        />
                    )}

                    {activeTab === 'customers' && (
                        <CustomersReport
                            data={reports.customers || {}}
                            isAdmin={isAdmin}
                        />
                    )}

                    {activeTab === 'people' && (
                        <PeopleReport
                            data={reports.people || {}}
                            isAdmin={isAdmin}
                        />
                    )}

                    {activeTab === 'overview' && (
                        <div className="space-y-6">
                            {/* Flat KPI Cards Grid */}
                            <div
                                className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
                                    isAdmin
                                        ? 'lg:grid-cols-4'
                                        : 'lg:grid-cols-3'
                                }`}
                            >
                                {kpiCards.map((card) => (
                                    <div
                                        key={card.key}
                                        className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                {card.label}
                                            </p>
                                            <span className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                {card.icon}
                                            </span>
                                        </div>
                                        <p className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl dark:text-white">
                                            {card.value}
                                        </p>
                                        <div className="mt-3">
                                            <span
                                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${card.statusClass}`}
                                            >
                                                {card.statusText}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Account Balances Section */}
                            {isAdmin && account_balances?.length > 0 && (
                                <section aria-label="Account balances">
                                    <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        Account Balances
                                    </h2>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                                        {account_balances.map((account) => (
                                            <div
                                                key={account.name}
                                                className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                                            >
                                                <div className="mb-1 truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                    {account.name}
                                                </div>
                                                <div className="text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                                                    {formatPesoExact(
                                                        account.balance,
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {/* Top Services Section */}
                            <section aria-label="Top 10 bought services">
                                <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    Top 10 Bought Services
                                </h2>
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
                                    {top_services?.length > 0 ? (
                                        top_services.map((item, index) => (
                                            <div
                                                key={item.service_id}
                                                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                                            >
                                                <div className="mb-2 flex items-center justify-between gap-2">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 tabular-nums dark:text-slate-400">
                                                        {item.orders_count}{' '}
                                                        {item.orders_count === 1
                                                            ? 'Order'
                                                            : 'Orders'}
                                                    </span>
                                                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                                        #{index + 1}
                                                    </span>
                                                </div>
                                                <div
                                                    className="mb-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100"
                                                    title={item.service?.name}
                                                >
                                                    {item.service?.name ||
                                                        'Deleted Service'}
                                                </div>
                                                <div className="text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                                                    {parseFloat(
                                                        item.total_quantity,
                                                    ).toLocaleString()}
                                                    <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                                                        sold
                                                    </span>
                                                </div>
                                                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                    <div
                                                        className="h-full rounded-full bg-slate-800 transition-all duration-500 dark:bg-slate-200"
                                                        style={{
                                                            width: `${
                                                                top_services[0]
                                                                    ?.total_quantity >
                                                                0
                                                                    ? (item.total_quantity /
                                                                          top_services[0]
                                                                              .total_quantity) *
                                                                      100
                                                                    : 0
                                                            }%`,
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center dark:border-slate-700 dark:bg-slate-900">
                                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                                No service data available yet.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Bottom Area Grid: Recent Orders & Low Stock Alerts */}
                            <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
                                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                            Recent Orders
                                        </h2>
                                        <Link
                                            href={route('orders.index')}
                                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                                        >
                                            View All →
                                        </Link>
                                    </div>
                                    <div
                                        tabIndex={0}
                                        role="region"
                                        aria-label="Recent orders"
                                        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                        <table className="w-full text-left text-sm">
                                            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                                                <tr>
                                                    <th
                                                        scope="col"
                                                        className="px-5 py-3"
                                                    >
                                                        Order ID
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="px-5 py-3"
                                                    >
                                                        Customer
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="px-5 py-3 text-right"
                                                    >
                                                        Amount
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="px-5 py-3"
                                                    >
                                                        Status
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="w-12 px-5 py-3 text-right"
                                                    >
                                                        <span className="sr-only">
                                                            Actions
                                                        </span>
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {recent_orders.length > 0 ? (
                                                    recent_orders.map(
                                                        (order) => {
                                                            const orderCode =
                                                                order.order_number ||
                                                                `#${order.id
                                                                    .toString()
                                                                    .padStart(
                                                                        4,
                                                                        '0',
                                                                    )}`;
                                                            return (
                                                                <tr
                                                                    key={
                                                                        order.id
                                                                    }
                                                                    className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                                >
                                                                    <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                        {
                                                                            orderCode
                                                                        }
                                                                    </td>
                                                                    <td className="px-5 py-3.5 font-medium text-slate-700 dark:text-slate-300">
                                                                        {order
                                                                            .customer
                                                                            ?.name ||
                                                                            'Unknown'}
                                                                    </td>
                                                                    <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                        {formatPesoExact(
                                                                            order.order_total,
                                                                        )}
                                                                    </td>
                                                                    <td className="px-5 py-3.5">
                                                                        <OrderStatusBadge
                                                                            status={
                                                                                order.status
                                                                            }
                                                                        />
                                                                    </td>
                                                                    <td className="px-5 py-3.5 text-right">
                                                                        <Link
                                                                            href={route(
                                                                                'orders.edit',
                                                                                order.id,
                                                                            )}
                                                                            aria-label={`View order ${orderCode}`}
                                                                            className="inline-flex rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                                                        >
                                                                            <svg
                                                                                className="h-4 w-4"
                                                                                fill="none"
                                                                                stroke="currentColor"
                                                                                viewBox="0 0 24 24"
                                                                                aria-hidden="true"
                                                                            >
                                                                                <path
                                                                                    strokeLinecap="round"
                                                                                    strokeLinejoin="round"
                                                                                    strokeWidth="2"
                                                                                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                                                                                />
                                                                                <path
                                                                                    strokeLinecap="round"
                                                                                    strokeLinejoin="round"
                                                                                    strokeWidth="2"
                                                                                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                                                                                />
                                                                            </svg>
                                                                        </Link>
                                                                    </td>
                                                                </tr>
                                                            );
                                                        },
                                                    )
                                                ) : (
                                                    <tr>
                                                        <td
                                                            colSpan="5"
                                                            className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                                        >
                                                            No recent orders
                                                            found.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                                Low Stock Alerts
                                            </h2>
                                            {low_stock_items.length > 0 && (
                                                <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                                    {low_stock_items.length}
                                                </span>
                                            )}
                                        </div>
                                        <Link
                                            href={route('inventory.index')}
                                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                                        >
                                            View Inventory →
                                        </Link>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-2">
                                        {low_stock_items.length > 0 ? (
                                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {low_stock_items.map((item) => (
                                                    <li
                                                        key={item.id}
                                                        className="flex items-center justify-between gap-3 rounded-lg p-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                    >
                                                        <div className="flex min-w-0 items-center gap-2.5">
                                                            <span
                                                                className="h-2 w-2 shrink-0 rounded-full bg-rose-500 motion-safe:animate-pulse"
                                                                aria-hidden="true"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                                                    {item.name}
                                                                </p>
                                                                <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                                    Ref:{' '}
                                                                    {item.form ||
                                                                        'Item'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 tabular-nums dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                                            {item.stock} left
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                                                <svg
                                                    className="mb-2.5 h-10 w-10 text-emerald-500"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    viewBox="0 0 24 24"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                        strokeWidth="1.75"
                                                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                                                    />
                                                </svg>
                                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                                    Inventory looks healthy!
                                                </p>
                                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                    No items are below the
                                                    minimum threshold.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
