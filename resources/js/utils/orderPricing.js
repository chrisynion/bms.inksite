export function roundCurrency(value) {
    const num = parseFloat(value);
    if (!Number.isFinite(num)) {
        return 0;
    }

    return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateDiscountAmount(baseAmount, discountType = 'fixed', discountValue = 0) {
    const normalizedBase = roundCurrency(Math.max(0, parseFloat(baseAmount) || 0));
    const normalizedValue = roundCurrency(Math.max(0, parseFloat(discountValue) || 0));
    const type = discountType === 'percent' ? 'percent' : 'fixed';

    if (normalizedBase <= 0 || normalizedValue <= 0) {
        return 0;
    }

    if (type === 'percent') {
        return roundCurrency(normalizedBase * (Math.min(100, normalizedValue) / 100));
    }

    return roundCurrency(Math.min(normalizedValue, normalizedBase));
}

export function calculateItemPricing(item) {
    const w = parseFloat(item?.width) > 0 ? parseFloat(item.width) : 1;
    const h = parseFloat(item?.height) > 0 ? parseFloat(item.height) : 1;
    const q = Math.max(0, parseFloat(item?.quantity) || 0);
    const p = Math.max(0, parseFloat(item?.unit_price) || 0);

    const grossTotal = roundCurrency(w * h * q * p);
    const discountType = item?.discount_type === 'percent' ? 'percent' : 'fixed';
    const rawValue = Math.max(0, parseFloat(item?.discount_value) || 0);
    const discountValue = roundCurrency(rawValue);
    const isDiscountExceeded = discountType === 'percent' ? rawValue > 100 : discountValue > grossTotal;
    const discountAmount = calculateDiscountAmount(grossTotal, discountType, discountValue);
    const netTotal = roundCurrency(Math.max(0, grossTotal - discountAmount));

    return {
        grossTotal,
        discountType,
        discountValue,
        discountAmount,
        netTotal,
        isDiscountExceeded,
    };
}

export function calculateOrderPricing(items = [], discountType = 'fixed', discountValue = 0) {
    const computedItems = (Array.isArray(items) ? items : []).map(calculateItemPricing);

    const grossSubtotal = roundCurrency(computedItems.reduce((sum, item) => sum + item.grossTotal, 0));
    const itemDiscountsTotal = roundCurrency(computedItems.reduce((sum, item) => sum + item.discountAmount, 0));
    const itemsSubtotal = roundCurrency(computedItems.reduce((sum, item) => sum + item.netTotal, 0));

    const orderDiscountType = discountType === 'percent' ? 'percent' : 'fixed';
    const rawOrderValue = Math.max(0, parseFloat(discountValue) || 0);
    const orderDiscountValue = roundCurrency(rawOrderValue);
    const isOrderDiscountExceeded =
        orderDiscountType === 'percent' ? rawOrderValue > 100 : orderDiscountValue > itemsSubtotal;
    const orderDiscountAmount = calculateDiscountAmount(itemsSubtotal, orderDiscountType, orderDiscountValue);
    const totalDiscountAmount = roundCurrency(itemDiscountsTotal + orderDiscountAmount);
    const orderTotal = roundCurrency(Math.max(0, itemsSubtotal - orderDiscountAmount));

    return {
        items: computedItems,
        grossSubtotal,
        itemDiscountsTotal,
        itemsSubtotal,
        orderDiscountType,
        orderDiscountValue,
        orderDiscountAmount,
        totalDiscountAmount,
        orderTotal,
        isOrderDiscountExceeded,
    };
}
