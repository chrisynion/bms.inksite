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
