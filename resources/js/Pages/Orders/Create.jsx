import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import SearchableSelect from '@/Components/SearchableSelect';
import { calculateItemPricing, calculateOrderPricing } from '@/utils/orderPricing';
import {
    estimateMaterialDeduction,
    findBestFitMaterial,
    formatSelectableMaterialOption,
    getSelectableMaterials,
} from '@/utils/rollSelection';
import { scrollIntoViewAsync } from '@/utils/scrollIntoViewAsync';

const PRESET_SIZES = [
    { name: 'Custom', w: '', h: '' },
    { name: 'A4', w: 8.27, h: 11.69 },
    { name: 'A3', w: 11.69, h: 16.54 },
    { name: 'Letter', w: 8.5, h: 11 },
    { name: 'Legal', w: 8.5, h: 14 },
    { name: '4x6 in', w: 4, h: 6 },
    { name: '5x7 in', w: 5, h: 7 },
    { name: '8x10 in', w: 8, h: 10 },
];

export default function Create({ auth, customers, employees, services, payment_modes }) {
    const [deletingKeys, setDeletingKeys] = useState([]);
    const stickyActionBarRef = useRef(null);
    const [actionBarHeight, setActionBarHeight] = useState(61);
    const nextItemKeyRef = useRef(1);
    const pendingFocusKeyRef = useRef(null);
    const scrollRequestIdRef = useRef(0);
    const itemCardRefs = useRef(new Map());
    const itemServiceInputRefs = useRef(new Map());
    const [itemAnnouncement, setItemAnnouncement] = useState('');
    const { data, setData, post, processing, errors } = useForm({
        customer_id: '',
        assigned_to: '',
        order_date: new Date().toISOString().split('T')[0],
        status: 'pending',
        order_total: 0,
        discount_type: 'fixed',
        discount_value: '',
        payment_status: 'unpaid',
        payments: [],
        order_notes: '',
        items: [{ _key: 'init-0', service_id: '', selected_inventory_item_id: '', _rollManuallySelected: false, description: '', quantity: 1, unit_price: 0, discount_type: 'fixed', discount_value: '', width: '', height: '' }]
    });

    useEffect(() => {
        const el = stickyActionBarRef.current;
        if (!el) return;

        const updateHeight = () => {
            const measured = Math.floor(el.getBoundingClientRect().height);
            if (measured > 0) {
                setActionBarHeight(measured);
            }
        };

        updateHeight();

        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', updateHeight);
            return () => window.removeEventListener('resize', updateHeight);
        }

        const observer = new ResizeObserver(updateHeight);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const [showQuickCustomer, setShowQuickCustomer] = useState(false);
    const [quickCust, setQuickCust] = useState({ name: '', phone: '' });
    const [quickErrors, setQuickErrors] = useState({});
    const [savingCust, setSavingCust] = useState(false);

    const handleQuickCustomer = async (e) => {
        e.preventDefault();
        setSavingCust(true);
        setQuickErrors({});
        try {
            const response = await axios.post(route('customers.store'), quickCust);
            const newCust = response.data;

            // After successful creation, we need to refresh the customers list.
            router.reload({ 
                only: ['customers'],
                onSuccess: () => {
                    setData('customer_id', newCust.id);
                    setSavingCust(false);
                    setShowQuickCustomer(false);
                    setQuickCust({ name: '', phone: '' });
                }
            });
        } catch (err) {
            setSavingCust(false);
            if (err.response?.data?.errors) {
                setQuickErrors(err.response.data.errors);
            }
        }
    };

    const syncPaidPayment = (payments, paymentStatus, newTotal) => {
        if (paymentStatus === 'paid' && payments.length === 1) {
            return [{ ...payments[0], amount: newTotal }];
        }
        return payments;
    };

    const addItem = () => {
        const newKey = `new-${Date.now()}-${nextItemKeyRef.current++}`;
        pendingFocusKeyRef.current = newKey;
        setData(d => ({
            ...d,
            items: [
                ...d.items,
                {
                    _key: newKey,
                    service_id: '',
                    selected_inventory_item_id: '',
                    _rollManuallySelected: false,
                    description: '',
                    quantity: 1,
                    unit_price: 0,
                    discount_type: 'fixed',
                    discount_value: '',
                    width: '',
                    height: '',
                },
            ],
        }));
    };

    useEffect(() => {
        const targetKey = pendingFocusKeyRef.current;
        if (!targetKey) return;

        const targetIndex = data.items.findIndex(item => item._key === targetKey);
        if (targetIndex === -1) return;

        const cardEl = itemCardRefs.current.get(targetKey);
        if (!cardEl) return;

        pendingFocusKeyRef.current = null;
        setItemAnnouncement(`Line item #${targetIndex + 1} added.`);

        const requestId = ++scrollRequestIdRef.current;
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        let cancelled = false;

        (async () => {
            await scrollIntoViewAsync(cardEl, {
                behavior: prefersReducedMotion ? 'auto' : 'smooth',
                block: 'start',
            });

            if (cancelled || requestId !== scrollRequestIdRef.current) return;

            const serviceInput = itemServiceInputRefs.current.get(targetKey);
            serviceInput?.focus({ preventScroll: true });
        })();

        return () => {
            cancelled = true;
        };
    }, [data.items]);

    const removeItem = (index) => {
        const itemKey = data.items[index]._key;
        if (deletingKeys.includes(itemKey)) return;

        setDeletingKeys(prev => [...prev, itemKey]);

        setTimeout(() => {
            setData(d => {
                const actualIndex = d.items.findIndex(item => item._key === itemKey);
                if (actualIndex === -1) return d;

                const newItems = d.items.filter((_, idx) => idx !== actualIndex);
                const nextPricing = calculateOrderPricing(newItems, d.discount_type, d.discount_value);
                const newTotal = nextPricing.orderTotal.toFixed(2);

                return {
                    ...d,
                    items: newItems,
                    order_total: newTotal,
                    payments: syncPaidPayment(d.payments, d.payment_status, newTotal),
                };
            });
            setDeletingKeys(prev => prev.filter(k => k !== itemKey));
        }, 500);
    };

    const updateItem = (index, field, value) => {
        setData(d => {
            const newItems = d.items.map((item, idx) => {
                if (idx !== index) return item;
                const updated = { ...item, [field]: value };

                // Auto-fill price and description when service is chosen
                if (field === 'service_id') {
                    updated.selected_inventory_item_id = '';
                    updated._rollManuallySelected = false;

                    if (value) {
                        const service = services.find(s => s.id == value);
                        if (service) {
                            updated.unit_price = service.price;
                            updated.description = updated.description || service.name;
                            const selectable = getSelectableMaterials(service);
                            if (selectable.length > 0) {
                                const fit = findBestFitMaterial(selectable, updated.width, updated.height, updated.quantity);
                                if (fit.bestFit) {
                                    updated.selected_inventory_item_id = fit.bestFit.id;
                                }
                            }
                        }
                    }
                } else if (field === 'selected_inventory_item_id') {
                    updated.selected_inventory_item_id = value || '';
                    updated._rollManuallySelected = Boolean(value);
                } else if ((field === 'width' || field === 'height' || field === 'quantity') && !updated._rollManuallySelected) {
                    const service = services.find(s => s.id == updated.service_id);
                    const selectable = getSelectableMaterials(service);
                    if (selectable.length > 0) {
                        const fit = findBestFitMaterial(selectable, updated.width, updated.height, updated.quantity);
                        if (fit.bestFit) {
                            updated.selected_inventory_item_id = fit.bestFit.id;
                        } else if (fit.reason === 'exceeds_all') {
                            updated.selected_inventory_item_id = '';
                        }
                    }
                }

                return updated;
            });

            const nextPricing = calculateOrderPricing(newItems, d.discount_type, d.discount_value);
            const newTotal = nextPricing.orderTotal.toFixed(2);

            return {
                ...d,
                items: newItems,
                order_total: newTotal,
                payments: syncPaidPayment(d.payments, d.payment_status, newTotal),
            };
        });
    };

    const updateOrderDiscount = (field, value) => {
        setData(d => {
            const nextType = field === 'discount_type' ? value : d.discount_type;
            const nextValue = field === 'discount_value' ? value : d.discount_value;
            const nextPricing = calculateOrderPricing(d.items, nextType, nextValue);
            const newTotal = nextPricing.orderTotal.toFixed(2);

            return {
                ...d,
                [field]: value,
                order_total: newTotal,
                payments: syncPaidPayment(d.payments, d.payment_status, newTotal),
            };
        });
    };

    const orderPricing = calculateOrderPricing(data.items, data.discount_type, data.discount_value);
    const orderDiscountError = errors.discount_value || errors.discount_type || (
        orderPricing.isOrderDiscountExceeded
            ? (orderPricing.orderDiscountType === 'percent'
                ? 'Percentage discount cannot exceed 100%.'
                : `Order discount exceeds items subtotal (₱${orderPricing.itemsSubtotal.toFixed(2)}); capped at ₱${orderPricing.orderDiscountAmount.toFixed(2)}.`)
            : ''
    );

    const submit = (e) => {
        e.preventDefault();
        if (data.status === 'completed' && data.payment_status !== 'paid') {
            return;
        }
        post(route('orders.store'));
    };

    return (
        <AuthenticatedLayout user={auth.user} header={<h2 className="font-semibold text-xl text-gray-800 dark:text-gray-200 leading-tight">Create Order</h2>}>
            <Head title="Create Order" />
            <form onSubmit={submit}>
                {/* Sticky Action Bar */}
                <div ref={stickyActionBarRef} className="sticky top-14 z-[25] bg-white/95 dark:bg-gray-800/95 backdrop-blur shadow-sm border-b border-gray-200 dark:border-gray-700 py-3 mb-4 transition-all">
                    <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 px-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3 flex-wrap">
                            <span className="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold">Grand Total:</span>
                            <span className="text-2xl font-black text-gray-900 dark:text-white">
                                ₱{parseFloat(data.order_total || 0).toFixed(2)}
                            </span>
                            {orderPricing.totalDiscountAmount > 0 && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                    Disc: -₱{orderPricing.totalDiscountAmount.toFixed(2)}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-3 flex-wrap">
                            <Link
                                href={route('orders.index')}
                                className="inline-flex items-center gap-1.5 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition text-sm font-medium"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                                </svg>
                                <span>Cancel</span>
                            </Link>
                            <button
                                type="submit"
                                disabled={processing}
                                className="px-5 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition font-medium text-sm shadow disabled:opacity-50 inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-800"
                            >
                                {processing ? 'Creating...' : 'Create Order'}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="pb-12">
                    <div className="max-w-7xl mx-auto sm:px-6 lg:px-8 space-y-6">
                        
                        {/* Master Order Info */}
                        <div className="bg-white dark:bg-gray-800 overflow-visible shadow-sm flex flex-col sm:rounded-lg p-6 border border-gray-100 dark:border-gray-700">
                            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4 border-b pb-2 dark:border-gray-700">Order Details</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div>
                                    <div className="flex justify-between items-center">
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Customer *</label>
                                        <button type="button" onClick={() => setShowQuickCustomer(true)} className="text-xs text-blue-600 hover:text-blue-800 dark:text-blue-400 font-medium">+ Quick Add</button>
                                    </div>
                                    <SearchableSelect 
                                        options={customers.map(c => ({ 
                                            id: c.id, 
                                            name: `${c.name} ${c.company_name ? `(${c.company_name})` : ''}` 
                                        }))}
                                        value={data.customer_id}
                                        onChange={(val) => setData('customer_id', val)}
                                        placeholder="-- Search Customer --"
                                        className="mt-1"
                                    />
                                    {errors.customer_id && <div className="text-red-500 mt-1 text-sm">{errors.customer_id}</div>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Assigned To (Employee)</label>
                                    <select value={data.assigned_to} onChange={e => setData('assigned_to', e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300">
                                        <option value="">-- Unassigned --</option>
                                        {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                                    </select>
                                    {errors.assigned_to && <div className="text-red-500 mt-1 text-sm">{errors.assigned_to}</div>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Order Date</label>
                                    <input type="date" value={data.order_date} onChange={e => setData('order_date', e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300" />
                                    {errors.order_date && <div className="text-red-500 mt-1 text-sm">{errors.order_date}</div>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Order Status *</label>
                                    <select value={data.status} onChange={e => setData('status', e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300" required>
                                        <option value="quote">Quote / Estimate</option>
                                        <option value="pending">Pending Approval</option>
                                        <option value="in_progress">In Progress (Production)</option>
                                        <option value="ready">Ready for Pickup/Delivery</option>
                                        <option value="completed" disabled={data.payment_status !== 'paid'}>Completed {data.payment_status !== 'paid' ? '(Requires Fully Paid)' : ''}</option>
                                        <option value="cancelled">Cancelled</option>
                                    </select>
                                    {data.payment_status !== 'paid' && (
                                        <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">Status cannot be "COMPLETED" unless payment status is "Fully Paid".</p>
                                    )}
                                    {errors.status && <div className="text-red-500 mt-1 text-sm">{errors.status}</div>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Payment Status *</label>
                                    <select value={data.payment_status} onChange={e => {
                                        const status = e.target.value;
                                        setData(d => {
                                            let newPayments = [...d.payments];
                                            let newStatus = d.status;
                                            if (status !== 'paid' && newStatus === 'completed') {
                                                newStatus = 'ready';
                                            }
                                            if (status === 'paid') {
                                                if (newPayments.length === 0) {
                                                    newPayments = [{ _key: Date.now(), payment_mode: payment_modes[0] || 'Cash', amount: d.order_total, reference_number: '', payment_date: new Date().toISOString().split('T')[0] }];
                                                } else if (newPayments.length === 1) {
                                                    newPayments[0] = { ...newPayments[0], amount: d.order_total };
                                                } else {
                                                    const alreadyPaid = newPayments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
                                                    const diff = Math.max(0, parseFloat(d.order_total) - alreadyPaid);
                                                    if (diff > 0) {
                                                        newPayments.push({ _key: Date.now(), payment_mode: payment_modes[0] || 'Cash', amount: diff.toFixed(2), reference_number: 'Balance Payment', payment_date: new Date().toISOString().split('T')[0] });
                                                    }
                                                }
                                            } else if (status === 'partial' && newPayments.length === 0) {
                                                newPayments = [{ _key: Date.now(), payment_mode: payment_modes[0] || 'Cash', amount: '', reference_number: '', payment_date: new Date().toISOString().split('T')[0] }];
                                            }
                                            return { ...d, status: newStatus, payment_status: status, payments: newPayments };
                                        });
                                    }} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300" required>
                                        <option value="unpaid">Unpaid</option>
                                        <option value="partial">Partial / Deposit Paid</option>
                                        <option value="paid">Fully Paid</option>
                                    </select>
                                    {errors.payment_status && <div className="text-red-500 mt-1 text-sm">{errors.payment_status}</div>}
                                </div>
                                {data.payment_status !== 'unpaid' && (
                                    <div className="md:col-span-3 border-t pt-4 mt-2 dark:border-gray-700">
                                        <div className="flex justify-between items-center mb-2">
                                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Payments</label>
                                            <button type="button" onClick={() => {
                                                setData('payments', [...data.payments, { _key: Date.now(), payment_mode: payment_modes[0] || 'Cash', amount: '', reference_number: '', payment_date: new Date().toISOString().split('T')[0] }]);
                                            }} className="text-xs text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 font-medium">+ Add Payment Mode</button>
                                        </div>
                                        {data.payments.length === 0 && (
                                            <p className="text-sm text-red-500 mb-2">Please add at least one payment mode.</p>
                                        )}
                                        <div className="space-y-3">
                                            {data.payments.map((p, idx) => (
                                                <div key={p._key || idx} className="flex flex-wrap md:flex-nowrap items-end gap-3 bg-gray-50 dark:bg-gray-900 p-3 rounded-md border border-gray-200 dark:border-gray-700">
                                                    <div className="w-full md:w-1/4">
                                                        <label className="block text-xs text-gray-500 mb-1">Mode *</label>
                                                        <select value={p.payment_mode} onChange={e => {
                                                            const newP = [...data.payments]; newP[idx].payment_mode = e.target.value; setData('payments', newP);
                                                        }} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm" required>
                                                            {payment_modes.map(m => <option key={m} value={m}>{m}</option>)}
                                                        </select>
                                                    </div>
                                                    <div className="w-full md:w-1/4">
                                                        <label className="block text-xs text-gray-500 mb-1">Amount *</label>
                                                        <input type="number" step="0.01" min="0" value={p.amount} onChange={e => {
                                                            const newP = [...data.payments]; newP[idx].amount = e.target.value; setData('payments', newP);
                                                        }} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm" required />
                                                    </div>
                                                    <div className="w-full md:w-1/4">
                                                        <label className="block text-xs text-gray-500 mb-1">Ref No. (Optional)</label>
                                                        <input type="text" value={p.reference_number || ''} onChange={e => {
                                                            const newP = [...data.payments]; newP[idx].reference_number = e.target.value; setData('payments', newP);
                                                        }} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm" />
                                                    </div>
                                                    <div className="w-full md:w-1/4">
                                                        <label className="block text-xs text-gray-500 mb-1">Date *</label>
                                                        <input type="date" value={p.payment_date || ''} onChange={e => {
                                                            const newP = [...data.payments]; newP[idx].payment_date = e.target.value; setData('payments', newP);
                                                        }} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm" required />
                                                    </div>
                                                    <div>
                                                        <button type="button" onClick={() => {
                                                            setData('payments', data.payments.filter((_, i) => i !== idx));
                                                        }} className="text-red-500 hover:text-red-700 p-2">
                                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            {errors.payments && <div className="text-red-500 text-sm mt-1">{errors.payments}</div>}
                                        </div>
                                    </div>
                                )}
                                <div className="md:col-span-3 border-t pt-4 mt-2 dark:border-gray-700 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                                    {/* Order-Level Discount */}
                                    <div className="bg-gray-50/80 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <label htmlFor="order-discount-value" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Order-Level Discount
                                            </label>
                                            {orderPricing.orderDiscountAmount > 0 && (
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                                    -₱{orderPricing.orderDiscountAmount.toFixed(2)}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                                            <fieldset className="inline-flex rounded-md shadow-xs border border-gray-300 dark:border-gray-600 overflow-hidden shrink-0">
                                                <legend className="sr-only">Order discount type</legend>
                                                <label
                                                    className={`cursor-pointer px-3 py-2 text-xs font-semibold transition focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-inset ${
                                                        data.discount_type === 'fixed'
                                                            ? 'bg-indigo-600 text-white'
                                                            : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                    }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="order_discount_type"
                                                        value="fixed"
                                                        checked={data.discount_type === 'fixed'}
                                                        onChange={e => updateOrderDiscount('discount_type', e.target.value)}
                                                        className="sr-only"
                                                    />
                                                    ₱ Fixed
                                                </label>
                                                <label
                                                    className={`cursor-pointer px-3 py-2 text-xs font-semibold border-l border-gray-300 dark:border-gray-600 transition focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-inset ${
                                                        data.discount_type === 'percent'
                                                            ? 'bg-indigo-600 text-white'
                                                            : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                    }`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="order_discount_type"
                                                        value="percent"
                                                        checked={data.discount_type === 'percent'}
                                                        onChange={e => updateOrderDiscount('discount_type', e.target.value)}
                                                        className="sr-only"
                                                    />
                                                    % Percent
                                                </label>
                                            </fieldset>
                                            <input
                                                id="order-discount-value"
                                                type="number"
                                                inputMode="decimal"
                                                step="0.01"
                                                min="0"
                                                max={data.discount_type === 'percent' ? '100' : undefined}
                                                value={data.discount_value}
                                                onChange={e => updateOrderDiscount('discount_value', e.target.value)}
                                                placeholder={data.discount_type === 'percent' ? '0%' : '0.00'}
                                                aria-invalid={orderDiscountError ? 'true' : 'false'}
                                                aria-describedby={orderDiscountError ? 'order-discount-error' : undefined}
                                                className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-200 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                            />
                                        </div>
                                        {orderDiscountError && (
                                            <p id="order-discount-error" className="text-red-600 dark:text-red-400 text-xs font-medium">
                                                {orderDiscountError}
                                            </p>
                                        )}
                                    </div>

                                    {/* Pricing Summary */}
                                    <div className="bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-2">
                                        {orderPricing.itemDiscountsTotal > 0 && (
                                            <>
                                                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                                                    <span>Items Gross:</span>
                                                    <span>₱{orderPricing.grossSubtotal.toFixed(2)}</span>
                                                </div>
                                                <div className="flex justify-between text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                                                    <span>Line Item Discounts:</span>
                                                    <span>-₱{orderPricing.itemDiscountsTotal.toFixed(2)}</span>
                                                </div>
                                            </>
                                        )}
                                        <div className="flex justify-between text-sm text-gray-600 dark:text-gray-300">
                                            <span>Subtotal:</span>
                                            <span>₱{orderPricing.itemsSubtotal.toFixed(2)}</span>
                                        </div>
                                        {orderPricing.orderDiscountAmount > 0 && (
                                            <div className="flex justify-between text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                                                <span>
                                                    Order Discount
                                                    {orderPricing.orderDiscountType === 'percent' && orderPricing.orderDiscountValue > 0
                                                        ? ` (${orderPricing.orderDiscountValue}%)`
                                                        : ''}
                                                    :
                                                </span>
                                                <span>-₱{orderPricing.orderDiscountAmount.toFixed(2)}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between items-center pt-2 border-t border-gray-200 dark:border-gray-700">
                                            <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Grand Total</span>
                                            <span className="text-lg font-bold text-gray-900 dark:text-white">₱{parseFloat(data.order_total || 0).toFixed(2)}</span>
                                        </div>
                                        {data.payment_status === 'partial' && (
                                            <div className="flex justify-between text-sm pt-1">
                                                <span className="text-gray-500 dark:text-gray-400">Balance Due:</span>
                                                <span className="font-bold text-red-600 dark:text-red-400">₱{(parseFloat(data.order_total || 0) - data.payments.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0)).toFixed(2)}</span>
                                            </div>
                                        )}
                                        <input type="hidden" value={data.order_total} />
                                    </div>
                                </div>
                                <div className="md:col-span-3">
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Order Notes (Internal)</label>
                                    <textarea value={data.order_notes} onChange={e => setData('order_notes', e.target.value)} rows="3" className="mt-1 block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300"></textarea>
                                </div>
                            </div>
                        </div>

                        {/* Order Items */}
                        <div
                            className="line-items-section bg-white dark:bg-gray-800 overflow-visible shadow-sm sm:rounded-lg px-6 pb-6 pt-0 border border-gray-100 dark:border-gray-700"
                            style={{
                                '--line-items-sticky-top': `calc(3.5rem + ${actionBarHeight}px)`,
                                '--line-items-scroll-margin-top': `calc(3.5rem + ${actionBarHeight}px + 5rem)`,
                            }}
                        >
                            <div className="line-items-sticky-container sticky z-20 -mx-6 mb-5">
                                <div className="line-items-sticky-bar flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-white/95 dark:bg-gray-800/95 backdrop-blur-sm border-b border-gray-200 dark:border-gray-700 sm:rounded-t-lg transition-shadow duration-200">
                                    <div className="flex items-center gap-2.5">
                                        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">Line Items</h3>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
                                            {data.items.length} {data.items.length === 1 ? 'item' : 'items'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="hidden sm:inline text-xs font-medium text-gray-500 dark:text-gray-400">
                                            Subtotal:{' '}
                                            <span className="font-semibold text-gray-900 dark:text-gray-100">
                                                ₱{orderPricing.itemsSubtotal.toFixed(2)}
                                            </span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={addItem}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-md shadow-xs hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-800 transition"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.5v15m7.5-7.5h-15" />
                                            </svg>
                                            <span>Add Item</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                                {itemAnnouncement}
                            </div>

                            {errors.items && <div className="text-red-500 mb-4">{errors.items}</div>}

                                    <div className="relative z-0 space-y-6">
                                        {data.items.map((item, index) => {
                                            const isDeleting = deletingKeys.includes(item._key);
                                            const isEven = index % 2 === 0;
                                            const selectedService = services.find(s => s.id == item.service_id);
                                            const serviceName = selectedService?.name;
                                            const selectableMaterials = getSelectableMaterials(selectedService);
                                            const fitResult = findBestFitMaterial(selectableMaterials, item.width, item.height, item.quantity);
                                            const bestFitId = fitResult.bestFit?.id ?? null;
                                            const showMaterialSelector = selectableMaterials.length > 0;
                                            const isRollRequired = ['in_progress', 'ready', 'completed'].includes(data.status) && selectableMaterials.length > 0;
                                            const activeSelectedMaterial = selectableMaterials.find(m => String(m.id) === String(item.selected_inventory_item_id)) || null;
                                            const estimatedDeduction = activeSelectedMaterial
                                                ? estimateMaterialDeduction(activeSelectedMaterial, item.width, item.height, item.quantity)
                                                : 0;
                                            const availableStock = activeSelectedMaterial ? parseFloat(activeSelectedMaterial.stock || 0) : null;
                                            const exceedsStock = activeSelectedMaterial && availableStock !== null && estimatedDeduction > availableStock;
                                            const rollError = errors[`items.${index}.selected_inventory_item_id`];
                                            const rollSelectId = `item-roll-${item._key}`;
                                            const rollErrorId = `item-roll-error-${item._key}`;
                                            const rollHelpId = `item-roll-help-${item._key}`;
                                            const selectedRollWidth = activeSelectedMaterial && parseFloat(activeSelectedMaterial.roll_width) > 0
                                                ? ` ${parseFloat(activeSelectedMaterial.roll_width)}${activeSelectedMaterial.roll_width_unit || 'ft'}`
                                                : '';
                                            const hasDims = item.width && item.height;
                                            const itemPricing = orderPricing.items[index] || calculateItemPricing(item);
                                            const itemTotal = itemPricing.netTotal.toFixed(2);
                                            const itemDiscountError = errors[`items.${index}.discount_value`] || errors[`items.${index}.discount_type`] || (
                                                itemPricing.isDiscountExceeded
                                                    ? (itemPricing.discountType === 'percent'
                                                        ? 'Percentage discount cannot exceed 100%.'
                                                        : `Discount exceeds item subtotal (₱${itemPricing.grossTotal.toFixed(2)}); capped at ₱${itemPricing.discountAmount.toFixed(2)}.`)
                                                    : ''
                                            );
                                            const itemDiscountInputId = `item-discount-${item._key}`;
                                            const itemDiscountErrorId = `item-discount-error-${item._key}`;

                                            return (
                                                <div 
                                                    key={item._key}
                                                    data-line-item-card=""
                                                    ref={(el) => {
                                                        if (el) {
                                                            itemCardRefs.current.set(item._key, el);
                                                        } else {
                                                            itemCardRefs.current.delete(item._key);
                                                        }
                                                    }}
                                                    className={`relative rounded-xl border-2 transition-all duration-300 shadow-sm hover:shadow-md ${
                                                        isEven 
                                                            ? 'bg-white dark:bg-gray-800 border-indigo-200 dark:border-indigo-900/60 border-l-8 border-l-indigo-600 dark:border-l-indigo-500' 
                                                            : 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60 border-l-8 border-l-amber-500 dark:border-l-amber-500'
                                                    } ${isDeleting ? 'opacity-0 -translate-x-8 scale-95 pointer-events-none' : 'opacity-100'}`}
                                                    style={{ zIndex: data.items.length - index }}
                                                >
                                                    {isDeleting && (
                                                        <div className="absolute inset-0 bg-red-50/50 dark:bg-red-900/10 flex items-center justify-center backdrop-blur-[1px] z-10 rounded-lg">
                                                            <span className="bg-red-600 text-white px-3 py-1 rounded-full text-xs font-bold animate-pulse shadow-lg flex items-center gap-2">
                                                                <svg className="animate-spin h-3 w-3 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                                </svg>
                                                                Removing...
                                                            </span>
                                                        </div>
                                                    )}

                                                    {/* Full-Width Header Strip */}
                                                    <div className={`px-4 py-2.5 rounded-t-[10px] border-b flex flex-wrap items-center justify-between gap-2 ${
                                                        isEven
                                                            ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-100 dark:border-indigo-900/50 text-indigo-950 dark:text-indigo-200'
                                                            : 'bg-amber-100/60 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-900/50 text-amber-950 dark:text-amber-200'
                                                    }`}>
                                                        <div className="flex items-center gap-2.5">
                                                            <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shadow-xs ${
                                                                isEven
                                                                    ? 'bg-indigo-600 text-white'
                                                                    : 'bg-amber-500 text-white'
                                                            }`}>
                                                                {index + 1}
                                                            </span>
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="font-bold text-sm tracking-tight">
                                                                    Line Item #{index + 1}
                                                                </span>
                                                                {(serviceName || item.description) && (
                                                                    <span className="text-xs opacity-75 font-medium truncate max-w-xs md:max-w-md">
                                                                        • {serviceName || item.description} {hasDims ? `(${item.width} × ${item.height} ft)` : ''}
                                                                    </span>
                                                                )}
                                                                {activeSelectedMaterial && (
                                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                                                                        Roll: {activeSelectedMaterial.name}{selectedRollWidth}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2.5">
                                                            {itemPricing.discountAmount > 0 && (
                                                                <span className="text-xs font-semibold px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                                                    -₱{itemPricing.discountAmount.toFixed(2)}
                                                                </span>
                                                            )}
                                                            <span className={`text-xs font-bold px-2.5 py-1 rounded-md shadow-xs ${
                                                                isEven
                                                                    ? 'bg-white dark:bg-gray-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                                                                    : 'bg-white dark:bg-gray-800 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                                            }`}>
                                                                Total: ₱{itemTotal}
                                                            </span>
                                                            {data.items.length > 1 && (
                                                                <button 
                                                                    type="button" 
                                                                    onClick={() => removeItem(index)} 
                                                                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 dark:text-red-400 font-semibold px-2.5 py-1 rounded-md bg-white hover:bg-red-50 dark:bg-gray-800 dark:hover:bg-red-900/30 border border-gray-200 dark:border-gray-700 transition shadow-xs"
                                                                    title="Remove Item"
                                                                >
                                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                                    <span>Remove</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Card Content Body */}
                                                    <div className="p-4 sm:p-5 space-y-4">
                                                        <div className="grid grid-cols-12 gap-4 items-end">
                                                            <div className="col-span-12 md:col-span-5">
                                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Service</label>
                                                                <SearchableSelect 
                                                                    options={[
                                                                        { id: '', name: '-- Custom Item --' },
                                                                        ...services.map(s => ({ 
                                                                            id: s.id, 
                                                                            name: `${s.name} (₱${parseFloat(s.price || 0).toFixed(2)})` 
                                                                        }))
                                                                    ]}
                                                                    value={item.service_id || ''}
                                                                    onChange={(val) => updateItem(index, 'service_id', val)}
                                                                    placeholder="-- Search Service --"
                                                                    className="mt-1"
                                                                    inputRef={(el) => {
                                                                        if (el) {
                                                                            itemServiceInputRefs.current.set(item._key, el);
                                                                        } else {
                                                                            itemServiceInputRefs.current.delete(item._key);
                                                                        }
                                                                    }}
                                                                />
                                                            </div>
                                                            <div className="col-span-4 md:col-span-2">
                                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Qty *</label>
                                                                <input type="number" step="0.1" min="0.1" value={item.quantity} onChange={e => updateItem(index, 'quantity', e.target.value)} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm focus:ring-indigo-500 focus:border-indigo-500" required />
                                                            </div>
                                                            <div className="col-span-4 md:col-span-2">
                                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Price *</label>
                                                                <input type="number" step="0.01" min="0" value={item.unit_price} onChange={e => updateItem(index, 'unit_price', e.target.value)} className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-sm focus:ring-indigo-500 focus:border-indigo-500" required />
                                                            </div>
                                                            <div className="col-span-4 md:col-span-3">
                                                                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Service Total</label>
                                                                <div className="block w-full py-2 px-3 bg-white dark:bg-gray-900 rounded-md border border-gray-300 dark:border-gray-600 dark:text-gray-300 text-sm font-bold text-gray-900 dark:text-white shadow-xs">
                                                                    <span>₱{itemTotal}</span>
                                                                    {itemPricing.discountAmount > 0 && (
                                                                        <span className="ml-2 text-xs font-normal text-gray-400 line-through">
                                                                            ₱{itemPricing.grossTotal.toFixed(2)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Line Item Discount */}
                                                        <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-lg border border-emerald-200/70 dark:border-emerald-900/50">
                                                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                                                <div className="flex items-center justify-between sm:justify-start gap-2 sm:min-w-[140px]">
                                                                    <label htmlFor={itemDiscountInputId} className="block text-[11px] font-semibold text-gray-600 dark:text-gray-300 uppercase">
                                                                        Item Discount
                                                                    </label>
                                                                    {itemPricing.discountAmount > 0 && (
                                                                        <span className="sm:hidden text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                                                            -₱{itemPricing.discountAmount.toFixed(2)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="flex flex-1 flex-col sm:flex-row gap-2 sm:items-center">
                                                                    <fieldset className="inline-flex rounded-md shadow-xs border border-gray-300 dark:border-gray-600 overflow-hidden shrink-0">
                                                                        <legend className="sr-only">Line item #{index + 1} discount type</legend>
                                                                        <label
                                                                            className={`cursor-pointer px-2.5 py-1.5 text-xs font-semibold transition focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-inset ${
                                                                                (item.discount_type || 'fixed') === 'fixed'
                                                                                    ? 'bg-indigo-600 text-white'
                                                                                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                                            }`}
                                                                        >
                                                                            <input
                                                                                type="radio"
                                                                                name={`item_discount_type_${item._key}`}
                                                                                value="fixed"
                                                                                checked={(item.discount_type || 'fixed') === 'fixed'}
                                                                                onChange={e => updateItem(index, 'discount_type', e.target.value)}
                                                                                className="sr-only"
                                                                            />
                                                                            ₱
                                                                        </label>
                                                                        <label
                                                                            className={`cursor-pointer px-2.5 py-1.5 text-xs font-semibold border-l border-gray-300 dark:border-gray-600 transition focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-inset ${
                                                                                item.discount_type === 'percent'
                                                                                    ? 'bg-indigo-600 text-white'
                                                                                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                                                                            }`}
                                                                        >
                                                                            <input
                                                                                type="radio"
                                                                                name={`item_discount_type_${item._key}`}
                                                                                value="percent"
                                                                                checked={item.discount_type === 'percent'}
                                                                                onChange={e => updateItem(index, 'discount_type', e.target.value)}
                                                                                className="sr-only"
                                                                            />
                                                                            %
                                                                        </label>
                                                                    </fieldset>
                                                                    <input
                                                                        id={itemDiscountInputId}
                                                                        type="number"
                                                                        inputMode="decimal"
                                                                        step="0.01"
                                                                        min="0"
                                                                        max={item.discount_type === 'percent' ? '100' : undefined}
                                                                        value={item.discount_value ?? ''}
                                                                        onChange={e => updateItem(index, 'discount_value', e.target.value)}
                                                                        placeholder={item.discount_type === 'percent' ? '0%' : '0.00'}
                                                                        aria-invalid={itemDiscountError ? 'true' : 'false'}
                                                                        aria-describedby={itemDiscountError ? itemDiscountErrorId : undefined}
                                                                        className="block w-full sm:max-w-[180px] rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-200 text-xs focus:ring-indigo-500 focus:border-indigo-500"
                                                                    />
                                                                    {itemPricing.discountAmount > 0 && (
                                                                        <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                                                            Saved ₱{itemPricing.discountAmount.toFixed(2)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            {itemDiscountError && (
                                                                <p id={itemDiscountErrorId} className="text-red-600 dark:text-red-400 text-xs font-medium mt-1.5">
                                                                    {itemDiscountError}
                                                                </p>
                                                            )}
                                                        </div>

                                                        {/* Sizing & Specifications Sub-Panel */}
                                                        <div className="bg-white/80 dark:bg-gray-900/60 p-3 rounded-lg border border-gray-200/80 dark:border-gray-700/80">
                                                            <div className="grid grid-cols-12 gap-3 items-center">
                                                                <div className="col-span-6 md:col-span-3">
                                                                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Preset Size</label>
                                                                    <select 
                                                                        onChange={(e) => {
                                                                            const preset = PRESET_SIZES.find(p => p.name === e.target.value);
                                                                            if (preset) {
                                                                                updateItem(index, 'width', preset.w);
                                                                                updateItem(index, 'height', preset.h);
                                                                            }
                                                                        }}
                                                                        className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-xs focus:ring-indigo-500 focus:border-indigo-500"
                                                                    >
                                                                        {PRESET_SIZES.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
                                                                    </select>
                                                                </div>
                                                                <div className="col-span-3 md:col-span-2">
                                                                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Width (ft)</label>
                                                                    <input type="number" step="0.01" value={item.width} onChange={e => updateItem(index, 'width', e.target.value)} placeholder="0" className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-xs focus:ring-indigo-500 focus:border-indigo-500" />
                                                                </div>
                                                                <div className="col-span-3 md:col-span-2">
                                                                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Height (ft)</label>
                                                                    <input type="number" step="0.01" value={item.height} onChange={e => updateItem(index, 'height', e.target.value)} placeholder="0" className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-xs focus:ring-indigo-500 focus:border-indigo-500" />
                                                                </div>
                                                                <div className="col-span-12 md:col-span-5">
                                                                    <label className="block text-[11px] font-semibold text-gray-500 dark:text-gray-400 uppercase mb-1">Description / Notes</label>
                                                                    <input type="text" value={item.description} onChange={e => updateItem(index, 'description', e.target.value)} placeholder="e.g. Glossy finish, eyelets every 1ft" className="block w-full rounded-md border-gray-300 shadow-sm dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 text-xs focus:ring-indigo-500 focus:border-indigo-500" />
                                                                </div>
                                                            </div>
                                                            {showMaterialSelector && (
                                                                <div className="mt-3 pt-3 border-t border-gray-200/80 dark:border-gray-700/80">
                                                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                                                        <label htmlFor={rollSelectId} className="block text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 uppercase">
                                                                            Roll / Material Size {isRollRequired ? <span className="text-red-500">*</span> : <span className="normal-case font-normal text-gray-500 dark:text-gray-400">(Optional for Quote/Pending)</span>}
                                                                        </label>
                                                                        {bestFitId !== null && String(item.selected_inventory_item_id) === String(bestFitId) && !item._rollManuallySelected && (
                                                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                                                                                Auto-fitted
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <SearchableSelect
                                                                        id={rollSelectId}
                                                                        name={`items.${index}.selected_inventory_item_id`}
                                                                        options={[
                                                                            { id: '', name: '-- Select Roll / Material Size --' },
                                                                            ...selectableMaterials.map(m => ({
                                                                                id: m.id,
                                                                                name: formatSelectableMaterialOption(m, bestFitId !== null && String(m.id) === String(bestFitId)),
                                                                            })),
                                                                        ]}
                                                                        value={item.selected_inventory_item_id || ''}
                                                                        onChange={val => updateItem(index, 'selected_inventory_item_id', val)}
                                                                        placeholder="-- Select Roll / Material Size --"
                                                                        ariaInvalid={rollError ? 'true' : 'false'}
                                                                        ariaDescribedBy={rollError ? rollErrorId : rollHelpId}
                                                                    />
                                                                    {rollError && (
                                                                        <p id={rollErrorId} role="alert" className="text-red-600 dark:text-red-400 text-xs font-medium mt-1">
                                                                            {rollError}
                                                                        </p>
                                                                    )}
                                                                    <div id={rollHelpId} className="mt-1.5 space-y-1">
                                                                        {activeSelectedMaterial && (
                                                                            <p className={`text-xs ${exceedsStock ? 'text-amber-700 dark:text-amber-300 font-medium' : 'text-gray-600 dark:text-gray-400'}`}>
                                                                                Est. deduction: <span className="font-semibold">{estimatedDeduction.toFixed(2)} {activeSelectedMaterial.form || 'units'}</span>
                                                                                {' • '}Remaining stock: <span className="font-semibold">{availableStock} {activeSelectedMaterial.form || 'units'}</span>
                                                                                {exceedsStock && ' — Warning: exceeds available stock!'}
                                                                            </p>
                                                                        )}
                                                                        {fitResult.reason === 'exceeds_all' && !item.selected_inventory_item_id && (
                                                                            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                                                                                Dimensions exceed available roll widths — pick a roll manually if tiling.
                                                                            </p>
                                                                        )}
                                                                        {!activeSelectedMaterial && fitResult.reason === 'out_of_stock' && (
                                                                            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                                                                                Fitting rolls are currently out of stock — select a roll manually to continue.
                                                                            </p>
                                                                        )}
                                                                        {!activeSelectedMaterial && fitResult.reason !== 'exceeds_all' && fitResult.reason !== 'out_of_stock' && (
                                                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                                                Enter Width &amp; Height to auto-select the narrowest in-stock roll that fits.
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                        </div>

                        {/* Submit */}
                        <div className="flex flex-wrap justify-end gap-4 mt-6 items-center">
                            <div className="flex items-center gap-3 mr-6">
                                <span className="text-xl font-bold dark:text-white">Grand Total: ₱{parseFloat(data.order_total || 0).toFixed(2)}</span>
                                {orderPricing.totalDiscountAmount > 0 && (
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                                        Total Saved: -₱{orderPricing.totalDiscountAmount.toFixed(2)}
                                    </span>
                                )}
                            </div>
                            <Link href={route('orders.index')} className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition font-medium">Cancel</Link>
                            <button type="submit" disabled={processing} className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition font-medium text-lg disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900">{processing ? 'Creating...' : 'Create Order'}</button>
                        </div>
                    </div>
                </div>
            </form>

            {/* Quick Customer Modal */}
            {showQuickCustomer && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full p-6 animate-fade-in">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Quick Add Customer</h3>
                        <form onSubmit={handleQuickCustomer} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Name *</label>
                                <input type="text" value={quickCust.name} onChange={e => setQuickCust({...quickCust, name: e.target.value})} className="mt-1 block w-full rounded-md border-gray-300 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300 shadow-sm" required autoFocus />
                                {quickErrors.name && <div className="text-red-500 text-xs mt-1">{quickErrors.name[0]}</div>}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Phone Number</label>
                                <input type="text" value={quickCust.phone} onChange={e => setQuickCust({...quickCust, phone: e.target.value})} className="mt-1 block w-full rounded-md border-gray-300 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300 shadow-sm" />
                                {quickErrors.phone && <div className="text-red-500 text-xs mt-1">{quickErrors.phone[0]}</div>}
                            </div>
                            <div className="flex justify-end gap-3 pt-4">
                                <button type="button" onClick={() => setShowQuickCustomer(false)} className="px-4 py-2 text-gray-600 dark:text-gray-400 font-medium">Cancel</button>
                                <button type="submit" disabled={savingCust} className="px-4 py-2 bg-blue-600 text-white rounded font-medium hover:bg-blue-700 transition disabled:opacity-50">
                                    {savingCust ? 'Adding...' : 'Save & Select'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
