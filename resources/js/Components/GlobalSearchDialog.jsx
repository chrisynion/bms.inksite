import { formatPesoExact } from '@/Components/Dashboard/formatters';
import { OrderStatusBadge } from '@/Components/Dashboard/statusBadges';
import {
    getAllNavItems,
    getQuickCreateActions,
} from '@/config/navigation';
import { router } from '@inertiajs/react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

export default function GlobalSearchDialog({
    open = false,
    onClose = () => {},
    isAdmin = false,
}) {
    const titleId = useId();
    const dialogRef = useRef(null);
    const panelRef = useRef(null);
    const inputRef = useRef(null);
    const itemRefs = useRef([]);

    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [remoteResults, setRemoteResults] = useState({
        orders: [],
        customers: [],
        inventory: [],
    });
    const [activeIndex, setActiveIndex] = useState(0);

    const quickActions = useMemo(
        () =>
            getQuickCreateActions().map((action) => ({
                ...action,
                url: route(action.routeName),
            })),
        [],
    );

    const navItems = useMemo(
        () =>
            getAllNavItems(isAdmin).map((item) => ({
                ...item,
                url: route(item.routeName),
            })),
        [isAdmin],
    );

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) {
            return;
        }

        if (open && !dialog.open) {
            dialog.showModal();
            inputRef.current?.focus();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    useEffect(() => {
        if (!open) {
            setQuery('');
            setLoading(false);
            setRemoteResults({ orders: [], customers: [], inventory: [] });
            setActiveIndex(0);
        }
    }, [open]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || !open || 'closedBy' in HTMLDialogElement.prototype) {
            return undefined;
        }

        const isOutside = (event) => {
            const rect = dialog.getBoundingClientRect();
            const outsideRect =
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom;
            const insidePanel = panelRef.current?.contains(event.target);

            return outsideRect && !insidePanel;
        };

        let pressedOutside = false;

        const handlePointerDown = (event) => {
            pressedOutside = isOutside(event);
        };

        const handlePointerUp = (event) => {
            if (pressedOutside && isOutside(event) && dialog.open) {
                dialog.close();
            }
            pressedOutside = false;
        };

        dialog.addEventListener('pointerdown', handlePointerDown);
        dialog.addEventListener('pointerup', handlePointerUp);

        return () => {
            dialog.removeEventListener('pointerdown', handlePointerDown);
            dialog.removeEventListener('pointerup', handlePointerUp);
        };
    }, [open]);

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setLoading(false);
            setRemoteResults({ orders: [], customers: [], inventory: [] });
            return undefined;
        }

        const controller = new AbortController();
        setLoading(true);

        const timer = window.setTimeout(async () => {
            try {
                const response = await window.axios.get(route('global-search'), {
                    params: { q: trimmed },
                    signal: controller.signal,
                });
                const payload = response?.data || {};
                setRemoteResults({
                    orders: Array.isArray(payload.orders) ? payload.orders : [],
                    customers: Array.isArray(payload.customers)
                        ? payload.customers
                        : [],
                    inventory: Array.isArray(payload.inventory)
                        ? payload.inventory
                        : [],
                });
            } catch (error) {
                if (error?.name !== 'CanceledError' && error?.code !== 'ERR_CANCELED') {
                    setRemoteResults({ orders: [], customers: [], inventory: [] });
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }, 200);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [open, query]);

    const normalizedQuery = query.trim().toLowerCase();

    const filteredActions = useMemo(() => {
        if (!normalizedQuery) {
            return quickActions;
        }
        return quickActions.filter(
            (action) =>
                action.label.toLowerCase().includes(normalizedQuery) ||
                action.description.toLowerCase().includes(normalizedQuery),
        );
    }, [quickActions, normalizedQuery]);

    const filteredModules = useMemo(() => {
        if (!normalizedQuery) {
            return navItems.slice(0, 6);
        }
        return navItems.filter(
            (item) =>
                item.label.toLowerCase().includes(normalizedQuery) ||
                item.groupLabel.toLowerCase().includes(normalizedQuery),
        );
    }, [navItems, normalizedQuery]);

    const sections = useMemo(() => {
        const groups = [];

        if (remoteResults.orders.length > 0) {
            groups.push({
                key: 'orders',
                label: 'Job Orders',
                items: remoteResults.orders.map((order) => ({
                    uid: `order-${order.id}`,
                    type: 'order',
                    url: order.url,
                    data: order,
                })),
            });
        }

        if (remoteResults.customers.length > 0) {
            groups.push({
                key: 'customers',
                label: 'Clients',
                items: remoteResults.customers.map((customer) => ({
                    uid: `customer-${customer.id}`,
                    type: 'customer',
                    url: customer.url,
                    data: customer,
                })),
            });
        }

        if (remoteResults.inventory.length > 0) {
            groups.push({
                key: 'inventory',
                label: 'Inventory',
                items: remoteResults.inventory.map((item) => ({
                    uid: `inventory-${item.id}`,
                    type: 'inventory',
                    url: item.url,
                    data: item,
                })),
            });
        }

        if (filteredActions.length > 0) {
            groups.push({
                key: 'actions',
                label: 'Quick Actions',
                items: filteredActions.map((action) => ({
                    uid: `action-${action.key}`,
                    type: 'action',
                    url: action.url,
                    data: action,
                })),
            });
        }

        if (filteredModules.length > 0) {
            groups.push({
                key: 'modules',
                label: 'Modules',
                items: filteredModules.map((mod) => ({
                    uid: `module-${mod.key}`,
                    type: 'module',
                    url: mod.url,
                    data: mod,
                })),
            });
        }

        let indexCursor = 0;
        return groups.map((group) => ({
            ...group,
            items: group.items.map((item) => ({
                ...item,
                flatIndex: indexCursor++,
            })),
        }));
    }, [remoteResults, filteredActions, filteredModules]);

    const flatItems = useMemo(
        () => sections.flatMap((group) => group.items),
        [sections],
    );

    useEffect(() => {
        if (activeIndex >= flatItems.length) {
            setActiveIndex(0);
        }
    }, [flatItems.length, activeIndex]);

    useEffect(() => {
        const el = itemRefs.current[activeIndex];
        if (el) {
            el.scrollIntoView({ block: 'nearest' });
        }
    }, [activeIndex]);

    const handleClose = useCallback(() => {
        if (dialogRef.current) {
            dialogRef.current.returnValue = '';
        }
        if (open) {
            onClose();
        }
    }, [open, onClose]);

    const navigateTo = useCallback(
        (url) => {
            if (!url) {
                return;
            }
            if (dialogRef.current?.open) {
                dialogRef.current.close();
            } else {
                onClose();
            }
            router.visit(url);
        },
        [onClose],
    );

    const handleInputKeyDown = (event) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (flatItems.length > 0) {
                setActiveIndex((prev) => (prev + 1) % flatItems.length);
            }
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (flatItems.length > 0) {
                setActiveIndex(
                    (prev) => (prev - 1 + flatItems.length) % flatItems.length,
                );
            }
        } else if (event.key === 'Enter') {
            const selected = flatItems[activeIndex];
            if (selected) {
                event.preventDefault();
                navigateTo(selected.url);
            }
        }
    };

    const hasRemoteAttempt = normalizedQuery.length >= 2;
    const hasAnyItems = flatItems.length > 0;

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            closedby="any"
            onClose={handleClose}
            className="mx-auto mt-[10vh] w-full max-w-[calc(100vw-2rem)] sm:max-w-xl border-0 bg-transparent p-0 shadow-none overflow-visible"
        >
            <h1 id={titleId} className="sr-only">
                Global Search and Quick Actions
            </h1>

            <div
                ref={panelRef}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left dark:border-slate-700 dark:bg-slate-900"
            >
                {/* Search Input Row */}
                <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <svg
                        className="h-4 w-4 shrink-0 text-slate-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="2"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                        />
                    </svg>
                    <input
                        ref={inputRef}
                        type="search"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActiveIndex(0);
                        }}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Search job orders, clients, inventory, or jump to module..."
                        aria-label="Global search"
                        className="w-full border-0 bg-transparent p-0 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-0 dark:text-slate-100 dark:placeholder-slate-500"
                    />
                    {loading && (
                        <span className="shrink-0 text-xs font-medium text-slate-400">
                            Searching...
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
                    >
                        Esc
                    </button>
                </div>

                {/* Results List */}
                <div className="max-h-[60vh] overflow-y-auto p-2">
                    {hasAnyItems ? (
                        <div className="space-y-3">
                            {sections.map((section) => (
                                <div key={section.key}>
                                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                        {section.label}
                                    </div>
                                    <ul className="space-y-0.5">
                                        {section.items.map((item) => {
                                            const isSelected =
                                                item.flatIndex === activeIndex;
                                            return (
                                                <li key={item.uid}>
                                                    <button
                                                        type="button"
                                                        ref={(el) => {
                                                            itemRefs.current[
                                                                item.flatIndex
                                                            ] = el;
                                                        }}
                                                        onMouseEnter={() =>
                                                            setActiveIndex(
                                                                item.flatIndex,
                                                            )
                                                        }
                                                        onClick={() =>
                                                            navigateTo(item.url)
                                                        }
                                                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                                                            isSelected
                                                                ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                                                                : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                                                        }`}
                                                    >
                                                        {item.type === 'order' && (
                                                            <>
                                                                <div className="flex min-w-0 items-center gap-2.5">
                                                                    <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .order_number
                                                                        }
                                                                    </span>
                                                                    <span className="truncate text-slate-500 dark:text-slate-400">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .customer_name
                                                                        }
                                                                    </span>
                                                                </div>
                                                                <div className="flex shrink-0 items-center gap-2">
                                                                    <OrderStatusBadge
                                                                        status={
                                                                            item
                                                                                .data
                                                                                .status
                                                                        }
                                                                        size="xs"
                                                                    />
                                                                    {isAdmin &&
                                                                        item
                                                                            .data
                                                                            .order_total !==
                                                                            null && (
                                                                            <span className="text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                                                                {formatPesoExact(
                                                                                    item
                                                                                        .data
                                                                                        .order_total,
                                                                                )}
                                                                            </span>
                                                                        )}
                                                                </div>
                                                            </>
                                                        )}

                                                        {item.type ===
                                                            'customer' && (
                                                            <>
                                                                <div className="min-w-0">
                                                                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .name
                                                                        }
                                                                    </p>
                                                                    {(item.data
                                                                        .company_name ||
                                                                        item
                                                                            .data
                                                                            .phone) && (
                                                                        <p className="truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                                                            {[
                                                                                item
                                                                                    .data
                                                                                    .company_name,
                                                                                item
                                                                                    .data
                                                                                    .phone,
                                                                            ]
                                                                                .filter(
                                                                                    Boolean,
                                                                                )
                                                                                .join(
                                                                                    ' · ',
                                                                                )}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <span className="shrink-0 text-xs text-slate-400">
                                                                    Client
                                                                </span>
                                                            </>
                                                        )}

                                                        {item.type ===
                                                            'inventory' && (
                                                            <>
                                                                <div className="min-w-0">
                                                                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .name
                                                                        }
                                                                    </p>
                                                                    {item.data
                                                                        .form && (
                                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                                            {
                                                                                item
                                                                                    .data
                                                                                    .form
                                                                            }
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                <span
                                                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                                                        Number(
                                                                            item
                                                                                .data
                                                                                .stock,
                                                                        ) <= 10
                                                                            ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                                                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                                                    }`}
                                                                >
                                                                    {
                                                                        item
                                                                            .data
                                                                            .stock
                                                                    }{' '}
                                                                    in stock
                                                                </span>
                                                            </>
                                                        )}

                                                        {item.type ===
                                                            'action' && (
                                                            <>
                                                                <div className="flex min-w-0 items-center gap-2.5">
                                                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
                                                                        <svg
                                                                            className="h-3.5 w-3.5"
                                                                            fill="none"
                                                                            viewBox="0 0 24 24"
                                                                            strokeWidth="2.2"
                                                                            stroke="currentColor"
                                                                            aria-hidden="true"
                                                                        >
                                                                            <path
                                                                                strokeLinecap="round"
                                                                                strokeLinejoin="round"
                                                                                d="M12 4.5v15m7.5-7.5h-15"
                                                                            />
                                                                        </svg>
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                                                            {
                                                                                item
                                                                                    .data
                                                                                    .label
                                                                            }
                                                                        </p>
                                                                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                                                            {
                                                                                item
                                                                                    .data
                                                                                    .description
                                                                            }
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                                <span className="shrink-0 text-xs text-slate-400">
                                                                    Quick create
                                                                </span>
                                                            </>
                                                        )}

                                                        {item.type ===
                                                            'module' && (
                                                            <>
                                                                <div className="flex min-w-0 items-center gap-2.5">
                                                                    <span className="text-slate-400 dark:text-slate-500">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .icon
                                                                        }
                                                                    </span>
                                                                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                                                        {
                                                                            item
                                                                                .data
                                                                                .label
                                                                        }
                                                                    </span>
                                                                </div>
                                                                <span className="shrink-0 text-xs text-slate-400">
                                                                    {
                                                                        item
                                                                            .data
                                                                            .groupLabel
                                                                    }
                                                                </span>
                                                            </>
                                                        )}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="px-4 py-10 text-center">
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                {hasRemoteAttempt && loading
                                    ? 'Searching InkSite...'
                                    : `No results found for "${query.trim()}".`}
                            </p>
                            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                                Try searching by order number, client name, material, or module.
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer Keyboard Hints */}
                <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <div className="flex items-center gap-3">
                        <span>
                            <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-sans dark:border-slate-700 dark:bg-slate-800">
                                ↑↓
                            </kbd>{' '}
                            Navigate
                        </span>
                        <span>
                            <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-sans dark:border-slate-700 dark:bg-slate-800">
                                ↵
                            </kbd>{' '}
                            Open
                        </span>
                        <span>
                            <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-sans dark:border-slate-700 dark:bg-slate-800">
                                Esc
                            </kbd>{' '}
                            Close
                        </span>
                    </div>
                    <span>InkSite Search</span>
                </div>
            </div>
        </dialog>
    );
}
