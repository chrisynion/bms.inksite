import { Link } from '@inertiajs/react';
import DonutChartCard from './DonutChartCard';
import SummaryBanner from './SummaryBanner';
import { formatPeso } from './formatters';
import { HEALTH_CELL_STYLES } from './statusBadges';

const STAGE_COLUMNS = [
    { key: 'quote', label: 'QUOTE' },
    { key: 'pending', label: 'QUEUED' },
    { key: 'in_progress', label: 'PRINTING' },
    { key: 'ready', label: 'READY' },
];

export default function PipelineReport({ data = {}, isAdmin = false }) {
    const totalVal = data.total_value || 0;
    const weightedVal = data.weighted_value || 0;
    const atRiskVal = data.at_risk_value || 0;

    const vsPct = data.vs_last_month_pct;
    const vsPill =
        vsPct !== null && vsPct !== undefined
            ? `${vsPct >= 0 ? '+' : ''}${vsPct}% vs last month`
            : `${data.open_jobs_count || 0} open jobs`;

    const summaryItems = [
        {
            label: 'PIPELINE VALUE',
            value: isAdmin
                ? formatPeso(totalVal, true)
                : `${data.open_jobs_count || 0} Jobs`,
            pill: vsPill,
            tone: vsPct !== null && vsPct < 0 ? 'amber' : 'green',
        },
        {
            label: 'WEIGHTED',
            value: isAdmin
                ? formatPeso(weightedVal, true)
                : `${data.weighted_pct || 0}%`,
            pill: `${data.weighted_pct || 0}% of pipeline`,
            tone: 'blue',
        },
        {
            label: 'AT RISK',
            value: isAdmin
                ? formatPeso(atRiskVal, true)
                : `${data.at_risk_count || 0} Jobs`,
            pill:
                (data.at_risk_count || 0) > 0
                    ? `${data.at_risk_count} ${
                          data.at_risk_count === 1 ? 'job' : 'jobs'
                      } overdue (7d+)`
                    : 'All jobs on track',
            tone: (data.at_risk_count || 0) > 0 ? 'red' : 'green',
        },
    ];

    const stages = data.stages || [];
    const clients = data.clients || [];

    return (
        <div>
            <SummaryBanner items={summaryItems} />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left: Active Print Pipeline Matrix */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Active Print Pipeline
                        </h3>
                        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    className="h-2 w-2 rounded-full bg-emerald-500"
                                    aria-hidden="true"
                                />
                                On
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    className="h-2 w-2 rounded-full bg-amber-500"
                                    aria-hidden="true"
                                />
                                Watch
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span
                                    className="h-2 w-2 rounded-full bg-rose-500"
                                    aria-hidden="true"
                                />
                                Over
                            </span>
                        </div>
                    </div>

                    {clients.length > 0 ? (
                        <div
                            tabIndex={0}
                            role="region"
                            aria-label="Active print pipeline"
                            className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
                        >
                            <table className="w-full border-separate border-spacing-x-1.5 border-spacing-y-2">
                                <thead>
                                    <tr>
                                        <th
                                            scope="col"
                                            className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
                                        >
                                            CLIENT
                                        </th>
                                        {STAGE_COLUMNS.map((col) => (
                                            <th
                                                key={col.key}
                                                scope="col"
                                                className="px-1 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"
                                            >
                                                {col.label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {clients.map((client) => (
                                        <tr
                                            key={
                                                client.customer_id ||
                                                client.name
                                            }
                                        >
                                            <td
                                                className="max-w-[140px] truncate py-1 pr-3 text-sm font-medium text-slate-700 dark:text-slate-200"
                                                title={client.name}
                                            >
                                                {client.name}
                                            </td>
                                            {STAGE_COLUMNS.map((col) => {
                                                const cell =
                                                    client.stages?.[col.key];
                                                const hasData =
                                                    cell && cell.count > 0;
                                                const health =
                                                    cell?.health || 'on';

                                                if (!hasData) {
                                                    return (
                                                        <td
                                                            key={col.key}
                                                            className="py-0.5"
                                                        >
                                                            <div className="flex h-10 items-center justify-center rounded-lg border border-slate-200/70 bg-slate-50 text-sm font-medium text-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-600">
                                                                –
                                                            </div>
                                                        </td>
                                                    );
                                                }

                                                return (
                                                    <td
                                                        key={col.key}
                                                        className="py-0.5"
                                                    >
                                                        <div
                                                            className={`relative flex h-10 items-center justify-center rounded-lg border px-2.5 text-sm font-semibold tabular-nums transition-colors ${
                                                                HEALTH_CELL_STYLES[
                                                                    health
                                                                ] ||
                                                                HEALTH_CELL_STYLES.on
                                                            }`}
                                                            title={`${
                                                                cell.count
                                                            } ${
                                                                cell.count === 1
                                                                    ? 'job'
                                                                    : 'jobs'
                                                            } · ${formatPeso(
                                                                cell.value,
                                                            )}`}
                                                        >
                                                            {health ===
                                                                'over' && (
                                                                <span
                                                                    className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900"
                                                                    aria-label="Overdue job"
                                                                />
                                                            )}
                                                            <span>
                                                                {isAdmin
                                                                    ? formatPeso(
                                                                          cell.value,
                                                                          true,
                                                                      )
                                                                    : `${
                                                                          cell.count
                                                                      } ${
                                                                          cell.count ===
                                                                          1
                                                                              ? 'job'
                                                                              : 'jobs'
                                                                      }`}
                                                            </span>
                                                        </div>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="py-12 text-center">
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
                    )}
                </div>

                {/* Right: By stage Donut Chart */}
                <div className="lg:col-span-5">
                    <DonutChartCard
                        title="By stage"
                        badge="OPEN"
                        centerValue={
                            isAdmin
                                ? formatPeso(totalVal, true)
                                : `${data.open_jobs_count || 0}`
                        }
                        centerLabel={isAdmin ? 'PIPELINE' : 'OPEN JOBS'}
                        segments={stages.map((s) => ({
                            label: s.label,
                            value: isAdmin ? s.value : s.count,
                            pct: s.pct,
                        }))}
                        emptyText="No open print jobs to chart."
                    />
                </div>
            </div>
        </div>
    );
}
