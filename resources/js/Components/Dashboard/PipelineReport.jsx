import CategoryBreakdownChart from './CategoryBreakdownChart';
import KpiSummaryStrip from './KpiSummaryStrip';
import PipelineMatrixCard from './PipelineMatrixCard';
import PipelineStageCard from './PipelineStageCard';
import RevenueVolumeChart from './RevenueVolumeChart';

export default function PipelineReport({ data = {}, isAdmin = false }) {
    const totalVal = data.total_value || 0;
    const openJobsCount = data.open_jobs_count || 0;
    const stages = data.stages || [];
    const clients = data.clients || [];

    return (
        <div>
            {/* Top KPI Summary Strip */}
            <KpiSummaryStrip data={data} isAdmin={isAdmin} />

            {/* Middle Row: Active Print Pipeline Matrix & By stage Donut */}
            <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                    <PipelineMatrixCard
                        clients={clients}
                        openJobsCount={openJobsCount}
                        isAdmin={isAdmin}
                    />
                </div>
                <div className="min-w-0 lg:col-span-5">
                    <PipelineStageCard
                        stages={stages}
                        totalValue={totalVal}
                        openJobsCount={openJobsCount}
                        isAdmin={isAdmin}
                    />
                </div>
            </div>

            {/* Bottom Analytics Row: 7-Day Combo Chart & Category Breakdown */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                    <RevenueVolumeChart
                        series={data.revenue_volume_7d || []}
                        hasRealData={Boolean(data.has_real_revenue_volume_7d)}
                        isAdmin={isAdmin}
                    />
                </div>
                <div className="min-w-0 lg:col-span-4">
                    <CategoryBreakdownChart
                        categories={data.category_breakdown || []}
                        hasRealData={Boolean(data.has_real_category_breakdown)}
                        isAdmin={isAdmin}
                    />
                </div>
            </div>
        </div>
    );
}
