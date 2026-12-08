import { DONUT_COLORS } from './formatters';

export default function DonutChartCard({
    title,
    badge,
    centerValue,
    centerLabel,
    segments = [],
    colors = DONUT_COLORS,
    emptyText = 'No data available for this period.',
    formatRight,
}) {
    const activeSegments = segments.filter((s) => Number(s.value) > 0);
    const total = activeSegments.reduce((sum, s) => sum + Number(s.value), 0);

    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return (
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                </h3>
                {badge && (
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        {badge}
                    </span>
                )}
            </div>

            {total > 0 ? (
                <>
                    <div className="my-3 flex items-center justify-center">
                        <div className="relative h-44 w-44">
                            <svg
                                className="h-full w-full -rotate-90"
                                viewBox="0 0 140 140"
                                role="img"
                                aria-label={title}
                            >
                                <circle
                                    cx="70"
                                    cy="70"
                                    r={radius}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="18"
                                    className="text-slate-100 dark:text-slate-800"
                                />
                                {activeSegments.map((seg, idx) => {
                                    const fraction = Number(seg.value) / total;
                                    const dashLength = fraction * circumference;
                                    const dashOffset =
                                        -cumulative * circumference;
                                    cumulative += fraction;
                                    const strokeColor =
                                        seg.color ||
                                        colors[idx % colors.length];

                                    return (
                                        <circle
                                            key={seg.label}
                                            cx="70"
                                            cy="70"
                                            r={radius}
                                            fill="none"
                                            stroke={strokeColor}
                                            strokeWidth="18"
                                            strokeDasharray={`${dashLength} ${circumference}`}
                                            strokeDashoffset={dashOffset}
                                        />
                                    );
                                })}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                                <span className="text-2xl font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-white">
                                    {centerValue}
                                </span>
                                {centerLabel && (
                                    <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                        {centerLabel}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                        {segments.map((seg, idx) => {
                            const dotColor =
                                seg.color || colors[idx % colors.length];
                            return (
                                <div
                                    key={seg.label}
                                    className="flex items-center justify-between py-2 text-sm first:pt-0 last:pb-0"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span
                                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                            style={{
                                                backgroundColor: dotColor,
                                            }}
                                        />
                                        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                                            {seg.label}
                                        </span>
                                    </div>
                                    <span className="ml-3 shrink-0 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                                        {formatRight
                                            ? formatRight(seg)
                                            : `${seg.pct ?? 0}%`}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </>
            ) : (
                <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                    <div className="mb-3 flex h-24 w-24 items-center justify-center rounded-full border-[12px] border-slate-100 dark:border-slate-800">
                        <span className="text-xs font-semibold text-slate-400 tabular-nums">
                            0%
                        </span>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        {emptyText}
                    </p>
                </div>
            )}
        </div>
    );
}
