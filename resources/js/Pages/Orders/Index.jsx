import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import OrderDeleteDialog from '@/Components/OrderDeleteDialog';
import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';

// Track browser history back/forward navigation
let wasPopstate = false;
if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
        wasPopstate = true;
    });
}

export default function Index({
    auth,
    orders,
    filters,
    flash,
    can_delete_orders = false,
    deleted_orders_count = 0,
}) {
    const currentPeriod = filters?.period || 'current_month';
    const currentView = can_delete_orders && filters?.view === 'deleted' ? 'deleted' : 'active';
    const isDeletedView = currentView === 'deleted';

    const [orderToDelete, setOrderToDelete] = useState(null);
    const [deletingOrder, setDeletingOrder] = useState(false);
    const [deleteError, setDeleteError] = useState('');
    const [restoringOrderId, setRestoringOrderId] = useState(null);

    useEffect(() => {
        // Auto-refresh when returning via browser back button or after editing an order
        if (wasPopstate || sessionStorage.getItem('orders_need_refresh') === 'true') {
            wasPopstate = false;
            sessionStorage.removeItem('orders_need_refresh');
            router.reload({ only: ['orders', 'deleted_orders_count'] });
        }
    }, []);

    const periods = [
        { value: 'current_month', label: 'Current Month' },
        { value: 'last_month', label: 'Last Month' },
        { value: 'last_3_months', label: 'Last 3 Months' },
        { value: 'last_6_months', label: 'Last 6 Months' },
        { value: 'full_year', label: 'Full Year' },
        { value: 'all', label: 'All Orders' },
    ];

    const handlePeriodChange = (period) => {
        router.get(
            route('orders.index'),
            { period, view: 'active' },
            { preserveState: true, replace: true }
        );
    };

    const handleViewChange = (view) => {
        router.get(
            route('orders.index'),
            view === 'deleted' ? { view: 'deleted' } : { period: currentPeriod, view: 'active' },
            { preserveState: true, replace: true }
        );
    };

    const confirmDeleteOrder = (reason) => {
        if (!orderToDelete) return;
        setDeletingOrder(true);
        setDeleteError('');
        router.delete(route('orders.destroy', orderToDelete.id), {
            data: { deletion_reason: reason },
            preserveState: true,
            preserveScroll: true,
            onSuccess: () => {
                setOrderToDelete(null);
                setDeleteError('');
            },
            onError: (errs) => {
                setDeleteError(errs?.deletion_reason || 'Unable to delete order.');
            },
            onFinish: () => {
                setDeletingOrder(false);
            },
        });
    };

    const handleRestoreOrder = (order) => {
        setRestoringOrderId(order.id);
        router.post(
            route('orders.restore', order.id),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                onFinish: () => {
                    setRestoringOrderId(null);
                },
            }
        );
    };

    const formatDateRange = () => {
        if (currentPeriod === 'all' || !filters?.start_date || !filters?.end_date) {
            return 'All recorded orders';
        }
        const [sY, sM, sD] = filters.start_date.split('-');
        const [eY, eM, eD] = filters.end_date.split('-');
        const startDate = new Date(Number(sY), Number(sM) - 1, Number(sD));
        const endDate = new Date(Number(eY), Number(eM) - 1, Number(eD));
        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        return `${startDate.toLocaleDateString(undefined, options)} – ${endDate.toLocaleDateString(undefined, options)}`;
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'pending': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
            case 'in_progress': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
            case 'ready': return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200';
            case 'completed': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
            case 'cancelled': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
            default: return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';
        }
    };

    const getPaymentModes = (order) => {
        if (order.payments && order.payments.length > 0) {
            const modes = order.payments.map(p => p.payment_mode).filter(Boolean);
            const unique = [...new Set(modes)];
            if (unique.length > 0) return unique;
        }
        if (order.payment_method) {
            return [order.payment_method];
        }
        return [];
    };

    const getPaymentModeBadge = (mode) => {
        const m = (mode || '').toLowerCase();
        if (m.includes('cash')) {
            return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 border border-emerald-200/60 dark:border-emerald-800';
        }
        if (m.includes('gcash')) {
            return 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200 border border-sky-200/60 dark:border-sky-800';
        }
        if (m.includes('bank') || m.includes('transfer')) {
            return 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200 border border-purple-200/60 dark:border-purple-800';
        }
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600';
    };

    const successMessage = flash?.success || auth?.flash?.success;
    const errorMessage = flash?.error || auth?.flash?.error;

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={<h2 className="font-semibold text-xl text-gray-800 dark:text-gray-200 leading-tight">Orders Management</h2>}
        >
            <Head title="Orders" />
            <div className="py-12">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Flash Messages */}
                    {successMessage && (
                        <div role="status" className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 px-4 py-3 rounded-lg shadow-sm flex items-center gap-2">
                            <svg className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                            </svg>
                            <span className="font-medium text-sm">{successMessage}</span>
                        </div>
                    )}
                    {errorMessage && (
                        <div role="alert" className="bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 px-4 py-3 rounded-lg shadow-sm flex items-center gap-2">
                            <svg className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span className="font-medium text-sm">{errorMessage}</span>
                        </div>
                    )}

                    {/* Admin View Toggle & Activity Logs Link */}
                    {can_delete_orders && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="inline-flex items-center gap-1 bg-white dark:bg-gray-800 p-1 rounded-lg border border-gray-200 dark:border-gray-700 shadow-xs">
                                <button
                                    type="button"
                                    onClick={() => handleViewChange('active')}
                                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition ${
                                        !isDeletedView
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                    }`}
                                >
                                    Active Orders
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleViewChange('deleted')}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition ${
                                        isDeletedView
                                            ? 'bg-rose-600 text-white shadow-xs'
                                            : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                    }`}
                                >
                                    <span>Deleted Archive</span>
                                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                        isDeletedView
                                            ? 'bg-white/20 text-white'
                                            : deleted_orders_count > 0
                                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                                                : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                                    }`}>
                                        {deleted_orders_count}
                                    </span>
                                </button>
                            </div>
                            <Link
                                href={route('activity-logs.index')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition shadow-xs"
                            >
                                <svg className="w-4 h-4 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>Activity Logs</span>
                            </Link>
                        </div>
                    )}

                    {/* Top Filter and Actions Bar */}
                    <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                            {isDeletedView ? (
                                <div className="flex items-center gap-2 text-sm text-rose-700 dark:text-rose-300">
                                    <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m6 4.125l2.25 2.25m0 0l2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                                    </svg>
                                    <span>
                                        Showing archived orders excluded from active reports. Restoring an order re-syncs inventory if it was in production.
                                    </span>
                                </div>
                            ) : (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                    <div className="flex items-center text-gray-700 dark:text-gray-300 font-medium text-sm gap-2 shrink-0">
                                        <svg className="w-5 h-5 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                        </svg>
                                        <span>Period:</span>
                                    </div>

                                    {/* Mobile Select */}
                                    <div className="sm:hidden w-full">
                                        <select
                                            aria-label="Filter orders by period"
                                            value={currentPeriod}
                                            onChange={(e) => handlePeriodChange(e.target.value)}
                                            className="w-full text-sm rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-white focus:ring-blue-500 focus:border-blue-500"
                                        >
                                            {periods.map(p => (
                                                <option key={p.value} value={p.value}>{p.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Tablet / Desktop Filter Buttons */}
                                    <div className="hidden sm:flex flex-wrap items-center gap-1.5 bg-gray-100 dark:bg-gray-900/60 p-1 rounded-lg border border-gray-200 dark:border-gray-700/60">
                                        {periods.map(p => {
                                            const isActive = currentPeriod === p.value;
                                            return (
                                                <button
                                                    key={p.value}
                                                    type="button"
                                                    onClick={() => handlePeriodChange(p.value)}
                                                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                                                        isActive
                                                            ? 'bg-blue-600 text-white shadow-sm'
                                                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-gray-800'
                                                    }`}
                                                >
                                                    {p.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Active range info & Create Order */}
                            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t border-gray-100 dark:border-gray-700 lg:border-t-0 shrink-0">
                                <span className="text-xs text-gray-500 dark:text-gray-400 font-medium bg-gray-50 dark:bg-gray-900/40 px-3 py-1.5 rounded-md border border-gray-100 dark:border-gray-800">
                                    {isDeletedView ? 'Archived' : formatDateRange()} • <strong className="text-gray-700 dark:text-gray-300">{orders.length}</strong> {orders.length === 1 ? 'order' : 'orders'}
                                </span>
                                {!isDeletedView && (
                                    <Link
                                        href={route('orders.create')}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition shadow-sm font-medium text-sm whitespace-nowrap"
                                    >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                                        </svg>
                                        <span>Create New Order</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 overflow-hidden shadow-sm flex flex-col sm:rounded-lg border border-gray-100 dark:border-gray-700">
                        <div className="p-0 overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                                <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                    {isDeletedView ? (
                                        <tr>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Order #</th>
                                            <th scope="col" className="w-36 max-w-[9rem] px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Customer</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status / Payment</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Deleted By / When</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Deletion Reason</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                                        </tr>
                                    ) : (
                                        <tr>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Order #</th>
                                            <th scope="col" className="w-36 max-w-[9rem] px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Customer</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Order Date</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Payment</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Payment Mode</th>
                                            <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total</th>
                                            <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actions</th>
                                        </tr>
                                    )}
                                </thead>
                                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                                    {orders.length === 0 ? (
                                        <tr>
                                            <td colSpan={isDeletedView ? 7 : 8} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                                                {isDeletedView ? (
                                                    <div className="flex flex-col items-center justify-center">
                                                        <p className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-1">
                                                            No deleted orders in archive
                                                        </p>
                                                        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm">
                                                            Orders deleted by an administrator will appear here with their deletion reason and restore option.
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col items-center justify-center">
                                                        <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded-full mb-3 text-gray-400 dark:text-gray-500">
                                                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                                            </svg>
                                                        </div>
                                                        <p className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-1">
                                                            No orders found for {periods.find(p => p.value === currentPeriod)?.label.toLowerCase() || 'this period'}
                                                        </p>
                                                        <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm mb-4">
                                                            There are no orders recorded between {formatDateRange().toLowerCase()}. Switch the filter above to view past orders or create a new order.
                                                        </p>
                                                        <div className="flex flex-wrap justify-center gap-2">
                                                            {currentPeriod !== 'full_year' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handlePeriodChange('full_year')}
                                                                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 transition"
                                                                >
                                                                    View Full Year
                                                                </button>
                                                            )}
                                                            {currentPeriod !== 'all' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handlePeriodChange('all')}
                                                                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 transition"
                                                                >
                                                                    View All Orders
                                                                </button>
                                                            )}
                                                            <Link
                                                                href={route('orders.create')}
                                                                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm"
                                                            >
                                                                Create New Order
                                                            </Link>
                                                        </div>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ) : isDeletedView ? (
                                        orders.map((item) => (
                                            <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors duration-150">
                                                <td className="px-6 py-4 whitespace-nowrap font-semibold text-gray-700 dark:text-gray-200">
                                                    <div>{item.order_number}</div>
                                                    <div className="text-[11px] font-normal text-gray-500 dark:text-gray-400">
                                                        {item.order_date ? new Date(item.order_date).toLocaleDateString() : 'N/A'}
                                                    </div>
                                                </td>
                                                <td className="w-36 max-w-[9rem] px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-gray-900 dark:text-white truncate" title={item.customer?.name}>
                                                        {item.customer?.name || '—'}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex flex-col gap-1">
                                                        <span className={`px-2.5 py-0.5 inline-flex text-[11px] leading-5 font-semibold rounded-full w-fit ${getStatusColor(item.status)}`}>
                                                            {item.status.toUpperCase().replace('_', ' ')}
                                                        </span>
                                                        <span className="text-[11px] text-gray-500 dark:text-gray-400 uppercase font-medium">
                                                            {item.payment_status}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900 dark:text-white">
                                                    ₱{parseFloat(item.order_total || 0).toFixed(2)}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-600 dark:text-gray-300">
                                                    <div className="font-semibold text-gray-900 dark:text-white">
                                                        {item.deleted_by?.name || 'Admin'}
                                                    </div>
                                                    <div className="text-gray-500 dark:text-gray-400">
                                                        {item.deleted_at ? new Date(item.deleted_at).toLocaleString() : '—'}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-xs text-gray-600 dark:text-gray-300 max-w-xs">
                                                    {item.deletion_reason || <span className="italic text-gray-400">No reason provided</span>}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-right">
                                                    <button
                                                        type="button"
                                                        disabled={restoringOrderId === item.id}
                                                        onClick={() => handleRestoreOrder(item)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition disabled:opacity-50"
                                                    >
                                                        {restoringOrderId === item.id ? 'Restoring...' : 'Restore'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        orders.map((item) => {
                                            const modes = getPaymentModes(item);
                                            const totalDiscount = parseFloat(item.discount_amount || 0) + parseFloat(item.item_discounts_total || 0);
                                            const isLockedForStaff = Boolean(item.is_locked_for_staff);
                                            const isReadOnlyRow = !can_delete_orders && isLockedForStaff;

                                            return (
                                                <tr key={item.id} className="hover:bg-[#053a8078] transition-colors duration-200">
                                                    <td className="px-6 py-4 whitespace-nowrap font-medium text-blue-600 dark:text-blue-400">
                                                        <div className="flex items-center gap-2">
                                                            <Link href={route('orders.edit', item.id)}>{item.order_number}</Link>
                                                            {isLockedForStaff && (
                                                                <span
                                                                    title="Locked for staff editing (Admin only)"
                                                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60"
                                                                >
                                                                    <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                                                                    </svg>
                                                                    <span>Locked</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="w-36 max-w-[9rem] px-6 py-4 whitespace-nowrap">
                                                        <div className="w-36 max-w-[9rem] overflow-hidden pr-2">
                                                            <div 
                                                                className="text-sm font-medium text-gray-900 dark:text-white whitespace-nowrap overflow-hidden"
                                                                style={{
                                                                    maskImage: 'linear-gradient(to right, black 60%, transparent 95%)',
                                                                    WebkitMaskImage: 'linear-gradient(to right, black 60%, transparent 95%)'
                                                                }}
                                                                title={item.customer?.name}
                                                            >
                                                                {item.customer?.name}
                                                            </div>
                                                            {item.customer?.company_name && (
                                                                <div 
                                                                    className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap overflow-hidden"
                                                                    style={{
                                                                        maskImage: 'linear-gradient(to right, black 60%, transparent 95%)',
                                                                        WebkitMaskImage: 'linear-gradient(to right, black 60%, transparent 95%)'
                                                                    }}
                                                                    title={item.customer?.company_name}
                                                                >
                                                                    {item.customer?.company_name}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                                                        {item.order_date ? new Date(item.order_date).toLocaleDateString() : 'N/A'}
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        <span className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full shadow-sm ${getStatusColor(item.status)}`}>
                                                            {item.status.toUpperCase().replace('_', ' ')}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        <div className="flex flex-col">
                                                            <span className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full shadow-sm w-fit ${item.payment_status === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : item.payment_status === 'partial' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'}`}>
                                                                {item.payment_status.toUpperCase()}
                                                            </span>
                                                            {item.payment_status === 'paid' && item.fully_paid_at && (
                                                                <span className="text-[10px] text-green-700 dark:text-green-400 font-medium tracking-tight mt-1">
                                                                    {new Date(item.fully_paid_at).toLocaleDateString()} {new Date(item.fully_paid_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                </span>
                                                            )}
                                                            {item.payment_status === 'partial' && (
                                                                <div className="mt-1 flex flex-col">
                                                                    <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium tracking-tight">Paid: ₱{parseFloat(item.payment_amount || 0).toFixed(2)}</span>
                                                                    <span className="text-[10px] text-red-600 dark:text-red-400 font-bold tracking-tight">Due: ₱{(parseFloat(item.order_total) - parseFloat(item.payment_amount || 0)).toFixed(2)}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap">
                                                        {modes.length === 0 ? (
                                                            <span className="text-gray-400 dark:text-gray-500 text-xs">—</span>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1 items-center">
                                                                {modes.map((mode, idx) => (
                                                                    <span
                                                                        key={idx}
                                                                        title={
                                                                            item.payments
                                                                                ?.filter(p => p.payment_mode === mode)
                                                                                ?.map(p => `${mode}: ₱${parseFloat(p.amount || 0).toFixed(2)}${p.reference_number ? ` (Ref: ${p.reference_number})` : ''}`)
                                                                                ?.join('\n') || mode
                                                                        }
                                                                        className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full shadow-xs ${getPaymentModeBadge(mode)}`}
                                                                    >
                                                                        {mode}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900 dark:text-white">
                                                        <div>₱{parseFloat(item.order_total).toFixed(2)}</div>
                                                        {totalDiscount > 0 && (
                                                            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                                                Disc: -₱{totalDiscount.toFixed(2)}
                                                            </div>
                                                        )}
                                                        {(item.material_wastes_count || 0) > 0 && (
                                                            <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                                                {item.waste_cost_total !== undefined && item.waste_cost_total !== null
                                                                    ? `Waste: ₱${parseFloat(item.waste_cost_total).toFixed(2)}`
                                                                    : `Waste: ${item.material_wastes_count} log(s)`}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-right flex justify-end gap-3">
                                                        <Link href={route('orders.edit', item.id)} className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300 transition">
                                                            {isReadOnlyRow ? 'View' : 'Edit / View'}
                                                        </Link>
                                                        {can_delete_orders && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setDeleteError('');
                                                                    setOrderToDelete(item);
                                                                }}
                                                                className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 transition"
                                                            >
                                                                Delete
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            {can_delete_orders && (
                <OrderDeleteDialog
                    open={Boolean(orderToDelete)}
                    onClose={() => {
                        if (!deletingOrder) {
                            setOrderToDelete(null);
                            setDeleteError('');
                        }
                    }}
                    onConfirm={confirmDeleteOrder}
                    processing={deletingOrder}
                    order={orderToDelete}
                    error={deleteError}
                />
            )}
        </AuthenticatedLayout>
    );
}
