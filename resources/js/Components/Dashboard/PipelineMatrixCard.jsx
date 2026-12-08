import { Link } from '@inertiajs/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatPeso, formatPesoExact } from './formatters';
import { PIPELINE_STAGE_META, PIPELINE_STAGE_ORDER } from './statusBadges';

const FILTER_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'ready', label: 'Ready for Pickup' },
];

function ActivePipelineCell({
    clientName,
    stageMeta,
    cell,
    isAdmin,
}) {
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState(null);
    const wrapperRef = useRef(null);
    const rawId = useId();
    const tooltipId = `pipeline-tip-${rawId.replace(/:/g, '')}`;

    const health = cell.health || 'on';
    const isOver = health === 'over';
    const isWatch = health === 'watch';

    const updatePosition = () => {
        if (!wrapperRef.current || typeof window === 'undefined') {
            return;
        }
        const rect = wrapperRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const clampedX = Math.max(128, Math.min(window.innerWidth - 128, centerX));
        const placeAbove = rect.top > 165;
        setCoords({
            x: clampedX,
            top: placeAbove ? rect.top + 2 : rect.bottom - 2,
            placeAbove,
        });
    };

    const handleOpen = () => {
        updatePosition();
        setOpen(true);
    };

    const handleClose = () => {
        setOpen(false);
    };

    const handleBlur = (e) => {
        if (wrapperRef.current && !wrapperRef.current.contains(e.relatedTarget)) {
            setOpen(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setOpen(false);
        }
    };

    useEffect(() => {
        if (!open) {
            return undefined;
        }
        const handleScrollOrResize = () => setOpen(false);
        window.addEventListener('scroll', handleScrollOrResize, true);
        window.addEventListener('resize', handleScrollOrResize);
        return () => {
            window.removeEventListener('scroll', handleScrollOrResize, true);
            window.removeEventListener('resize', handleScrollOrResize);
        };
    }, [open]);

    const orderIds = cell.order_ids || [];
    const targetHref =
        orderIds.length === 1
            ? route('orders.edit', orderIds[0])
            : route('orders.index');

    const primaryText = isAdmin
        ? formatPeso(cell.value, true)
        : `${cell.count} ${cell.count === 1 ? 'job' : 'jobs'}`;

    const jobsPrefix = `${cell.count} ${cell.count === 1 ? 'job' : 'jobs'}`;
    const microSubtitle = isOver
        ? `${cell.count}j · ${cell.status_subtitle || 'Overdue'}`
        : cell.status_subtitle
          ? `${cell.count}j · ${cell.status_subtitle}`
          : jobsPrefix;

    let cellToneClass = stageMeta.pillClass;
    let subtitleToneClass = stageMeta.subtitleClass;

    if (isOver) {
        cellToneClass =
            'border-rose-300 bg-rose-50/95 text-rose-700 ring-2 ring-rose-500/80 hover:bg-rose-50 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200 dark:ring-rose-500/70';
        subtitleToneClass = 'text-rose-600/90 dark:text-rose-300/90';
    } else if (isWatch) {
        cellToneClass = `${stageMeta.pillClass} ring-1 ring-amber-400/80 dark:ring-amber-500/70`;
    }

    return (
        <div
            ref={wrapperRef}
            className="relative"
            onMouseEnter={handleOpen}
            onMouseLeave={handleClose}
        >
            <Link
                href={targetHref}
                aria-describedby={tooltipId}
                onFocus={handleOpen}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
                className={`relative flex min-h-[54px] w-full cursor-pointer flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${cellToneClass}`}
            >
                {isOver && (
                    <span
                        className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center"
                        aria-label="Overdue job"
                    >
                        <span className="absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75 motion-safe:animate-ping" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white dark:ring-slate-900" />
                    </span>
                )}
                {!isOver && isWatch && (
                    <span
                        className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900"
                        aria-label="Watch SLA"
                    />
                )}
                <span className="text-sm font-bold leading-tight tabular-nums">
                    {primaryText}
                </span>
                <span
                    className={`mt-0.5 max-w-full truncate text-[10px] font-medium leading-tight tabular-nums ${subtitleToneClass}`}
                >
                    {microSubtitle}
                </span>
            </Link>

            <div
                id={tooltipId}
                role="tooltip"
                style={
                    open && coords
                        ? {
                              left: `${coords.x}px`,
                              top: `${coords.top}px`,
                              transform: coords.placeAbove
                                  ? 'translate(-50%, -100%)'
                                  : 'translate(-50%, 0)',
                          }
                        : undefined
                }
                className={
                    open && coords
                        ? `fixed z-50 w-56 ${
                              coords.placeAbove ? 'pb-2' : 'pt-2'
                          }`
                        : 'sr-only'
                }
            >
                <div className="rounded-lg border border-slate-200/90 bg-slate-900 px-3 py-2.5 text-left text-xs text-slate-100 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                    <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                            <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{
                                    backgroundColor: isOver
                                        ? '#e11d48'
                                        : stageMeta.hex,
                                }}
                                aria-hidden="true"
                            />
                            {stageMeta.label}
                        </span>
                        <span className="text-[11px] font-medium text-slate-300 tabular-nums">
                            {jobsPrefix}
                        </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] font-medium text-slate-300">
                        {clientName}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-700/80 pt-1.5 tabular-nums">
                        <span className="font-semibold text-white">
                            {isAdmin
                                ? formatPesoExact(cell.value)
                                : jobsPrefix}
                        </span>
                        {cell.status_subtitle && (
                            <span
                                className={`text-[11px] font-semibold ${
                                    isOver
                                        ? 'text-rose-300'
                                        : isWatch
                                          ? 'text-amber-300'
                                          : 'text-emerald-300'
                                }`}
                            >
                                {cell.status_subtitle}
                            </span>
                        )}
                    </div>
                    {cell.order_numbers?.length > 0 && (
                        <p className="mt-1 truncate text-[10px] text-slate-400 tabular-nums">
                            {cell.order_numbers.join(', ')}
                            {cell.count > cell.order_numbers.length
                                ? ` +${cell.count - cell.order_numbers.length} more`
                                : ''}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function PipelineMatrixCard({
    clients = [],
    openJobsCount = 0,
    isAdmin = false,
}) {
    const [activeFilter, setActiveFilter] = useState('all');

    const counts = useMemo(() => {
        let overdue = 0;
        let ready = 0;
        for (const client of clients) {
            const stages = client.stages || {};
            const hasOver = Object.values(stages).some(
                (s) => s && s.count > 0 && s.health === 'over',
            );
            if (hasOver) {
                overdue++;
            }
            if ((stages.ready?.count || 0) > 0) {
                ready++;
            }
        }
        return {
            all: clients.length,
            overdue,
            ready,
        };
    }, [clients]);

    const filteredClients = useMemo(() => {
        if (activeFilter === 'overdue') {
            return clients.filter((c) =>
                Object.values(c.stages || {}).some(
                    (s) => s && s.count > 0 && s.health === 'over',
                ),
            );
        }
        if (activeFilter === 'ready') {
            return clients.filter((c) => (c.stages?.ready?.count || 0) > 0);
        }
        return clients;
    }, [clients, activeFilter]);

    return (
        <div className="flex h-full flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
            {/* Header & Quick Filters */}
            <div className="mb-3 flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Active Print Pipeline
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {clients.length}{' '}
                            {clients.length === 1 ? 'client' : 'clients'} ·{' '}
                            {openJobsCount} open{' '}
                            {openJobsCount === 1 ? 'job' : 'jobs'}
                        </p>
                    </div>

                    {/* Quick-filter segmented pills */}
                    <div
                        role="group"
                        aria-label="Filter active print pipeline"
                        className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-800/70"
                    >
                        {FILTER_OPTIONS.map((opt) => {
                            const isActive = activeFilter === opt.id;
                            const count = counts[opt.id] ?? 0;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => setActiveFilter(opt.id)}
                                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                        isActive
                                            ? 'bg-white font-semibold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                                    }`}
                                >
                                    {opt.id === 'overdue' && count > 0 && (
                                        <span
                                            className="h-1.5 w-1.5 rounded-full bg-rose-500"
                                            aria-hidden="true"
                                        />
                                    )}
                                    {opt.id === 'ready' && count > 0 && (
                                        <span
                                            className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                                            aria-hidden="true"
                                        />
                                    )}
                                    <span>{opt.label}</span>
                                    <span
                                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                                            isActive
                                                ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                                                : 'bg-slate-200/70 text-slate-500 dark:bg-slate-700/70 dark:text-slate-400'
                                        }`}
                                    >
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Inline SLA Health Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-[11px] font-medium text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-3.5">
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className="h-2 w-2 rounded-full bg-emerald-500"
                                aria-hidden="true"
                            />
                            On Track
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className="h-2 w-2 rounded-full bg-amber-500"
                                aria-hidden="true"
                            />
                            Watch (4–6d)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className="h-2 w-2 rounded-full bg-rose-600"
                                aria-hidden="true"
                            />
                            Overdue (7d+)
                        </span>
                    </div>
                    <Link
                        href={route('orders.index')}
                        className="text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        All Orders →
                    </Link>
                </div>
            </div>

            {/* Pipeline Matrix Table */}
            {clients.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        No active print jobs in the pipeline right now.
                    </p>
                    <Link
                        href={route('orders.create')}
                        className="mt-3 inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                    >
                        Create Job Order →
                    </Link>
                </div>
            ) : filteredClients.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                        No clients match the{' '}
                        <span className="font-semibold">
                            {
                                FILTER_OPTIONS.find(
                                    (f) => f.id === activeFilter,
                                )?.label
                            }
                        </span>{' '}
                        filter.
                    </p>
                    <button
                        type="button"
                        onClick={() => setActiveFilter('all')}
                        className="mt-2.5 cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                        Show all clients
                    </button>
                </div>
            ) : (
                <div
                    tabIndex={0}
                    role="region"
                    aria-label="Active print pipeline"
                    className="overflow-x-auto rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    <table className="w-full min-w-[560px] border-separate border-spacing-x-1.5 border-spacing-y-2">
                        <thead>
                            <tr>
                                <th
                                    scope="col"
                                    className="sticky left-0 z-20 bg-white pb-1.5 pl-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:bg-slate-900 dark:text-slate-500"
                                >
                                    CLIENT
                                </th>
                                {PIPELINE_STAGE_ORDER.map((stageKey) => {
                                    const meta =
                                        PIPELINE_STAGE_META[stageKey];
                                    return (
                                        <th
                                            key={stageKey}
                                            scope="col"
                                            className="min-w-[104px] px-1 pb-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                                        >
                                            <span className="inline-flex items-center justify-center gap-1.5">
                                                <span
                                                    className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                                                    aria-hidden="true"
                                                />
                                                {meta.shortLabel}
                                            </span>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredClients.map((client) => {
                                const totalClientJobs =
                                    client.total_jobs ??
                                    Object.values(client.stages || {}).reduce(
                                        (sum, s) => sum + (s?.count || 0),
                                        0,
                                    );

                                return (
                                    <tr
                                        key={client.customer_id || client.name}
                                        className="group transition-colors duration-150 hover:bg-slate-50/90 dark:hover:bg-slate-800/45"
                                    >
                                        <th
                                            scope="row"
                                            className="sticky left-0 z-10 max-w-[180px] rounded-l-lg bg-white py-1.5 pl-2 pr-3 text-left align-middle transition-colors duration-150 group-hover:bg-slate-50/90 dark:bg-slate-900 dark:group-hover:bg-slate-800/45"
                                        >
                                            <div
                                                className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
                                                title={client.name}
                                            >
                                                {client.name}
                                            </div>
                                            <div className="mt-0.5 truncate text-[11px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
                                                {totalClientJobs}{' '}
                                                {totalClientJobs === 1
                                                    ? 'job'
                                                    : 'jobs'}
                                                {isAdmin &&
                                                    ` · ${formatPeso(
                                                        client.total_value,
                                                        true,
                                                    )}`}
                                            </div>
                                        </th>

                                        {PIPELINE_STAGE_ORDER.map(
                                            (stageKey) => {
                                                const cell =
                                                    client.stages?.[stageKey];
                                                const hasData =
                                                    cell && cell.count > 0;
                                                const stageMeta =
                                                    PIPELINE_STAGE_META[
                                                        stageKey
                                                    ];

                                                if (!hasData) {
                                                    return (
                                                        <td
                                                            key={stageKey}
                                                            className="py-0.5 align-middle"
                                                        >
                                                            <div className="flex h-[54px] items-center justify-center rounded-lg border border-dashed border-slate-200/70 bg-transparent text-xs font-medium text-slate-300 transition-colors duration-150 group-hover:border-slate-300/80 dark:border-slate-800/80 dark:text-slate-600 dark:group-hover:border-slate-700/80">
                                                                –
                                                            </div>
                                                        </td>
                                                    );
                                                }

                                                return (
                                                    <td
                                                        key={stageKey}
                                                        className="py-0.5 align-middle"
                                                    >
                                                        <ActivePipelineCell
                                                            clientName={
                                                                client.name
                                                            }
                                                            stageMeta={
                                                                stageMeta
                                                            }
                                                            cell={cell}
                                                            isAdmin={isAdmin}
                                                        />
                                                    </td>
                                                );
                                            },
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
