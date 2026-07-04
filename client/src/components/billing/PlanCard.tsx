import { motion } from 'framer-motion';
import { Check, Zap, Star, Building } from 'lucide-react';
import type { Plan, PlanKey } from '../../types/billing.types';

const PLAN_FEATURES: Record<PlanKey, string[]> = {
  free: [
    '5 uploads per month',
    'Up to 3 team members',
    'Basic AI insights',
    'CSV & Excel support',
    'Community support',
  ],
  pro: [
    '100 uploads per month',
    'Up to 25 team members',
    'Advanced AI insights & anomaly detection',
    'PDF report export',
    'Priority email support',
    'Custom chart dashboards',
  ],
  enterprise: [
    'Unlimited uploads',
    'Unlimited team members',
    'Gemini-powered deep analysis',
    'Dedicated account manager',
    'SSO & advanced security',
    'Custom integrations & SLA',
  ],
};

const PLAN_ICON: Record<PlanKey, typeof Zap> = {
  free: Zap, pro: Star, enterprise: Building,
};

interface Props {
  plan:        Plan;
  isCurrent:   boolean;
  isPopular?:  boolean;
  isProcessing: boolean;
  onSelect:    (key: PlanKey) => void;
  index:       number;
}

const PlanCard = ({ plan, isCurrent, isPopular, isProcessing, onSelect, index }: Props) => {
  const Icon     = PLAN_ICON[plan.key];
  const features = PLAN_FEATURES[plan.key];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08 }}
      whileHover={{ y: -4 }}
      className={`relative rounded-2xl p-6 flex flex-col bg-white transition-shadow ${
        isPopular
          ? 'border-2 border-indigo-500 shadow-lift'
          : 'border border-gray-200 shadow-soft hover:shadow-card'
      }`}
    >
      {isPopular && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full
          bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider shadow-soft">
          Most Popular
        </span>
      )}

      <div className="flex items-center gap-2.5 mb-1">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${isPopular ? 'bg-indigo-100' : 'bg-gray-100'}`}>
          <Icon className={`w-[18px] h-[18px] ${isPopular ? 'text-indigo-600' : 'text-gray-500'}`} strokeWidth={2} />
        </div>
        <h3 className="text-gray-900 font-bold text-lg tracking-tight">{plan.name}</h3>
      </div>

      <div className="flex items-baseline gap-1 mt-4 mb-1">
        <span className="text-3xl font-bold text-gray-900 tracking-tight">
          ${plan.priceMonthly}
        </span>
        <span className="text-gray-400 text-sm">/month</span>
      </div>
      <p className="text-gray-400 text-xs mb-6">
        {plan.uploadsPerMonth === null ? 'Unlimited' : plan.uploadsPerMonth} uploads · {plan.membersLimit === null ? 'Unlimited' : plan.membersLimit} members
      </p>

      <ul className="space-y-2.5 mb-6 flex-1">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-gray-600">
            <Check className="w-4 h-4 mt-0.5 shrink-0 text-green-600" strokeWidth={2.5} />
            {f}
          </li>
        ))}
      </ul>

      <button
        onClick={() => onSelect(plan.key)}
        disabled={isCurrent || isProcessing}
        className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors ${
          isCurrent
            ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
            : isPopular
            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-soft'
            : 'bg-white hover:bg-gray-50 text-gray-900 border border-gray-300'
        } disabled:opacity-60`}
      >
        {isCurrent
          ? 'Current Plan'
          : isProcessing
          ? 'Processing…'
          : plan.priceMonthly === 0 ? 'Downgrade to Free' : `Upgrade to ${plan.name}`}
      </button>
    </motion.div>
  );
};

export default PlanCard;
