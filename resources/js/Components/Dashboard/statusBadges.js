import { createElement } from 'react';

export const ORDER_STATUS_META = {
    quote: {
        label: 'Quote / Artwork',
        badgeClass:
            'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
        dotClass: 'bg-amber-500',
    },
    pending: {
        label: 'Queued',
        badgeClass:
            'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
        dotClass: 'bg-orange-500',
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
