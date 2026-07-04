import { useEffect } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Building2, Users, Database, FileText, Sparkles, DollarSign, RefreshCw,
} from 'lucide-react';
import { useAdmin } from '../../hooks/useAdmin';
import AdminLayout from '../../components/admin/AdminLayout';
import StatCard from '../../components/dashboard/StatCard';
import { StatCardsSkeleton, ChartSkeleton } from '../../components/common/Skeletons';
import SectionHeading from '../../components/common/SectionHeading';
import PieChart from '../../components/charts/PieChart';
import { staggerContainer, fadeUpItem } from '../../utils/motion';

const PLAN_LABELS: Record<string, string> = { free: 'Free', pro: 'Pro', enterprise: 'Enterprise' };

const AdminDashboard = () => {
  const { stats, isLoading, error, fetchStats, clearError } = useAdmin();

  useEffect(() => {
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (error) { toast.error(error); clearError(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const planData = stats
    ? Object.entries(stats.subscriptions.byPlan).map(([plan, count]) => ({ name: PLAN_LABELS[plan] ?? plan, value: count }))
    : [];

  const cards = stats ? [
    { label: 'Total Tenants', value: stats.tenants.total, icon: Building2, accent: '#4F46E5', hint: `${stats.tenants.active} active · ${stats.tenants.suspended} suspended` },
    { label: 'Total Users',   value: stats.users.total,   icon: Users,     accent: '#0891B2', hint: `${stats.users.active} active` },
    { label: 'Uploads',       value: stats.uploads.total, icon: Database,  accent: '#16A34A', hint: 'across all tenants' },
    { label: 'Reports',       value: stats.reports.total, icon: FileText,  accent: '#6366F1', hint: 'AI-generated' },
    { label: 'AI Tokens Used', value: stats.aiUsage.totalTokens, icon: Sparkles, accent: '#F59E0B', hint: `${stats.aiUsage.reportsWithAI} reports via Gemini` },
    { label: 'Mock MRR',      value: `$${stats.revenue.mockMRR.toLocaleString()}`, icon: DollarSign, accent: '#DC2626', hint: 'Mock — pending Razorpay' },
  ] : [];

  return (
    <AdminLayout
      title="Platform Overview"
      subtitle="Cross-tenant metrics for the whole SaaS instance"
      actions={
        <button
          onClick={() => fetchStats()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold shadow-soft transition-colors"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      }
    >
      {isLoading && !stats && (
        <div className="space-y-8">
          <StatCardsSkeleton count={6} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2"><ChartSkeleton height={200} /></div>
            <ChartSkeleton height={200} />
          </div>
        </div>
      )}

      {stats && (
        <>
          <motion.div
            variants={staggerContainer()} initial="hidden" animate="visible"
            className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8"
          >
            {cards.map((c, i) => <StatCard key={c.label} {...c} index={i} />)}
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-8">
              <motion.section variants={fadeUpItem} initial="hidden" animate="visible">
                <SectionHeading icon={Building2} title="Subscriptions by Status" />
                <div className="card shadow-soft p-6 grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {Object.entries(stats.subscriptions.byStatus).map(([status, count]) => (
                    <div key={status} className="rounded-xl border border-gray-100 px-4 py-3">
                      <p className="text-xs text-gray-500 capitalize mb-1">{status.replace('_', ' ')}</p>
                      <p className="text-xl font-bold text-gray-900 tabular-nums">{count}</p>
                    </div>
                  ))}
                </div>
              </motion.section>
            </div>

            <motion.section variants={fadeUpItem} initial="hidden" animate="visible">
              <SectionHeading icon={Sparkles} title="Plan Distribution" />
              <div className="card shadow-soft p-6">
                <PieChart data={planData} height={260} />
              </div>
            </motion.section>
          </div>
        </>
      )}
    </AdminLayout>
  );
};

export default AdminDashboard;
