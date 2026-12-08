import { useMemo, useState } from 'react';
import {
    Pie,
    PieChart,
    ResponsiveContainer,
    Sector,
    Tooltip,
} from 'recharts';
import {
    PIPELINE_STAGE_COLORS,
    formatPeso,
    formatPesoExact,
} from './formatters';
import { PIPELINE_STAGE_META, PIPELINE_STAGE_ORDER } from './statusBadges';

function CustomStageTooltip({ active, payload, isAdmin }) {
    if (!active || !payload?.length) {
        return null;
    }
    const item = payload[0]?.payload;
    if (!item) {
        return null;
    }

    return (
        <div className="rounded-lg border border-slate-200/90 bg-slate-900 px-3 py-2 text-xs text-slate-100 shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <div className="flex items-center gap-2">
                <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                />
                <span className="font-semibold text-white">{item.label}</span>
                <span className="ml-auto pl-2 font-bold text-slate-200 tabular-nums">
                    {item.pct}%
                </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-4 border-t border-slate-700/80 pt-1 tabular-nums">
                <span className="font-semibold text-white">
                    {isAdmin
                        ? formatPesoExact(item.rawValue)
                        : `${item.count} ${item.count === 1 ? 'job' : 'jobs'}`}
                </span>
                <span className="text-[11px] text-slate-300">
                    {item.count} {item.count === 1 ? 'job' : 'jobs'}
                </span>
            </div>
        </div>
    );
}

