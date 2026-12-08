import { useEffect, useId, useMemo, useRef } from 'react';
import { useForm } from '@inertiajs/react';
import NativeDialog from '@/Components/NativeDialog';
import SearchableSelect from '@/Components/SearchableSelect';

function getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export default function MaterialWasteModal({
    open = false,
    onClose = () => {},
    inventoryItems = [],
    wasteReasons = {},
    employees = [],
    order = null,
    orderMaterialIds = [],
    orderItemMaterials = {},
    showCosts = false,
}) {
    const baseId = useId();
    const titleId = `${baseId}-title`;
    const errorSummaryId = `${baseId}-error-summary`;

    const errorSummaryRef = useRef(null);
    const materialInputRef = useRef(null);
    const orderItemRef = useRef(null);
    const quantityRef = useRef(null);
    const widthRef = useRef(null);
    const heightRef = useRef(null);
    const reasonRef = useRef(null);
    const employeeRef = useRef(null);
    const wasteDateRef = useRef(null);
    const notesRef = useRef(null);

    const defaultEmployeeId = order?.assigned_to ? String(order.assigned_to) : '';

    const { data, setData, post, processing, errors, clearErrors, reset } = useForm({
        order_id: order?.id || '',
        order_item_id: '',
        inventory_item_id: '',
        quantity: '1',
        width: '',
        height: '',
        reason: 'misprint',
        employee_id: defaultEmployeeId,
        waste_date: getTodayDateString(),
        notes: '',
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        clearErrors();
        setData({
            order_id: order?.id || '',
            order_item_id: '',
            inventory_item_id: '',
            quantity: '1',
            width: '',
            height: '',
            reason: 'misprint',
            employee_id: order?.assigned_to ? String(order.assigned_to) : '',
            waste_date: getTodayDateString(),
            notes: '',
        });
    }, [open, order?.id, order?.assigned_to]);

    const orderMaterialSet = useMemo(
        () => new Set((orderMaterialIds || []).map((id) => Number(id))),
        [orderMaterialIds]
    );

    const materialOptions = useMemo(() => {
        const sorted = [...inventoryItems].sort((a, b) => {
            const aInOrder = orderMaterialSet.has(Number(a.id)) ? 0 : 1;
            const bInOrder = orderMaterialSet.has(Number(b.id)) ? 0 : 1;
            if (aInOrder !== bInOrder) {
                return aInOrder - bInOrder;
            }
            return String(a.name || '').localeCompare(String(b.name || ''));
        });

        return sorted.map((item) => {
            const inOrderPrefix = orderMaterialSet.has(Number(item.id)) ? '★ Used in order — ' : '';
            const formSuffix = item.form ? ` ${item.form}` : '';
            return {
                id: item.id,
                name: `${inOrderPrefix}${item.name} (Stock: ${item.stock}${formSuffix})`,
            };
        });
    }, [inventoryItems, orderMaterialSet]);

    const selectedMaterial = useMemo(
        () => inventoryItems.find((item) => String(item.id) === String(data.inventory_item_id)) || null,
        [inventoryItems, data.inventory_item_id]
    );

    const isRoll = selectedMaterial?.form?.toLowerCase() === 'roll';
    const qtyNum = parseFloat(data.quantity) || 0;
    const widthNum = parseFloat(data.width) || 0;
    const heightNum = parseFloat(data.height) || 0;
    const hasDimensions = isRoll && widthNum > 0 && heightNum > 0;
    const previewDeduction = qtyNum > 0 ? (hasDimensions ? widthNum * heightNum * qtyNum : qtyNum) : 0;

    const previewUnitCost = useMemo(() => {
        if (!selectedMaterial || !showCosts) {
            return 0;
        }
        if (isRoll) {
            return parseFloat(selectedMaterial.price_sqft) > 0
                ? parseFloat(selectedMaterial.price_sqft)
                : parseFloat(selectedMaterial.price || 0);
        }
        return parseFloat(selectedMaterial.price || 0) > 0
            ? parseFloat(selectedMaterial.price)
            : parseFloat(selectedMaterial.purchase_price || 0);
    }, [selectedMaterial, isRoll, showCosts]);

    const previewCost = previewDeduction * previewUnitCost;
    const currentStock = selectedMaterial ? parseFloat(selectedMaterial.stock || 0) : null;
    const exceedsStock = currentStock !== null && previewDeduction > currentStock;

    const handleMaterialChange = (nextMaterialId) => {
        clearErrors('inventory_item_id', 'width', 'height');
        const nextMaterial = inventoryItems.find((item) => String(item.id) === String(nextMaterialId)) || null;
        const nextIsRoll = nextMaterial?.form?.toLowerCase() === 'roll';

        let nextWidth = nextIsRoll ? data.width : '';
        let nextHeight = nextIsRoll ? data.height : '';

        if (nextIsRoll && !nextWidth && !nextHeight && data.order_item_id && order?.items) {
            const linkedItem = order.items.find((i) => String(i.id) === String(data.order_item_id));
            if (linkedItem?.width && linkedItem?.height) {
                nextWidth = String(linkedItem.width);
                nextHeight = String(linkedItem.height);
            }
        }

        setData((prev) => ({
            ...prev,
            inventory_item_id: nextMaterialId || '',
            width: nextWidth,
            height: nextHeight,
        }));
    };

    const handleOrderItemChange = (nextOrderItemId) => {
        clearErrors('order_item_id', 'width', 'height');
        const selectedOrderItem = order?.items?.find((i) => String(i.id) === String(nextOrderItemId)) || null;

        let nextMaterialId = data.inventory_item_id;
        if (!nextMaterialId && selectedOrderItem) {
            const linkedIds = orderItemMaterials[selectedOrderItem.id] || [];
            if (linkedIds.length > 0) {
                nextMaterialId = linkedIds[0];
            }
        }

        const targetMaterial = inventoryItems.find((item) => String(item.id) === String(nextMaterialId)) || null;
        const targetIsRoll = targetMaterial?.form?.toLowerCase() === 'roll';

        let nextWidth = data.width;
        let nextHeight = data.height;
        if (selectedOrderItem && targetIsRoll && selectedOrderItem.width && selectedOrderItem.height) {
            nextWidth = String(selectedOrderItem.width);
            nextHeight = String(selectedOrderItem.height);
        } else if (!targetIsRoll) {
            nextWidth = '';
            nextHeight = '';
        }

        setData((prev) => ({
            ...prev,
            order_item_id: nextOrderItemId,
            inventory_item_id: nextMaterialId,
            width: nextWidth,
            height: nextHeight,
        }));
    };

    const focusFirstError = (errs) => {
        const refMap = {
            inventory_item_id: materialInputRef,
            order_item_id: orderItemRef,
            quantity: quantityRef,
            width: widthRef,
            height: heightRef,
            reason: reasonRef,
            employee_id: employeeRef,
            waste_date: wasteDateRef,
            notes: notesRef,
        };

        const firstKey = Object.keys(errs || {})[0];
        const targetRef = firstKey ? refMap[firstKey] : null;
        if (targetRef?.current instanceof HTMLElement) {
            targetRef.current.focus();
            return;
        }
        errorSummaryRef.current?.focus();
    };

    const submit = (event) => {
        event.preventDefault();
        post(route('material-wastes.store'), {
            preserveScroll: true,
            onSuccess: () => {
                if (order?.id && typeof sessionStorage !== 'undefined') {
                    sessionStorage.setItem('orders_need_refresh', 'true');
                }
                reset();
                onClose();
            },
            onError: (errs) => {
                focusFirstError(errs);
            },
        });
    };

    const errorEntries = Object.entries(errors || {});
    const reasonEntries = Object.entries(wasteReasons || {});

    return (
        <NativeDialog
            open={open}
            onClose={() => {
                if (!processing) {
                    onClose();
                }
            }}
            titleId={titleId}
            maxWidth="xl"
            closeable={!processing}
        >
            <form onSubmit={submit} aria-labelledby={titleId} className="p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-gray-200 dark:border-gray-700 pb-4">
                    <div>
                        <h1 id={titleId} className="text-lg font-bold text-gray-900 dark:text-white">
                            {order ? `Log Material Waste — ${order.order_number}` : 'Log Shop Material Waste'}
                        </h1>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            {order
                                ? 'Deducts spoiled or reprinted material from inventory without changing customer billing or invoices.'
                                : 'Deducts general shop spoilage, printhead cleaning, or damaged stock from inventory.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={processing}
                        aria-label="Close material waste dialog"
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {errorEntries.length > 0 && (
                    <div
                        ref={errorSummaryRef}
                        id={errorSummaryId}
                        tabIndex={-1}
                        role="alert"
                        aria-live="polite"
                        className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-200"
                    >
                        <p className="font-bold">Please fix the following before logging waste:</p>
                        <ul className="mt-1 list-disc list-inside space-y-0.5">
                            {errorEntries.map(([field, message]) => (
                                <li key={field}>{message}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {order && Array.isArray(order.items) && order.items.length > 0 && (
                    <div>
                        <label
                            htmlFor={`${baseId}-order-item`}
                            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            Related Line Item (Optional)
                        </label>
                        <select
                            ref={orderItemRef}
                            id={`${baseId}-order-item`}
                            name="order_item_id"
                            value={data.order_item_id}
                            onChange={(e) => handleOrderItemChange(e.target.value)}
                            aria-invalid={errors.order_item_id ? 'true' : 'false'}
                            aria-describedby={errors.order_item_id ? `${baseId}-order-item-error` : `${baseId}-order-item-help`}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="">-- General Order Waste --</option>
                            {order.items.map((item, idx) => (
                                <option key={item.id} value={item.id}>
                                    #{idx + 1}: {item.description || 'Line Item'} (Qty: {item.quantity}
                                    {item.width && item.height ? `, ${item.width} × ${item.height} ft` : ''})
                                </option>
                            ))}
                        </select>
                        <p id={`${baseId}-order-item-help`} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            Selecting a line item pre-fills its material or roll dimensions when available.
                        </p>
                        {errors.order_item_id && (
                            <p id={`${baseId}-order-item-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                {errors.order_item_id}
                            </p>
                        )}
                    </div>
                )}

                <div>
                    <label
                        htmlFor={`${baseId}-material`}
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                        Material <span aria-hidden="true" className="text-rose-600">*</span>
                    </label>
                    <SearchableSelect
                        id={`${baseId}-material`}
                        name="inventory_item_id"
                        inputRef={materialInputRef}
                        autoFocus
                        options={materialOptions}
                        value={data.inventory_item_id}
                        onChange={handleMaterialChange}
                        placeholder="-- Search inventory material --"
                        ariaInvalid={errors.inventory_item_id ? 'true' : 'false'}
                        ariaDescribedBy={errors.inventory_item_id ? `${baseId}-material-error` : `${baseId}-material-help`}
                    />
                    <p id={`${baseId}-material-help`} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {selectedMaterial
                            ? `Current stock: ${selectedMaterial.stock} ${selectedMaterial.form || 'units'}`
                            : orderMaterialIds.length > 0
                                ? 'Materials linked to this order are marked with ★ at the top.'
                                : 'Select the inventory item that was wasted.'}
                    </p>
                    {errors.inventory_item_id && (
                        <p id={`${baseId}-material-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                            {errors.inventory_item_id}
                        </p>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label
                            htmlFor={`${baseId}-quantity`}
                            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            {isRoll ? 'Quantity / Copies *' : 'Wasted Quantity *'}
                        </label>
                        <input
                            ref={quantityRef}
                            id={`${baseId}-quantity`}
                            name="quantity"
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0.01"
                            required
                            value={data.quantity}
                            onChange={(e) => {
                                clearErrors('quantity');
                                setData('quantity', e.target.value);
                            }}
                            aria-invalid={errors.quantity ? 'true' : 'false'}
                            aria-describedby={errors.quantity ? `${baseId}-quantity-error` : undefined}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                        />
                        {errors.quantity && (
                            <p id={`${baseId}-quantity-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                {errors.quantity}
                            </p>
                        )}
                    </div>

                    {isRoll && (
                        <>
                            <div>
                                <label
                                    htmlFor={`${baseId}-width`}
                                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                                >
                                    Width (ft)
                                </label>
                                <input
                                    ref={widthRef}
                                    id={`${baseId}-width`}
                                    name="width"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0.01"
                                    placeholder="Optional"
                                    value={data.width}
                                    onChange={(e) => {
                                        clearErrors('width');
                                        setData('width', e.target.value);
                                    }}
                                    aria-invalid={errors.width ? 'true' : 'false'}
                                    aria-describedby={errors.width ? `${baseId}-width-error` : `${baseId}-roll-help`}
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                                />
                                {errors.width && (
                                    <p id={`${baseId}-width-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                        {errors.width}
                                    </p>
                                )}
                            </div>
                            <div>
                                <label
                                    htmlFor={`${baseId}-height`}
                                    className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                                >
                                    Height (ft)
                                </label>
                                <input
                                    ref={heightRef}
                                    id={`${baseId}-height`}
                                    name="height"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0.01"
                                    placeholder="Optional"
                                    value={data.height}
                                    onChange={(e) => {
                                        clearErrors('height');
                                        setData('height', e.target.value);
                                    }}
                                    aria-invalid={errors.height ? 'true' : 'false'}
                                    aria-describedby={errors.height ? `${baseId}-height-error` : `${baseId}-roll-help`}
                                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                                />
                                {errors.height && (
                                    <p id={`${baseId}-height-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                        {errors.height}
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {isRoll && (
                    <p id={`${baseId}-roll-help`} className="-mt-3 text-xs text-gray-500 dark:text-gray-400">
                        Enter Width × Height to deduct area (sq ft). Leave dimensions blank to deduct Quantity directly.
                    </p>
                )}

                {selectedMaterial && previewDeduction > 0 && (
                    <div
                        className={`rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                            exceedsStock
                                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200'
                                : 'border-indigo-200 bg-indigo-50/70 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200'
                        }`}
                    >
                        <div>
                            <span className="font-bold">
                                Will deduct {previewDeduction.toFixed(2)} {selectedMaterial.form || 'units'} from stock
                            </span>
                            {exceedsStock && (
                                <span className="block text-[11px] font-medium mt-0.5">
                                    Warning: Deduction exceeds current stock ({currentStock}); stock will go negative.
                                </span>
                            )}
                        </div>
                        {showCosts && (
                            <span className="font-bold px-2.5 py-1 rounded-md bg-white/80 dark:bg-gray-900/60 border border-current/20">
                                Est. Waste Cost: ₱{previewCost.toFixed(2)}
                            </span>
                        )}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label
                            htmlFor={`${baseId}-reason`}
                            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            Reason <span aria-hidden="true" className="text-rose-600">*</span>
                        </label>
                        <select
                            ref={reasonRef}
                            id={`${baseId}-reason`}
                            name="reason"
                            required
                            value={data.reason}
                            onChange={(e) => {
                                clearErrors('reason');
                                setData('reason', e.target.value);
                            }}
                            aria-invalid={errors.reason ? 'true' : 'false'}
                            aria-describedby={errors.reason ? `${baseId}-reason-error` : undefined}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            {reasonEntries.map(([key, label]) => (
                                <option key={key} value={key}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        {errors.reason && (
                            <p id={`${baseId}-reason-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                {errors.reason}
                            </p>
                        )}
                    </div>

                    <div>
                        <label
                            htmlFor={`${baseId}-employee`}
                            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            Operator / Employee
                        </label>
                        <select
                            ref={employeeRef}
                            id={`${baseId}-employee`}
                            name="employee_id"
                            value={data.employee_id}
                            onChange={(e) => {
                                clearErrors('employee_id');
                                setData('employee_id', e.target.value);
                            }}
                            aria-invalid={errors.employee_id ? 'true' : 'false'}
                            aria-describedby={errors.employee_id ? `${baseId}-employee-error` : undefined}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                        >
                            <option value="">-- Unassigned --</option>
                            {employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                    {emp.name}
                                </option>
                            ))}
                        </select>
                        {errors.employee_id && (
                            <p id={`${baseId}-employee-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                {errors.employee_id}
                            </p>
                        )}
                    </div>

                    <div>
                        <label
                            htmlFor={`${baseId}-waste-date`}
                            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                        >
                            Waste Date
                        </label>
                        <input
                            ref={wasteDateRef}
                            id={`${baseId}-waste-date`}
                            name="waste_date"
                            type="date"
                            value={data.waste_date}
                            onChange={(e) => {
                                clearErrors('waste_date');
                                setData('waste_date', e.target.value);
                            }}
                            aria-invalid={errors.waste_date ? 'true' : 'false'}
                            aria-describedby={errors.waste_date ? `${baseId}-waste-date-error` : undefined}
                            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                        />
                        {errors.waste_date && (
                            <p id={`${baseId}-waste-date-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                {errors.waste_date}
                            </p>
                        )}
                    </div>
                </div>

                <div>
                    <label
                        htmlFor={`${baseId}-notes`}
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                        Notes (Optional)
                    </label>
                    <textarea
                        ref={notesRef}
                        id={`${baseId}-notes`}
                        name="notes"
                        rows="2"
                        maxLength={1000}
                        placeholder="e.g. Head strike on pass 2, nozzle clogged, needed reprint"
                        value={data.notes}
                        onChange={(e) => {
                            clearErrors('notes');
                            setData('notes', e.target.value);
                        }}
                        aria-invalid={errors.notes ? 'true' : 'false'}
                        aria-describedby={errors.notes ? `${baseId}-notes-error` : undefined}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm text-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-200 focus:border-indigo-500 focus:ring-indigo-500"
                    />
                    {errors.notes && (
                        <p id={`${baseId}-notes-error`} role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                            {errors.notes}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onClose}
                        className="px-4 py-2.5 min-h-[44px] rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={processing}
                        className="px-5 py-2.5 min-h-[44px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    >
                        {processing ? 'Logging...' : 'Log Material Waste'}
                    </button>
                </div>
            </form>
        </NativeDialog>
    );
}
