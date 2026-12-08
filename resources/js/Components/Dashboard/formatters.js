export function formatPeso(value, compact = false) {
    const num = Number(value) || 0;
    if (compact) {
        const abs = Math.abs(num);
        const sign = num < 0 ? '-' : '';
        if (abs >= 1_000_000) {
            return `${sign}₱${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
        }
        if (abs >= 1_000) {
            return `${sign}₱${Math.round(abs / 1_000)}k`;
        }
        return `${sign}₱${Math.round(abs).toLocaleString('en-PH')}`;
    }

    return `₱${new Intl.NumberFormat('en-PH', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(num)}`;
}

export function formatPesoExact(value) {
    const num = Number(value) || 0;
    return `₱${new Intl.NumberFormat('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num)}`;
}

export const DONUT_COLORS = [
    '#2563eb', // blue-600
    '#0ea5e9', // sky-500
    '#64748b', // slate-500
    '#94a3b8', // slate-400
    '#cbd5e1', // slate-300
];

export const SEMANTIC_DONUT_COLORS = {
    emerald: '#059669',
    amber: '#d97706',
    rose: '#e11d48',
    blue: '#2563eb',
    sky: '#0284c7',
    slate: '#64748b',
};

export const PIPELINE_STAGE_COLORS = {
    quote: '#6366f1', // Slate/Indigo
    pending: '#0ea5e9', // Amber/Sky
    in_progress: '#2563eb', // Blue/Cyan
    ready: '#10b981', // Emerald
    overdue: '#e11d48', // Rose/Red highlight
};

export const CATEGORY_BAR_COLORS = [
    '#2563eb',
    '#10b981',
    '#0ea5e9',
    '#6366f1',
    '#64748b',
];

export function formatDeltaPct(delta) {
    if (delta === null || delta === undefined || Number.isNaN(Number(delta))) {
        return null;
    }
    const num = Number(delta);
    const rounded = Math.round(num * 10) / 10;
    const sign = rounded > 0 ? '+' : '';
    return `${sign}${rounded.toFixed(1).replace(/\.0$/, '')}%`;
}

export function formatTurnaround(avgHours) {
    if (
        avgHours === null ||
        avgHours === undefined ||
        Number.isNaN(Number(avgHours))
    ) {
        return '—';
    }
    const hrs = Number(avgHours);
    if (hrs < 24) {
        return `${hrs.toFixed(1).replace(/\.0$/, '')} hrs`;
    }
    const days = hrs / 24;
    return `${days.toFixed(1).replace(/\.0$/, '')} days`;
}
