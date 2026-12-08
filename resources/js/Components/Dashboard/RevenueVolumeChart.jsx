import { useId, useMemo } from 'react';
import {
    Area,
    Bar,
    CartesianGrid,
    ComposedChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { formatPeso, formatPesoExact } from './formatters';
import { FALLBACK_REVENUE_VOLUME_7D } from './pipelineFallbacks';

function CustomRevenueVolumeTooltip({ active, payload, isAdmin }) {
    if (!active || !payload?.length) {
        return null;
    }

    const row = payload[0]?.payload || {};

    return (
        <div className="rounded-lg border border-slate-200/90 bg-slate-900 px-3 py-2.5 text-xs text-slate-100 shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <p className="font-semibold text-white">
                {row.full_label || row.label}
            </p>
            <div className="mt-1.5 space-y-1 border-t border-slate-700/80 pt-1.5 tabular-nums">
                {isAdmin && (
                    <div className="flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                            <span
                                className="h-2 w-2 rounded-full bg-blue-500"
                                aria-hidden="true"
                            />
                            Revenue
                        </span>
                        <span className="font-semibold text-white">
                            {formatPesoExact(row.revenue || 0)}
                        </span>
                    </div>
                )}
                <div className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <span
                            className="h-2 w-2 rounded-sm bg-emerald-500"
                            aria-hidden="true"
                        />
                        Completed Jobs
                    </span>
                    <span className="font-semibold text-white">
                        {row.jobs || 0}{' '}
                        {(row.jobs || 0) === 1 ? 'job' : 'jobs'}
                    </span>
                </div>
            </div>
        </div>
    );
}

export default function RevenueVolumeChart({
    series = [],
    hasRealData = false,
    isAdmin = false,
}) {
    const rawId = useId();
    const gradId = `rev-area-${rawId.replace(/:/g, '')}`;

    const useFallback = !hasRealData || !Array.isArray(series) || series.length === 0;
    const chartData = useMemo(
        () =>
            (useFallback ? FALLBACK_REVENUE_VOLUME_7D : series).map((d) => ({
                ...d,
                revenue: isAdmin ? Number(d.revenue || 0) : 0,
                jobs: Number(d.jobs || 0),
            })),
        [useFallback, series, isAdmin],
    );

    const total7dRev = useMemo(
        () => chartData.reduce((sum, d) => sum + d.revenue, 0),
        [chartData],
    );
    const total7dJobs = useMemo(
        () => chartData.reduce((sum, d) => sum + d.jobs, 0),
        [chartData],
    );

    return (
        <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
            {/* Header */}
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            7-Day Revenue vs. Job Volume
                        </h3>
                        {useFallback && (
                            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                                Sample trend
                            </span>
                        )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {isAdmin
                            ? `${formatPeso(total7dRev)} collected · ${total7dJobs} jobs completed`
                            : `${total7dJobs} print ${total7dJobs === 1 ? 'job' : 'jobs'} completed over last 7 days`}
                    </p>
                </div>

                {/* Inline Legend */}
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {isAdmin && (
                        <span className="inline-flex items-center gap-1.5">
                            <span
                                className="h-2 w-2 rounded-full bg-blue-600"
                                aria-hidden="true"
                            />
                            Revenue (₱)
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                        <span
                            className="h-2 w-2 rounded-sm bg-emerald-500"
                            aria-hidden="true"
                        />
                        Completed Jobs
                    </span>
                </div>
            </div>

            {/* Combo Chart */}
            <div className="h-[248px] w-full">
                <ResponsiveContainer width="100%" height={248} minWidth={0}>
                    <ComposedChart
                        data={chartData}
                        margin={{
                            top: 8,
                            right: 6,
                            left: isAdmin ? -6 : -14,
                            bottom: 0,
                        }}
                    >
                        <defs>
                            <linearGradient
                                id={gradId}
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                            >
                                <stop
                                    offset="0%"
                                    stopColor="#2563eb"
                                    stopOpacity="0.24"
                                />
                                <stop
                                    offset="100%"
                                    stopColor="#2563eb"
                                    stopOpacity="0.01"
                                />
                            </linearGradient>
                        </defs>
                        <CartesianGrid
                            vertical={false}
                            strokeDasharray="3 3"
                            stroke="#94a3b8"
                            strokeOpacity={0.22}
                        />
                        <XAxis
                            dataKey="label"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: '#94a3b8' }}
                            dy={6}
                        />
                        {isAdmin && (
                            <YAxis
                                yAxisId="revenue"
                                axisLine={false}
                                tickLine={false}
                                width={54}
                                tick={{ fontSize: 11, fill: '#94a3b8' }}
                                tickFormatter={(val) => formatPeso(val, true)}
                            />
                        )}
                        <YAxis
                            yAxisId="jobs"
                            orientation={isAdmin ? 'right' : 'left'}
                            allowDecimals={false}
                            axisLine={false}
                            tickLine={false}
                            width={34}
                            tick={{ fontSize: 11, fill: '#94a3b8' }}
                        />
                        <Tooltip
                            cursor={{
                                stroke: '#94a3b8',
                                strokeWidth: 1,
                                strokeDasharray: '4 4',
                            }}
                            content={
                                <CustomRevenueVolumeTooltip isAdmin={isAdmin} />
                            }
                        />
                        <Bar
                            yAxisId="jobs"
                            dataKey="jobs"
                            name="Completed Jobs"
                            barSize={18}
                            radius={[5, 5, 0, 0]}
                            fill="#10b981"
                            fillOpacity={0.38}
                            activeBar={{ fill: '#10b981', fillOpacity: 0.85 }}
                            isAnimationActive={false}
                        />
                        {isAdmin && (
                            <Area
                                yAxisId="revenue"
                                type="monotone"
                                dataKey="revenue"
                                name="Revenue"
                                stroke="#2563eb"
                                strokeWidth={2.25}
                                fill={`url(#${gradId})`}
                                activeDot={{
                                    r: 5,
                                    fill: '#2563eb',
                                    stroke: '#ffffff',
                                    strokeWidth: 2,
                                }}
                                isAnimationActive={false}
                            />
                        )}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
