import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  CreditCard, ExternalLink, AlertTriangle, CheckCircle2, Info, ShieldCheck,
} from 'lucide-react';
import { useBilling } from '../hooks/useBilling';
import { useAuth }    from '../hooks/useAuth';
import DashboardLayout from '../components/common/DashboardLayout';
import { BillingSkeleton } from '../components/common/Skeletons';
import PlanCard         from '../components/billing/PlanCard';
import UsageBar         from '../components/billing/UsageBar';
import type { PlanKey } from '../types/billing.types';

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  active:    { label: 'Active',    color: '#15803d', bg: '#f0fdf4' },
  trialing:  { label: 'Trial',     color: '#0e7490', bg: '#ecfeff' },
  past_due:  { label: 'Past Due',  color: '#b45309', bg: '#fffbeb' },
  canceled:  { label: 'Canceled',  color: '#b91c1c', bg: '#fef2f2' },
  unpaid:    { label: 'Unpaid',    color: '#b91c1c', bg: '#fef2f2' },
  incomplete:{ label: 'Incomplete',color: '#475569', bg: '#f1f5f9' },
};

const Billing = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    plans, subscription, isLoading, isProcessing, error,
    fetchBillingData, checkoutPlan, openPortal, cancelSubscription, clearError,
  } = useBilling();

  const isAdmin = user?.role === 'admin';

  useEffect(() => { fetchBillingData(); }, []);

  // Handle redirect back from real Stripe checkout
  useEffect(() => {
    const status = searchParams.get('checkout');
    if (status === 'success') {
      toast.success('Subscription activated!');
      fetchBillingData();
      setSearchParams({});
    } else if (status === 'cancelled') {
      toast('Checkout cancelled', { icon: 'ℹ️' });
      setSearchParams({});
    }
  }, [searchParams]);

  useEffect(() => {
    if (error) { toast.error(error); clearError(); }
  }, [error]);

  const handleSelectPlan = async (plan: PlanKey) => {
    if (plan === 'free') {
      if (!confirm('Downgrade to the Free plan? You will lose access to Pro/Enterprise features immediately.')) return;
      const result = await cancelSubscription();
      if (result.meta.requestStatus === 'fulfilled') {
        toast.success('Downgraded to Free plan');
        fetchBillingData();
      }
      return;
    }

    const result = await checkoutPlan(plan);
    if (result.meta.requestStatus === 'fulfilled') {
      const payload = result.payload as { url: string | null; mock: boolean };
      if (payload.mock) {
        toast.success(`Upgraded to ${plan.charAt(0).toUpperCase() + plan.slice(1)} (mock checkout — no real payment)`);
        fetchBillingData();
      } else if (payload.url) {
        window.location.href = payload.url;
      }
    }
  };

  const handlePortal = async () => {
    const result = await openPortal();
    if (result.meta.requestStatus === 'fulfilled') {
      const payload = result.payload as { url: string | null; mock: boolean };
      if (payload.mock) {
        toast('Billing portal is unavailable in mock mode — connect a real Stripe key to enable it.', { icon: 'ℹ️' });
      } else if (payload.url) {
        window.location.href = payload.url;
      }
    }
  };

  const handleCancel = async () => {
    if (!confirm('Cancel your subscription? You will be downgraded to the Free plan.')) return;
    const result = await cancelSubscription();
    if (result.meta.requestStatus === 'fulfilled') {
      toast.success('Subscription cancelled');
    }
  };

  if (isLoading && !subscription) {
    return (
      <DashboardLayout title="Billing" subtitle="Subscription, usage, and plans">
        <BillingSkeleton />
      </DashboardLayout>
    );
  }

  const statusMeta = subscription ? (STATUS_META[subscription.status] ?? STATUS_META.incomplete) : null;

  return (
    <DashboardLayout title="Billing" subtitle="Subscription, usage, and plans">
      <div className="max-w-5xl mx-auto space-y-8">

        {/* Mock mode banner */}
        {subscription?.isMockMode && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-3 p-4 bg-cyan-50 border border-cyan-200 rounded-xl"
          >
            <Info className="w-5 h-5 text-cyan-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-cyan-900 text-sm font-medium">Mock billing mode</p>
              <p className="text-cyan-700 text-xs mt-0.5">
                No live Stripe key is configured — plan changes apply instantly without real payment.
                Add real keys to <code className="font-mono text-cyan-800">server/.env</code> to enable live checkout.
              </p>
            </div>
          </motion.div>
        )}

        {/* Current plan summary */}
        {subscription && (
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ ease: [0.22, 1, 0.36, 1], duration: 0.5 }}
            className="card shadow-soft p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                  <span className="text-[13px] uppercase tracking-[0.06em] text-gray-500 font-semibold">Current Plan</span>
                </div>
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-bold text-gray-900 capitalize tracking-tight">
                    {subscription.plan}
                  </h2>
                  {statusMeta && (
                    <span
                      className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold"
                      style={{ color: statusMeta.color, backgroundColor: statusMeta.bg }}
                    >
                      {statusMeta.label}
                    </span>
                  )}
                </div>
                {subscription.cancelAtPeriodEnd && (
                  <p className="flex items-center gap-1.5 text-amber-600 text-xs mt-2">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Cancels at the end of the current billing period
                  </p>
                )}
                {subscription.trialEndsAt && subscription.status === 'trialing' && (
                  <p className="text-gray-400 text-xs mt-2">
                    Trial ends {new Date(subscription.trialEndsAt).toLocaleDateString()}
                  </p>
                )}
              </div>

              {isAdmin && (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={handlePortal}
                    disabled={isProcessing}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white
                      hover:bg-gray-50 text-sm text-gray-700 shadow-soft transition-colors disabled:opacity-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Billing Portal
                  </button>
                  {subscription.plan !== 'free' && !subscription.cancelAtPeriodEnd && (
                    <button
                      onClick={handleCancel}
                      disabled={isProcessing}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-red-200
                        text-red-600 hover:bg-red-50 text-sm transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Usage bars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <UsageBar
                label="Uploads this month"
                used={subscription.usage.uploadsThisMonth}
                limit={subscription.usage.uploadsLimit}
              />
              <UsageBar
                label="Team members"
                used={subscription.usage.memberCount}
                limit={subscription.usage.membersLimit}
              />
            </div>
          </motion.div>
        )}

        {/* Plans grid */}
        <section>
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-[0.06em] mb-4">
            {isAdmin ? 'Choose a plan' : 'Available plans'}
          </h2>

          {!isAdmin && (
            <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl mb-5">
              <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-amber-800 text-sm">
                Only workspace <strong>Admins</strong> can change plans or manage billing.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans.map((plan, i) => (
              <PlanCard
                key={plan.key}
                plan={plan}
                index={i}
                isCurrent={subscription?.plan === plan.key}
                isPopular={plan.key === 'pro'}
                isProcessing={isProcessing || !isAdmin}
                onSelect={isAdmin ? handleSelectPlan : () => {}}
              />
            ))}
          </div>
        </section>

        {/* Trust footer */}
        <div className="flex items-center justify-center gap-2 text-gray-400 text-xs pt-2">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {subscription?.isMockMode
            ? 'Cancel anytime · Demo mode — no real payment is processed · No hidden fees'
            : 'Cancel anytime · Secure payments via Stripe · No hidden fees'}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Billing;
