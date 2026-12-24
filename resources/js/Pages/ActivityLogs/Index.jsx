import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { Fragment, useState } from 'react';

const ACTION_BADGE_CLASSES = {
    created: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    updated: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
    cancelled: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    deleted: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    restored: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
    invoice_created: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
    invoice_updated: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
    invoice_deleted: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    payment_added: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    payment_deleted: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
};

function formatAuditValue(value) {
    if (value === null || value === undefined || value === '') {
        return '—';
    }
    if (typeof value === 'number') {
        return Number.isInteger(value) ? String(value) : value.toFixed(2);
    }
    if (typeof value === 'boolean') {
        return value ? 'Yes' : 'No';
    }
    return String(value);
}

export default function Index({
    auth,
    logs,
    filters = {},
    actions = {},
    users = [],
    summary_stats = {},
}) {
    const [expandedIds, setExpandedIds] = useState({});
    const filterForm = useForm({
        search: filters.search || '',
        action: filters.action || '',
        user_id: filters.user_id || '',
        date_from: filters.date_from || '',
        date_to: filters.date_to || '',
    });

    const toggleExpand = (id) => {
        setExpandedIds((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    const applyFilters = (e) => {
        e.preventDefault();
        filterForm.get(route('activity-logs.index'), {
            preserveState: true,
            replace: true,
        });
    };

    const resetFilters = () => {
        filterForm.setData({
            search: '',
            action: '',
            user_id: '',
            date_from: '',
            date_to: '',
        });
        router.get(route('activity-logs.index'), {}, { preserveState: false });
    };

    const rows = logs?.data || [];
    const paginationLinks = logs?.links || [];

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="font-semibold text-xl text-gray-800 dark:text-gray-200 leading-tight">
                            Activity Logs
                        </h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Admin-only immutable audit trail for orders, invoices, and payments
                        </p>
                    </div>
                    <Link
                        href={route('orders.index', { view: 'deleted' })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                    >
                        <span>Deleted Orders Archive ({summary_stats.deleted_orders_count ?? 0})</span>
                    </Link>
                </div>
            }
        >
            <Head title="Activity Logs" />

            <div className="py-10">
                <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 shadow-xs">
                            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Total Events</p>
                            <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{summary_stats.total_events ?? 0}</p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 shadow-xs">
                            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">Edits</p>
                            <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{summary_stats.edits_count ?? 0}</p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 shadow-xs">
                            <p className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">Cancellations</p>
                            <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{summary_stats.cancellations_count ?? 0}</p>
                        </div>
                        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 shadow-xs">
                            <p className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">Deletions</p>
                            <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{summary_stats.deletions_count ?? 0}</p>
                        </div>
                    </div>

                    {/* Filter Bar */}
                    <form
                        onSubmit={applyFilters}
                        className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 shadow-xs"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                            <div className="lg:col-span-2">
                                <label htmlFor="audit-search" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                    Search
                                </label>
                                <input
                                    id="audit-search"
                                    type="text"
                                    value={filterForm.data.search}
                                    onChange={(e) => filterForm.setData('search', e.target.value)}
                                    placeholder="Order #, customer, actor, summary, reason..."
                                    className="block w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label htmlFor="audit-action" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                    Action
                                </label>
                                <select
                                    id="audit-action"
                                    value={filterForm.data.action}
                                    onChange={(e) => filterForm.setData('action', e.target.value)}
                                    className="block w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                >
                                    <option value="">All Actions</option>
                                    {Object.entries(actions).map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="audit-user" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                    User
                                </label>
                                <select
                                    id="audit-user"
                                    value={filterForm.data.user_id}
                                    onChange={(e) => filterForm.setData('user_id', e.target.value)}
                                    className="block w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                >
                                    <option value="">All Users</option>
                                    {users.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.name} ({u.role})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="audit-date-from" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                    From Date
                                </label>
                                <input
                                    id="audit-date-from"
                                    type="date"
                                    value={filterForm.data.date_from}
                                    onChange={(e) => filterForm.setData('date_from', e.target.value)}
                                    className="block w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label htmlFor="audit-date-to" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                                    To Date
                                </label>
                                <input
                                    id="audit-date-to"
                                    type="date"
                                    value={filterForm.data.date_to}
                                    onChange={(e) => filterForm.setData('date_to', e.target.value)}
                                    className="block w-full rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                />
                            </div>
                        </div>
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                            >
                                Reset
                            </button>
                            <button
                                type="submit"
                                disabled={filterForm.processing}
                                className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition disabled:opacity-50"
                            >
                                {filterForm.processing ? 'Filtering...' : 'Apply Filters'}
                            </button>
                        </div>
                    </form>

                    {/* Audit Log Table */}
                    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm">
                                <thead className="bg-gray-50 dark:bg-gray-900">
                                    <tr>
                                        <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">When</th>
                                        <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Actor</th>
                                        <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Action</th>
                                        <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Order / Customer</th>
                                        <th scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Summary</th>
                                        <th scope="col" className="px-5 py-3.5 text-right text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                                                <p className="text-base font-semibold text-gray-800 dark:text-gray-200">No activity logs found</p>
                                                <p className="text-sm mt-1">Adjust your filters or wait for order, invoice, or payment events to be recorded.</p>
                                            </td>
                                        </tr>
                                    ) : (
                                        rows.map((log) => {
                                            const isExpanded = Boolean(expandedIds[log.id]);
                                            const hasDetails = (Array.isArray(log.changes) && log.changes.length > 0) || Boolean(log.snapshot);
                                            const badgeClass = ACTION_BADGE_CLASSES[log.action] || 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300';

                                            return (
                                                <Fragment key={log.id}>
                                                    <tr className="hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors">
                                                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-gray-600 dark:text-gray-300">
                                                            {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                                                        </td>
                                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                                            <div className="font-semibold text-gray-900 dark:text-white text-xs">{log.actor_name || 'System'}</div>
                                                            <span className="inline-flex mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                                                {log.actor_role || 'system'}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}`}>
                                                                {log.action_label}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5 whitespace-nowrap">
                                                            <div className="flex items-center gap-1.5">
                                                                {log.order_id && !log.order_deleted ? (
                                                                    <Link
                                                                        href={route('orders.edit', log.order_id)}
                                                                        className="font-semibold text-xs text-blue-600 hover:underline dark:text-blue-400"
                                                                    >
                                                                        {log.order_number}
                                                                    </Link>
                                                                ) : (
                                                                    <span className="font-semibold text-xs text-gray-700 dark:text-gray-200">
                                                                        {log.order_number}
                                                                    </span>
                                                                )}
                                                                {log.order_deleted && (
                                                                    <Link
                                                                        href={route('orders.index', { view: 'deleted' })}
                                                                        className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-900/40 dark:text-rose-300"
                                                                    >
                                                                        Deleted
                                                                    </Link>
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-gray-500 dark:text-gray-400">
                                                                {log.customer_name || '—'}
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-xs text-gray-700 dark:text-gray-200 max-w-md">
                                                            <div>{log.summary || '—'}</div>
                                                            {log.reason && (
                                                                <div className="mt-1 text-rose-700 dark:text-rose-300 font-medium">
                                                                    Reason: {log.reason}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                                                            {hasDetails ? (
                                                                <button
                                                                    type="button"
                                                                    aria-expanded={isExpanded}
                                                                    onClick={() => toggleExpand(log.id)}
                                                                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
                                                                >
                                                                    {isExpanded ? 'Hide' : 'Details'}
                                                                </button>
                                                            ) : (
                                                                <span className="text-xs text-gray-400">—</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                    {isExpanded && hasDetails && (
                                                        <tr className="bg-slate-50/80 dark:bg-slate-900/50">
                                                            <td colSpan={6} className="px-6 py-4 space-y-4">
                                                                {Array.isArray(log.changes) && log.changes.length > 0 && (
                                                                    <div>
                                                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                                                                            Field Changes
                                                                        </h4>
                                                                        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
                                                                            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-xs">
                                                                                <thead className="bg-gray-50 dark:bg-gray-900/70">
                                                                                    <tr>
                                                                                        <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-500 dark:text-gray-400">Field</th>
                                                                                        <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-500 dark:text-gray-400">Before</th>
                                                                                        <th scope="col" className="px-3 py-2 text-left font-semibold text-gray-500 dark:text-gray-400">After</th>
                                                                                    </tr>
                                                                                </thead>
                                                                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                                                                                    {log.changes.map((chg, idx) => (
                                                                                        <tr key={idx}>
                                                                                            <td className="px-3 py-2 font-medium text-gray-700 dark:text-gray-200">{chg.label || chg.field}</td>
                                                                                            <td className="px-3 py-2 text-rose-700 dark:text-rose-300">{formatAuditValue(chg.before)}</td>
                                                                                            <td className="px-3 py-2 text-emerald-700 dark:text-emerald-300 font-medium">{formatAuditValue(chg.after)}</td>
                                                                                        </tr>
                                                                                    ))}
                                                                                </tbody>
                                                                            </table>
                                                                        </div>
                                                                    </div>
                                                                )}

                                                                {log.snapshot && (
                                                                    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 text-xs space-y-2">
                                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                                            <h4 className="font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                                                                Snapshot
                                                                            </h4>
                                                                            {log.ip_address && (
                                                                                <span className="text-[11px] text-gray-400">IP: {log.ip_address}</span>
                                                                            )}
                                                                        </div>
                                                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-gray-700 dark:text-gray-300">
                                                                            <div><span className="text-gray-500">Status:</span> <span className="font-semibold">{log.snapshot.status || '—'}</span></div>
                                                                            <div><span className="text-gray-500">Payment:</span> <span className="font-semibold">{log.snapshot.payment_status || '—'}</span></div>
                                                                            <div><span className="text-gray-500">Total:</span> <span className="font-semibold">₱{Number(log.snapshot.order_total || 0).toFixed(2)}</span></div>
                                                                            <div><span className="text-gray-500">Paid:</span> <span className="font-semibold">₱{Number(log.snapshot.payment_amount || 0).toFixed(2)}</span></div>
                                                                        </div>
                                                                        {Array.isArray(log.snapshot.items) && log.snapshot.items.length > 0 && (
                                                                            <div className="pt-2 border-t border-gray-100 dark:border-gray-700">
                                                                                <span className="font-semibold text-gray-500 dark:text-gray-400">Items ({log.snapshot.items.length}):</span>
                                                                                <ul className="mt-1 list-disc list-inside space-y-0.5 text-gray-600 dark:text-gray-300">
                                                                                    {log.snapshot.items.map((it, idx) => (
                                                                                        <li key={idx}>
                                                                                            {it.description || it.service_name || 'Item'} — Qty {it.quantity} — ₱{Number(it.total_price || 0).toFixed(2)}
                                                                                        </li>
                                                                                    ))}
                                                                                </ul>
                                                                            </div>
                                                                        )}
                                                                        {Array.isArray(log.snapshot.payments) && log.snapshot.payments.length > 0 && (
                                                                            <div className="pt-2 border-t border-gray-100 dark:border-gray-700">
                                                                                <span className="font-semibold text-gray-500 dark:text-gray-400">Payments ({log.snapshot.payments.length}):</span>
                                                                                <ul className="mt-1 list-disc list-inside space-y-0.5 text-gray-600 dark:text-gray-300">
                                                                                    {log.snapshot.payments.map((pm, idx) => (
                                                                                        <li key={idx}>
                                                                                            {pm.payment_mode} — ₱{Number(pm.amount || 0).toFixed(2)}{pm.payment_date ? ` (${pm.payment_date})` : ''}{pm.reference_number ? ` · Ref: ${pm.reference_number}` : ''}
                                                                                        </li>
                                                                                    ))}
                                                                                </ul>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        {paginationLinks.length > 3 && (
                            <div className="px-5 py-3 border-t border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                    Showing {logs.from || 0}–{logs.to || 0} of {logs.total || 0}
                                </span>
                                <nav aria-label="Pagination" className="flex flex-wrap gap-1">
                                    {paginationLinks.map((link, idx) => {
                                        const label = link.label
                                            .replace(/&laquo;/g, '«')
                                            .replace(/&raquo;/g, '»')
                                            .replace(/<[^>]+>/g, '');

                                        if (!link.url) {
                                            return (
                                                <span
                                                    key={idx}
                                                    className="px-2.5 py-1 text-xs rounded border border-gray-200 dark:border-gray-700 text-gray-400 dark:text-gray-500"
                                                >
                                                    {label}
                                                </span>
                                            );
                                        }

                                        return (
                                            <Link
                                                key={idx}
                                                href={link.url}
                                                preserveState
                                                className={`px-2.5 py-1 text-xs rounded border transition ${
                                                    link.active
                                                        ? 'bg-indigo-600 border-indigo-600 text-white font-semibold'
                                                        : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                }`}
                                            >
                                                {label}
                                            </Link>
                                        );
                                    })}
                                </nav>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}
