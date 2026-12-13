export function parseQuotationPrice(value) {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const normalized = trimmed
        .replace(/^(?:PHP|₱|\$)\s*/i, '')
        .replace(/,/g, '')
        .trim();

    if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
        return null;
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
}

export function calculateOptionsTotal(tableOptions = []) {
    if (!Array.isArray(tableOptions)) {
        return 0;
    }
    return tableOptions.reduce((sum, opt) => {
        const parsed = parseQuotationPrice(opt?.price);
        return parsed !== null ? sum + parsed : sum;
    }, 0);
}

export function formatQuotationPrice(amount, currencySymbol = '₱') {
    const numeric = Number.isFinite(amount) ? amount : 0;
    return `${currencySymbol}${numeric.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
