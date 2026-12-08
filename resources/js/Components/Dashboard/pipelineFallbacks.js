/**
 * Fallback / sample data structures for Pipeline Dashboard charts & KPI sparklines.
 *
 * These structures are used automatically ONLY when the corresponding backend
 * `reports.pipeline.*` dataset has no recorded activity yet (e.g. brand-new shop
 * or zero completed jobs in the trailing window).
 *
 * Backend binding keys in `DashboardController::buildPipelineReport`:
 *  - `reports.pipeline.kpis.active_pipeline.sparkline` & `.delta_pct`
 *  - `reports.pipeline.kpis.daily_revenue.sparkline` & `.delta_pct`
 *  - `reports.pipeline.kpis.avg_turnaround` (`.avg_hours`, `.sparkline`, `.delta_pct`, `.has_real_data`)
 *  - `reports.pipeline.kpis.overdue_jobs.sparkline` & `.delta_pct`
 *  - `reports.pipeline.revenue_volume_7d` (gated by `.has_real_revenue_volume_7d`)
 *  - `reports.pipeline.category_breakdown` (gated by `.has_real_category_breakdown`)
 */

export const FALLBACK_KPI_SPARKLINES = {
    active_pipeline: [1850, 2100, 1950, 2400, 2650, 2820, 3100],
    daily_revenue: [920, 1250, 1100, 1680, 1490, 1940, 2240],
    avg_turnaround: [49.5, 48.0, 46.8, 45.2, 44.6, 43.9, 43.2],
    overdue_jobs: [3, 3, 2, 2, 2, 1, 1],
};

export const FALLBACK_KPI_DELTAS = {
    active_pipeline: 12.4,
    daily_revenue: 8.6,
    avg_turnaround: -6.2,
    overdue_jobs: -14.3,
};

export const FALLBACK_AVG_TURNAROUND_HOURS = 43.2; // 1.8 days

export const FALLBACK_REVENUE_VOLUME_7D = [
    { label: 'Mon', full_label: 'Mon', revenue: 1450, jobs: 4 },
    { label: 'Tue', full_label: 'Tue', revenue: 1890, jobs: 6 },
    { label: 'Wed', full_label: 'Wed', revenue: 1620, jobs: 5 },
    { label: 'Thu', full_label: 'Thu', revenue: 2340, jobs: 7 },
    { label: 'Fri', full_label: 'Fri', revenue: 2780, jobs: 9 },
    { label: 'Sat', full_label: 'Sat', revenue: 2150, jobs: 6 },
    { label: 'Sun', full_label: 'Sun', revenue: 3120, jobs: 8 },
];

export const FALLBACK_CATEGORY_BREAKDOWN = [
    {
        label: 'Tarpaulin / Large Format',
        revenue: 1850,
        jobs_count: 5,
        pct: 42,
    },
    {
        label: 'Stickers / Plotter',
        revenue: 1230,
        jobs_count: 4,
        pct: 28,
    },
    {
        label: 'Laser Engraving',
        revenue: 790,
        jobs_count: 2,
        pct: 18,
    },
    {
        label: 'Web / Design',
        revenue: 530,
        jobs_count: 2,
        pct: 12,
    },
];