export default function PipelineStageCard({
    stages = [],
    totalValue = 0,
    openJobsCount = 0,
    isAdmin = false,
}) {
    const [hoveredKey, setHoveredKey] = useState(null);

    const normalizedStages = useMemo(() => {
        const source =
            stages.length > 0
                ? stages
                : PIPELINE_STAGE_ORDER.map((key) => ({
                      key,
                      label: PIPELINE_STAGE_META[key].label,
                      value: 0,
                      count: 0,
                      pct: 0,
                  }));

        return source.map((s) => {
            const color =
                PIPELINE_STAGE_COLORS[s.key] ||
                PIPELINE_STAGE_META[s.key]?.hex ||
                '#64748b';
            const rawValue = Number(s.value || 0);
            const count = Number(s.count || 0);
            const chartValue = isAdmin ? rawValue : count;

            return {
                ...s,
                color,
                fill: color,
                rawValue,
                count,
                chartValue,
                pct: Number(s.pct || 0),
            };
        });
    }, [stages, isAdmin]);

    const activeSegments = useMemo(
        () => normalizedStages.filter((s) => s.chartValue > 0),
        [normalizedStages],
    );

    const hasChartData = activeSegments.length > 0;
    const activeStageCount = normalizedStages.filter((s) => s.count > 0).length;

    return (
        <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
            {/* Header */}
            <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        By stage
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {activeStageCount} active{' '}
                        {activeStageCount === 1 ? 'stage' : 'stages'} ·{' '}
                        {openJobsCount} {openJobsCount === 1 ? 'job' : 'jobs'}
                    </p>
                </div>
                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    OPEN
                </span>
            </div>

            {hasChartData ? (
                <>
                    {/* Multi-segment Ring Chart */}
                    <div className="relative my-1 flex h-[200px] items-center justify-center">
                        <ResponsiveContainer
                            width="100%"
                            height={200}
                            minWidth={0}
                        >
                            <PieChart>
                                <Pie
                                    data={activeSegments}
                                    dataKey="chartValue"
                                    nameKey="label"
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={62}
                                    outerRadius={84}
                                    startAngle={90}
                                    endAngle={-270}
                                    paddingAngle={
                                        activeSegments.length > 1 ? 4 : 0
                                    }
                                    cornerRadius={
                                        activeSegments.length > 1 ? 8 : 0
                                    }
                                    stroke="none"
                                    isAnimationActive={false}
                                    onMouseEnter={(_, idx) =>
                                        setHoveredKey(
                                            activeSegments[idx]?.key || null,
                                        )
                                    }
                                    onMouseLeave={() => setHoveredKey(null)}
                                    shape={(props) => {
                                        const segKey = props?.payload?.key;
                                        const isMatch =
                                            hoveredKey && segKey === hoveredKey;
                                        const isDimmed =
                                            hoveredKey && segKey !== hoveredKey;

                                        return (
                                            <Sector
                                                cx={props.cx}
                                                cy={props.cy}
                                                innerRadius={props.innerRadius}
                                                outerRadius={
                                                    isMatch
                                                        ? Number(
                                                              props.outerRadius,
                                                          ) + 3
                                                        : props.outerRadius
                                                }
                                                startAngle={props.startAngle}
                                                endAngle={props.endAngle}
                                                cornerRadius={
                                                    props.cornerRadius
                                                }
                                                fill={props.fill}
                                                fillOpacity={
                                                    isDimmed ? 0.35 : 1
                                                }
                                                stroke="none"
                                                className="cursor-pointer transition-opacity duration-150"
                                            />
                                        );
                                    }}
                                >
                                </Pie>
                                <Tooltip
                                    content={
                                        <CustomStageTooltip isAdmin={isAdmin} />
                                    }
                                />
                            </PieChart>
                        </ResponsiveContainer>

                        {/* Center Overlay */}
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                            <span className="text-2xl font-bold leading-none tracking-tight text-slate-900 tabular-nums dark:text-white">
                                {isAdmin
                                    ? formatPeso(totalValue, true)
                                    : `${openJobsCount}`}
                            </span>
                            <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                                {isAdmin ? 'PIPELINE' : 'OPEN JOBS'}
                            </span>
                        </div>
                    </div>

                    {/* Stacked Horizontal Progress Bar */}
                    <div className="mb-3.5 mt-1">
                        <div
                            className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100 p-0.5 dark:bg-slate-800"
                            role="img"
                            aria-label="Pipeline stage distribution bar"
                        >
                            {activeSegments.map((seg) => {
                                const isDimmed =
                                    hoveredKey && seg.key !== hoveredKey;
                                const widthPct = Math.max(seg.pct, 4);
                                return (
                                    <div
                                        key={seg.key}
                                        onMouseEnter={() =>
                                            setHoveredKey(seg.key)
                                        }
                                        onMouseLeave={() => setHoveredKey(null)}
                                        style={{
                                            width: `${widthPct}%`,
                                            backgroundColor: seg.color,
                                            opacity: isDimmed ? 0.35 : 1,
                                        }}
                                        title={`${seg.label}: ${seg.pct}%`}
                                        className="h-full cursor-pointer rounded-full transition-opacity duration-150"
                                    />
                                );
                            })}
                        </div>
                    </div>

                    {/* Stage Breakdown List */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {normalizedStages.map((seg) => {
                            const isEmpty = seg.pct === 0 && seg.count === 0;
                            const isHighlighted = hoveredKey === seg.key;

                            return (
                                <div
                                    key={seg.key}
                                    onMouseEnter={() =>
                                        !isEmpty && setHoveredKey(seg.key)
                                    }
                                    onMouseLeave={() => setHoveredKey(null)}
                                    className={`flex items-center justify-between rounded-md px-1.5 py-2 text-sm transition-colors duration-150 first:pt-1.5 last:pb-1 ${
                                        isEmpty
                                            ? 'opacity-50'
                                            : isHighlighted
                                              ? 'bg-slate-50 dark:bg-slate-800/60'
                                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                                    }`}
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span
                                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                            style={{
                                                backgroundColor: seg.color,
                                            }}
                                            aria-hidden="true"
                                        />
                                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                            {seg.label}
                                        </span>
                                        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                                            {seg.count}{' '}
                                            {seg.count === 1 ? 'job' : 'jobs'}
                                        </span>
                                    </div>
                                    <div className="ml-3 flex shrink-0 items-center gap-2.5 tabular-nums">
                                        {isAdmin && (
                                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                {formatPeso(seg.rawValue, true)}
                                            </span>
                                        )}
                                        <span className="w-10 text-right font-semibold text-slate-900 dark:text-slate-100">
                                            {seg.pct}%
                                        </span>
                                    </div>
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
                        No open print jobs to chart.
                    </p>
                </div>
            )}
        </div>
    );
}
