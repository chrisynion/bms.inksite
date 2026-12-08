import { createElement } from 'react';

export const ORDER_STATUS_META = {
    quote: {
        label: 'Quote / Artwork',
        badgeClass:
            'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
        dotClass: 'bg-indigo-500',
    },
    pending: {
        label: 'Queued',
        badgeClass:
            'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
        dotClass: 'bg-sky-500',
    },
    in_progress: {
        label: 'Printing',
        badgeClass:
            'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
        dotClass: 'bg-blue-600',
    },
    ready: {
        label: 'Ready for Pickup',
        badgeClass:
            'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        dotClass: 'bg-emerald-500',
    },
    completed: {
        label: 'Completed',
        badgeClass:
            'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dotClass: 'bg-emerald-500',
    },
    cancelled: {
        label: 'Cancelled',
        badgeClass:
            'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
        dotClass: 'bg-slate-400',
    },
};

export const PIPELINE_STAGE_ORDER = [
    'quote',
    'pending',
    'in_progress',
    'ready',
];

export const PIPELINE_STAGE_META = {
    quote: {
        key: 'quote',
        label: 'Quote',
        shortLabel: 'QUOTE',
        hex: '#6366f1',
        dotClass: 'bg-indigo-500',
        pillClass:
            'border-indigo-200/90 bg-indigo-50/75 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 dark:border-indigo-800/80 dark:bg-indigo-950/45 dark:text-indigo-300 dark:hover:border-indigo-700',
        subtitleClass: 'text-indigo-600/85 dark:text-indigo-300/80',
        badgeClass:
            'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    },
    pending: {
        key: 'pending',
        label: 'Queued',
        shortLabel: 'QUEUED',
        hex: '#0ea5e9',
        dotClass: 'bg-sky-500',
        pillClass:
            'border-sky-200/90 bg-sky-50/75 text-sky-700 hover:border-sky-300 hover:bg-sky-50 dark:border-sky-800/80 dark:bg-sky-950/45 dark:text-sky-300 dark:hover:border-sky-700',
        subtitleClass: 'text-sky-600/85 dark:text-sky-300/80',
        badgeClass:
            'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    },
    in_progress: {
        key: 'in_progress',
        label: 'Printing',
        shortLabel: 'PRINTING',
        hex: '#2563eb',
        dotClass: 'bg-blue-600',
        pillClass:
            'border-blue-200/90 bg-blue-50/75 text-blue-700 hover:border-blue-300 hover:bg-blue-50 dark:border-blue-800/80 dark:bg-blue-950/45 dark:text-blue-300 dark:hover:border-blue-700',
        subtitleClass: 'text-blue-600/85 dark:text-blue-300/80',
        badgeClass:
            'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    },
    ready: {
        key: 'ready',
        label: 'Ready',
        shortLabel: 'READY',
        hex: '#10b981',
        dotClass: 'bg-emerald-500',
        pillClass:
            'border-emerald-200/90 bg-emerald-50/75 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-800/80 dark:bg-emerald-950/45 dark:text-emerald-300 dark:hover:border-emerald-700',
        subtitleClass: 'text-emerald-600/85 dark:text-emerald-300/80',
        badgeClass:
            'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    },
};

export function getOrderStatusMeta(status) {
    if (status && ORDER_STATUS_META[status]) {
        return ORDER_STATUS_META[status];
    }
    const fallbackLabel = status
        ? String(status).replace(/_/g, ' ')
        : 'Unknown';

    return {
        label: fallbackLabel,
        badgeClass:
            'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dotClass: 'bg-slate-400',
    };
}

export function OrderStatusBadge({ status, size = 'sm', className = '' }) {
    const meta = getOrderStatusMeta(status);
    const sizeClass =
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';

    return createElement(
        'span',
        {
            className: `inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${sizeClass} ${meta.badgeClass} ${className}`.trim(),
        },
        createElement('span', {
            className: `h-1.5 w-1.5 rounded-full shrink-0 ${meta.dotClass}`,
            'aria-hidden': 'true',
        }),
        meta.label,
    );
}

export const HEALTH_BADGE_STYLES = {
    on: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    watch: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    over: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

export const HEALTH_CELL_STYLES = {
    on: 'bg-emerald-50/75 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/80 dark:text-emerald-300',
    watch: 'bg-amber-50/85 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800/80 dark:text-amber-300',
    over: 'bg-rose-50/85 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800/80 dark:text-rose-300',
};
