import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { formatPesoExact } from './formatters';

const PERIOD_OPTIONS = [
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
    { id: 'custom', label: 'Custom' },
];

export default function PaymentSummaryCard({ summary }) {
    const modes = summary?.modes || [];
    const defaultMode = summary?.default_mode || 'Cash';
    const currentPeriod = summary?.period || 'today';
    const periodLabel = summary?.period_label || 'Today';

    const [selectedMode, setSelectedMode] = useState(defaultMode);
    const [showCustomDates, setShowCustomDates] = useState(
        currentPeriod === 'custom',
    );
    const [startDate, setStartDate] = useState(summary?.start_date || '');
    const [endDate, setEndDate] = useState(summary?.end_date || '');
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (modes.length > 0 && !modes.some((m) => m.name === selectedMode)) {
            setSelectedMode(defaultMode);
        }
    }, [modes, selectedMode, defaultMode]);

    useEffect(() => {
        setStartDate(summary?.start_date || '');
        setEndDate(summary?.end_date || '');
        setShowCustomDates(summary?.period === 'custom');
    }, [summary?.start_date, summary?.end_date, summary?.period]);

    if (!summary) {
        return null;
    }

    const fetchPeriod = (
        period,
        customStart = startDate,
        customEnd = endDate,
    ) => {
        const params = { payment_period: period };
        if (period === 'custom') {
            if (customStart) params.payment_start_date = customStart;
            if (customEnd) params.payment_end_date = customEnd;
        }

        setIsLoading(true);
        router.get(route('dashboard'), params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            only: ['payment_summary'],
            onFinish: () => setIsLoading(false),
        });
    };

    const handlePeriodClick = (periodId) => {
        if (periodId === 'custom') {
            setShowCustomDates(true);
            return;
        }
        setShowCustomDates(false);
        fetchPeriod(periodId);
    };

    const handleApplyCustom = (e) => {
        e.preventDefault();
        fetchPeriod('custom', startDate, endDate);
    };

    const activeMode = modes.find((m) => m.name === selectedMode) || {
        name: selectedMode,
        total: 0,
        count: 0,
        all_time_total: 0,
        all_time_count: 0,
    };

    const periodTotal = Number(summary.total || 0);
    const allTimeTotal = Number(summary.all_time_total || 0);

    return (
        <section
            aria-label="Payments summary"
            className="mb-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
            {/* Header + Duration Filter + Mode Switcher */}
            <div className="mb-5 flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Payments Summary
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Showing{' '}
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {periodLabel}
                            </span>{' '}
                            · Default: {defaultMode}
                        </p>
                    </div>

                    {/* Segmented Duration Control */}
                    <div
                        className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200/80 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                        role="group"
                        aria-label="Payment duration"
                    >
                        {PERIOD_OPTIONS.map((opt) => {
                            const isActive =
                                opt.id === 'custom'
                                    ? showCustomDates
                                    : currentPeriod === opt.id &&
                                      !showCustomDates;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => handlePeriodClick(opt.id)}
                                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                        isActive
                                            ? 'border-slate-200/80 bg-white font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
                                            : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Custom Date Range Inputs */}
                {showCustomDates && (
                    <form
                        onSubmit={handleApplyCustom}
                        className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/50"
                    >
                        <div>
                            <label
                                htmlFor="payment-start-date"
                                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                                From
                            </label>
                            <input
                                id="payment-start-date"
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="rounded-lg border-slate-300 text-xs focus:border-blue-500 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                                required
                            />
                        </div>
                        <div>
                            <label
                                htmlFor="payment-end-date"
                                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                                To
                            </label>
                            <input
                                id="payment-end-date"
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="rounded-lg border-slate-300 text-xs focus:border-blue-500 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                        >
                            {isLoading ? 'Loading...' : 'Apply Range'}
                        </button>
                    </form>
                )}

                {/* Payment Mode Switcher */}
                {modes.length > 0 && (
                    <div
                        className="flex flex-wrap items-center gap-1.5"
                        role="tablist"
                        aria-label="Filter payment mode"
                    >
                        {modes.map((mode) => {
                            const isSelected = mode.name === activeMode.name;
                            return (
                                <button
                                    key={mode.name}
                                    type="button"
                                    role="tab"
                                    aria-selected={isSelected}
                                    onClick={() => setSelectedMode(mode.name)}
                                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                        isSelected
                                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {mode.name}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Highlight Row: Selected Mode vs Total Payment */}
            <div
                className={`mb-4 grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40 transition-opacity ${
                    isLoading ? 'opacity-60' : ''
                }`}
            >
                <div className="flex flex-col items-start justify-center p-4 text-left">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {activeMode.name} Payments ({periodLabel})
                    </p>
                    <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl dark:text-white">
                        {formatPesoExact(activeMode.total)}
                    </p>
                    <span className="mt-2 inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 tabular-nums dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                        {activeMode.count}{' '}
                        {activeMode.count === 1 ? 'payment' : 'payments'} ·
                        All-time: {formatPesoExact(activeMode.all_time_total)}
                    </span>
                </div>

                <div className="flex flex-col items-start justify-center p-4 text-left">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Total Payment ({periodLabel})
                    </p>
                    <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl dark:text-white">
                        {formatPesoExact(periodTotal)}
                    </p>
                    <span className="mt-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {summary.count}{' '}
                        {summary.count === 1 ? 'payment' : 'payments'} ·
                        All-time: {formatPesoExact(allTimeTotal)}
                    </span>
                </div>
            </div>

            {/* Per Payment Mode Breakdown */}
            <div
                className={`grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 transition-opacity ${
                    isLoading ? 'opacity-60' : ''
                }`}
            >
                {modes.map((mode) => {
                    const isSelected = mode.name === activeMode.name;
                    const sharePct =
                        periodTotal > 0
                            ? Math.round(
                                  (Number(mode.total) / periodTotal) * 100,
                              )
                            : 0;

                    return (
                        <button
                            key={mode.name}
                            type="button"
                            onClick={() => setSelectedMode(mode.name)}
                            className={`rounded-lg border p-3.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                isSelected
                                    ? 'border-blue-600 bg-blue-50/30 dark:border-blue-500 dark:bg-blue-950/20'
                                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60'
                            }`}
                        >
                            <div className="mb-1 flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    {mode.name}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                                    {sharePct}%
                                </span>
                            </div>
                            <div className="text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                                {formatPesoExact(mode.total)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                {mode.count}{' '}
                                {mode.count === 1 ? 'payment' : 'payments'} ·
                                All-time: {formatPesoExact(mode.all_time_total)}
                            </div>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
