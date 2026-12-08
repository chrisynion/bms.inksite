import { useMemo, useState } from 'react';
import {
    CATEGORY_BAR_COLORS,
    formatPeso,
    formatPesoExact,
} from './formatters';
import { FALLBACK_CATEGORY_BREAKDOWN } from './pipelineFallbacks';

export default function CategoryBreakdownChart({
    categories = [],
    hasRealData = false,
    isAdmin = false,
}) {
    const [activeIdx, setActiveIdx] = useState(null);

    const useFallback =
        !hasRealData || !Array.isArray(categories) || categories.length === 0;

    const rows = useMemo(() => {
        const list = useFallback ? FALLBACK_CATEGORY_BREAKDOWN : categories;
        return list.map((item, idx) => ({
            ...item,
            revenue: Number(item.revenue || 0),
            jobs_count: Number(item.jobs_count || 0),
            pct: Number(item.pct || 0),
            color: CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length],
        }));
    }, [useFallback, categories]);

    const totalRevenue = useMemo(
        () => rows.reduce((sum, r) => sum + r.revenue, 0),
        [rows],
    );
    const totalJobs = useMemo(
        () => rows.reduce((sum, r) => sum + r.jobs_count, 0),
        [rows],
    );

    const activeRow =
        activeIdx !== null && rows[activeIdx] ? rows[activeIdx] : null;

    return (
        <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
            {/* Header */}
            <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Print Category / Machine
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {isAdmin
                            ? 'Share of active pipeline revenue'
                            : 'Share of active print jobs'}
                    </p>
                </div>
                {useFallback && (
                    <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                        Sample data
                    </span>
                )}
            </div>

            {/* Horizontal Bars */}
            <div className="flex-1 space-y-3.5" role="list">
                {rows.map((row, idx) => {
                    const isFocused = activeIdx === idx;
                    const isDimmed = activeIdx !== null && activeIdx !== idx;

                    return (
                        <div
                            key={row.label}
                            role="listitem"
                            tabIndex={0}
                            onMouseEnter={() => setActiveIdx(idx)}
                            onMouseLeave={() => setActiveIdx(null)}
                            onFocus={() => setActiveIdx(idx)}
                            onBlur={() => setActiveIdx(null)}
                            className={`cursor-pointer rounded-lg p-1.5 -mx-1.5 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                isFocused
                                    ? 'bg-slate-50 dark:bg-slate-800/60'
                                    : ''
                            } ${isDimmed ? 'opacity-65' : ''}`}
                        >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span
                                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                        style={{ backgroundColor: row.color }}
                                        aria-hidden="true"
                                    />
                                    <span
                                        className="truncate font-medium text-slate-700 dark:text-slate-200"
                                        title={row.label}
                                    >
                                        {row.label}
                                    </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-2 tabular-nums">
                                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                        {isAdmin
                                            ? formatPeso(row.revenue, true)
                                            : `${row.jobs_count} ${
                                                  row.jobs_count === 1
                                                      ? 'job'
                                                      : 'jobs'
                                              }`}
                                    </span>
                                    <span className="w-9 text-right font-semibold text-slate-900 dark:text-slate-100">
                                        {row.pct}%
                                    </span>
                                </div>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                        width: `${Math.max(row.pct, 3)}%`,
                                        backgroundColor: row.color,
                                    }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Interactive Detail / Scale Footer */}
            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                <div className="flex items-center justify-between text-[10px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
                    <span>0%</span>
                    <span>25%</span>
                    <span>50%</span>
                    <span>75%</span>
                    <span>100%</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    {activeRow ? (
                        <>
                            <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {activeRow.label} ({activeRow.jobs_count}{' '}
                                {activeRow.jobs_count === 1 ? 'job' : 'jobs'})
                            </span>
                            <span className="shrink-0 font-semibold text-slate-900 dark:text-white">
                                {isAdmin
                                    ? formatPesoExact(activeRow.revenue)
                                    : `${activeRow.pct}% share`}
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="text-slate-500 dark:text-slate-400">
                                Active categorized total
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                                {isAdmin
                                    ? formatPesoExact(totalRevenue)
                                    : `${totalJobs} ${
                                          totalJobs === 1 ? 'job' : 'jobs'
                                      }`}
                            </span>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
