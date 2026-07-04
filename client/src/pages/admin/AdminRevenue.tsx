import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { TrendingUp, Info } from 'lucide-react';
import { useAdmin } from '../../hooks/useAdmin';
import AdminLayout from '../../components/admin/AdminLayout';
import { Skeleton } from '../../components/common/Loader';
import { ChartSkeleton, RowsSkeleton } from '../../components/common/Skeletons';
import SectionHeading from '../../components/common/SectionHeading';
import LineChart from '../../components/charts/LineChart';

const PLAN_LABELS: Record<string, string> = { free: 'Free', pro: 'Pro', enterprise: 'Enterprise' };

const AdminRevenue = () => {
  const { revenue, isLoading, error, fetchRevenue, clearError } = useAdmin();

  useEffect(() => {
    fetchRevenue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (error) { toast.error(error); clearError(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  return (
    <AdminLayout title="Revenue Analytics" subtitle="Platform-wide MRR — mock data until Razorpay is live">
      {isLoading && !revenue && (
        <div className="space-y-8">
          <div className="card shadow-card p-6 sm:p-8">
            <Skeleton className="h-3 w-24 mb-3" />
            <Skeleton className="h-10 w-40" />
          </div>
          <ChartSkeleton height={280} />
          <RowsSkeleton rows={3} />
        </div>
      )}

      {revenue && (
        <div className="space-y-8">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              Revenue figures are <strong>mock data</strong> derived from current tenant plans — there is no live
              payment provider connected yet. Real numbers will populate automatically once Razorpay is integrated.
            </p>
          </div>

          <div className="card shadow-card p-6 sm:p-8">
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm text-gray-500 font-medium">Current MRR</p>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full">
                <TrendingUp className="w-3.5 h-3.5" /> Mock
              </span>
            </div>
            <p className="text-4xl font-bold text-gray-900 tracking-tight tabular-nums">
              ${revenue.currentMRR.toLocaleString()}
            </p>
          </div>

          <section>
            <SectionHeading icon={TrendingUp} title="6-Month MRR Trend" />
            <div className="card shadow-soft p-6">
              <LineChart data={revenue.trend as unknown as Record<string, unknown>[]} xKey="month" yKey="mrr" height={300} />
            </div>
          </section>

          <section>
            <SectionHeading icon={TrendingUp} title="Revenue by Plan" />
            <div className="card shadow-soft divide-y divide-gray-100 overflow-hidden">
              {revenue.byPlan.map((p) => (
                <div key={p.plan} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{PLAN_LABELS[p.plan] ?? p.plan}</p>
                    <p className="text-xs text-gray-500">{p.tenantCount} active tenant{p.tenantCount === 1 ? '' : 's'}</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900 tabular-nums">${p.monthlyRevenue.toLocaleString()}/mo</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminRevenue;
