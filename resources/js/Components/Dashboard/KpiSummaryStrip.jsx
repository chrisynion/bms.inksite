import { useId } from 'react';
import {
    PIPELINE_STAGE_COLORS,
    formatDeltaPct,
    formatPeso,
    formatTurnaround,
} from './formatters';
import {
    FALLBACK_AVG_TURNAROUND_HOURS,
    FALLBACK_KPI_DELTAS,
    FALLBACK_KPI_SPARKLINES,
} from './pipelineFallbacks';

function buildSparklineGeometry(values, width = 120, height = 36) {
    const clean = (values || []).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
    const pointsInput = clean.length >= 2 ? clean : [0, 0];

    const padX = 4;
    const padTop = 5;
    const padBottom = 4;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const min = Math.min(...pointsInput);
    const max = Math.max(...pointsInput);
    const span = max - min;

    const coords = pointsInput.map((val, idx) => {
        const x = padX + (idx / (pointsInput.length - 1)) * usableW;
        const normalized = span > 0 ? (val - min) / span : val > 0 ? 0.55 : 0.12;
        const y = padTop + usableH - normalized * usableH;
        return { x, y };
    });

    if (coords.length === 2) {
        const linePath = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)} L ${coords[1].x.toFixed(2)} ${coords[1].y.toFixed(2)}`;
        const areaPath = `${linePath} L ${coords[1].x.toFixed(2)} ${height} L ${coords[0].x.toFixed(2)} ${height} Z`;
        return { linePath, areaPath, lastPoint: coords[coords.length - 1] };
    }

    let linePath = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
    for (let i = 0; i < coords.length - 1; i++) {
        const curr = coords[i];
        const next = coords[i + 1];
        const midX = (curr.x + next.x) / 2;
        linePath += ` C ${midX.toFixed(2)} ${curr.y.toFixed(2)}, ${midX.toFixed(2)} ${next.y.toFixed(2)}, ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
    }

    const last = coords[coords.length - 1];
    const first = coords[0];
    const areaPath = `${linePath} L ${last.x.toFixed(2)} ${height} L ${first.x.toFixed(2)} ${height} Z`;

    return { linePath, areaPath, lastPoint: last };
}

function KpiSparkline({ data, color }) {
    const rawId = useId();
    const gradId = `kpi-spark-${rawId.replace(/:/g, '')}`;
    const { linePath, areaPath, lastPoint } = buildSparklineGeometry(data);

    return (
        <svg
            viewBox="0 0 120 36"
            className="h-9 w-24 shrink-0 overflow-visible"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity="0.26" />
                    <stop offset="100%" stopColor={color} stopOpacity="0.01" />
                </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
                d={linePath}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle
                cx={lastPoint.x}
                cy={lastPoint.y}
                r="2.75"
                fill={color}
                stroke="#ffffff"
                strokeWidth="1.25"
                className="dark:stroke-slate-900"
            />
        </svg>
    );
}

const BADGE_TONES = {
    emerald:
        'border-emerald-200/90 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300',
    indigo:
        'border-indigo-200/90 bg-indigo-50 text-indigo-700 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300',
    sky:
        'border-sky-200/90 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-300',
    blue:
        'border-blue-200/90 bg-blue-50 text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300',
    rose:
        'border-rose-200/90 bg-rose-50 text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300',
    amber:
        'border-amber-200/90 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300',
    slate:
        'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function hasPositiveSeries(series) {
    return Array.isArray(series) && series.some((v) => Number(v) > 0);
}

