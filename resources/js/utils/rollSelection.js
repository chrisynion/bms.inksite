const UNIT_TO_FEET = {
    ft: 1,
    in: 1 / 12,
    m: 3.280839895,
    cm: 0.03280839895,
};

export function getRollWidthInFeet(material) {
    const rawWidth = parseFloat(material?.roll_width);
    if (!Number.isFinite(rawWidth) || rawWidth <= 0) {
        return null;
    }

    const unit = String(material?.roll_width_unit || 'ft').trim().toLowerCase();
    const factor = UNIT_TO_FEET[unit];
    if (!factor) {
        return null;
    }

    return rawWidth * factor;
}

export function isSelectableFlag(value) {
    return value === true || value === 1 || value === '1' || value === 'true';
}

export function getSelectableMaterials(service) {
    if (!Array.isArray(service?.inventory_items)) {
        return [];
    }

    return service.inventory_items.filter((material) => isSelectableFlag(material?.pivot?.is_selectable));
}

export function estimateMaterialDeduction(material, width, height, quantity = 1) {
    const qty = Math.max(0, parseFloat(quantity) || 0);
    const pivotQty = parseFloat(material?.pivot?.quantity ?? 1);
    const safePivotQty = Number.isFinite(pivotQty) && pivotQty >= 0 ? pivotQty : 1;

    const w = parseFloat(width) || 0;
    const h = parseFloat(height) || 0;
    const isRoll = String(material?.form || '').toLowerCase() === 'roll';

    const multiplier = isRoll && w > 0 && h > 0 ? w * h * qty : qty;

    return Math.round(multiplier * safePivotQty * 100) / 100;
}

export function findBestFitMaterial(selectableMaterials = [], width, height, quantity = 1) {
    if (!Array.isArray(selectableMaterials) || selectableMaterials.length === 0) {
        return { bestFit: null, reason: 'none' };
    }

    if (selectableMaterials.length === 1) {
        return { bestFit: selectableMaterials[0], reason: 'single' };
    }

    const w = parseFloat(width) || 0;
    const h = parseFloat(height) || 0;
    if (w <= 0 || h <= 0) {
        return { bestFit: null, reason: 'no_dimensions' };
    }

    const withWidths = selectableMaterials
        .map((material) => ({
            material,
            widthFt: getRollWidthInFeet(material),
            stock: parseFloat(material?.stock) || 0,
            needed: estimateMaterialDeduction(material, w, h, quantity),
        }))
        .filter((entry) => entry.widthFt !== null);

    if (withWidths.length === 0) {
        return { bestFit: null, reason: 'no_roll_widths' };
    }

    const requiredWidthFt = Math.min(w, h);
    const fitting = withWidths
        .filter((entry) => entry.widthFt + 0.0001 >= requiredWidthFt)
        .sort((a, b) => {
            if (Math.abs(a.widthFt - b.widthFt) > 0.0001) {
                return a.widthFt - b.widthFt;
            }
            return b.stock - a.stock;
        });

    if (fitting.length === 0) {
        return { bestFit: null, reason: 'exceeds_all' };
    }

    const sufficient = fitting.find((entry) => entry.stock >= entry.needed);
    if (sufficient) {
        return { bestFit: sufficient.material, reason: 'best_fit' };
    }

    const inStock = fitting.find((entry) => entry.stock > 0);
    if (inStock) {
        return { bestFit: inStock.material, reason: 'low_stock_fit' };
    }

    return { bestFit: null, reason: 'out_of_stock' };
}

export function formatSelectableMaterialOption(material, isBestFit = false) {
    const rawWidth = parseFloat(material?.roll_width);
    const hasWidth = Number.isFinite(rawWidth) && rawWidth > 0;
    const widthUnit = material?.roll_width_unit || 'ft';
    const widthLabel = hasWidth ? ` [${rawWidth}${widthUnit}]` : '';
    const stock = material?.stock ?? 0;
    const formSuffix = material?.form ? ` ${material.form}` : '';
    const bestFitSuffix = isBestFit ? ' (Best Fit)' : '';

    return `${material?.name || 'Material'}${widthLabel} — Stock: ${stock}${formSuffix}${bestFitSuffix}`;
}