export default function KpiSummaryStrip({ data = {}, isAdmin = false }) {
    const kpis = data.kpis || {};
    const openJobsCount = data.open_jobs_count || 0;

    // 1. Active Pipeline Value
    const ap = kpis.active_pipeline || {};
    const apHasSeries = hasPositiveSeries(ap.sparkline);
    const apIsSample = openJobsCount === 0 && !apHasSeries;
    const apValueNum = Number(ap.value ?? data.total_value ?? 0);
    const apDisplayValue = isAdmin
        ? formatPeso(apValueNum, apValueNum >= 1_000_000)
        : `${openJobsCount} ${openJobsCount === 1 ? 'Job' : 'Jobs'}`;
    const apDeltaNum =
        ap.delta_pct !== null && ap.delta_pct !== undefined
            ? Number(ap.delta_pct)
            : apIsSample
              ? FALLBACK_KPI_DELTAS.active_pipeline
              : null;
    const apSparkline =
        apHasSeries || (Array.isArray(ap.sparkline) && ap.sparkline.length >= 2 && !apIsSample)
            ? ap.sparkline
            : FALLBACK_KPI_SPARKLINES.active_pipeline;

    // 2. Daily Revenue
    const dr = kpis.daily_revenue || {};
    const drHasSeries = hasPositiveSeries(dr.sparkline);
    const drValNum = Number(dr.value ?? 0);
    const completedToday = Number(dr.completed_today_count ?? 0);
    const drIsSample =
        !drHasSeries && !data.has_real_revenue_volume_7d && drValNum === 0 && completedToday === 0;
    const drDisplayValue = isAdmin
        ? formatPeso(drValNum, drValNum >= 1_000_000)
        : `${completedToday} ${completedToday === 1 ? 'Job' : 'Jobs'}`;
    const drDeltaNum =
        dr.delta_pct !== null && dr.delta_pct !== undefined
            ? Number(dr.delta_pct)
            : drIsSample
              ? FALLBACK_KPI_DELTAS.daily_revenue
              : null;
    const drSparkline =
        drHasSeries || (Array.isArray(dr.sparkline) && dr.sparkline.length >= 2 && !drIsSample)
            ? dr.sparkline
            : FALLBACK_KPI_SPARKLINES.daily_revenue;

    // 3. Avg. Turnaround Time
    const tat = kpis.avg_turnaround || {};
    const tatHasReal = Boolean(tat.has_real_data && tat.avg_hours !== null);
    const tatHours = tatHasReal ? tat.avg_hours : FALLBACK_AVG_TURNAROUND_HOURS;
    const tatDeltaNum =
        tatHasReal
            ? tat.delta_pct !== null && tat.delta_pct !== undefined
                ? Number(tat.delta_pct)
                : null
            : FALLBACK_KPI_DELTAS.avg_turnaround;
    const tatSparkline =
        tatHasReal && Array.isArray(tat.sparkline) && tat.sparkline.length >= 2
            ? tat.sparkline
            : FALLBACK_KPI_SPARKLINES.avg_turnaround;

    // 4. Overdue Jobs
    const ov = kpis.overdue_jobs || {};
    const ovCount = Number(ov.count ?? data.at_risk_count ?? 0);
    const ovValue = Number(ov.value ?? data.at_risk_value ?? 0);
    const ovHasSeries = hasPositiveSeries(ov.sparkline);
    const ovIsSample = openJobsCount === 0 && ovCount === 0 && !ovHasSeries;
    const ovDeltaNum =
        ov.delta_pct !== null && ov.delta_pct !== undefined
            ? Number(ov.delta_pct)
            : ovIsSample
              ? FALLBACK_KPI_DELTAS.overdue_jobs
              : null;
    const ovSparkline =
        ovHasSeries || (Array.isArray(ov.sparkline) && ov.sparkline.length >= 2 && !ovIsSample)
            ? ov.sparkline
            : FALLBACK_KPI_SPARKLINES.overdue_jobs;

    const cards = [
        {
            key: 'active_pipeline',
            label: isAdmin ? 'Active Pipeline Value' : 'Active Print Jobs',
            value: apDisplayValue,
            subline: isAdmin
                ? `${openJobsCount} open ${openJobsCount === 1 ? 'job' : 'jobs'}`
                : 'In active queue',
            badgeText:
                apDeltaNum !== null
                    ? `${formatDeltaPct(apDeltaNum)} vs last week`
                    : `${openJobsCount} open jobs`,
            badgeTone:
                apDeltaNum === null
                    ? 'indigo'
                    : apDeltaNum >= 0
                      ? 'emerald'
                      : 'amber',
            color: PIPELINE_STAGE_COLORS.quote,
            sparkline: apSparkline,
            isSample: apIsSample,
        },
        {
            key: 'daily_revenue',
            label: isAdmin ? 'Daily Revenue' : 'Completed Today',
            value: drDisplayValue,
            subline: isAdmin
                ? `${completedToday} ${completedToday === 1 ? 'job' : 'jobs'} completed today`
                : 'Finished print jobs',
            badgeText:
                drDeltaNum !== null
                    ? `${formatDeltaPct(drDeltaNum)} vs last week`
                    : '7-day live stream',
            badgeTone:
                drDeltaNum === null
                    ? 'slate'
                    : drDeltaNum >= 0
                      ? 'emerald'
                      : 'amber',
            color: PIPELINE_STAGE_COLORS.ready,
            sparkline: drSparkline,
            isSample: drIsSample,
        },
        {
            key: 'avg_turnaround',
            label: 'Avg. Turnaround Time',
            value: formatTurnaround(tatHours),
            subline: tatHasReal ? '30-day completion avg' : 'Target SLA benchmark',
            badgeText:
                tatDeltaNum !== null
                    ? `${formatDeltaPct(tatDeltaNum)} vs last week`
                    : '30-day avg',
            badgeTone:
                tatDeltaNum === null
                    ? 'sky'
                    : tatDeltaNum <= 0
                      ? 'emerald'
                      : 'amber',
            color: PIPELINE_STAGE_COLORS.pending,
            sparkline: tatSparkline,
            isSample: !tatHasReal,
        },
        {
            key: 'overdue_jobs',
            label: 'Overdue Jobs',
            value: `${ovCount}`,
            subline:
                ovCount > 0
                    ? isAdmin
                        ? `${formatPeso(ovValue, true)} at risk`
                        : '7d+ in active queue'
                    : 'All jobs on track',
            badgeText:
                ovDeltaNum !== null
                    ? `${formatDeltaPct(ovDeltaNum)} vs last week`
                    : ovCount > 0
                      ? `${ovCount} ${ovCount === 1 ? 'job' : 'jobs'} ≥ 7d`
                      : '0 overdue',
            badgeTone:
                ovCount > 0
                    ? ovDeltaNum !== null && ovDeltaNum < 0
                        ? 'amber'
                        : 'rose'
                    : 'emerald',
            color:
                ovCount > 0
                    ? PIPELINE_STAGE_COLORS.overdue
                    : PIPELINE_STAGE_COLORS.ready,
            sparkline: ovSparkline,
            isSample: ovIsSample,
        },
    ];

    return (
        <section
            aria-label="Pipeline key performance indicators"
            className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12"
        >
            {cards.map((card) => (
                <div
                    key={card.key}
                    className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-150 hover:border-slate-300/90 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                {card.label}
                            </p>
                        </div>
                        {card.isSample && (
                            <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                                Est.
                            </span>
                        )}
                    </div>

                    <div className="mt-2.5 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                                {card.value}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                {card.subline}
                            </p>
                        </div>
                        <KpiSparkline
                            data={card.sparkline}
                            color={card.color}
                        />
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                        <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                BADGE_TONES[card.badgeTone] || BADGE_TONES.slate
                            }`}
                        >
                            {card.badgeText}
                        </span>
                    </div>
                </div>
            ))}
        </section>
    );
}
