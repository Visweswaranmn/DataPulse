import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  TrendingUp, TrendingDown, Minus,
  DollarSign, ShoppingCart, Percent, Package,
  Tag, MapPin, User, BarChart3, Zap, Award,
  Activity, Target, ArrowUpRight, ArrowDownRight,
  Repeat, UserMinus, LineChart, Gem,
} from 'lucide-react';
import type { Kpi } from '../../types/analytics.types';

// ── Icon mapping by label keyword ────────────────────────────────────
const resolveIcon = (label: string): React.ElementType => {
  const l = label.toLowerCase();
  if (l.includes('forecast')) return LineChart;
  if (l.includes('lifetime value') || l.includes('clv')) return Gem;
  if (l.includes('churn')) return UserMinus;
  if (l.includes('repeat') || l.includes('retention')) return Repeat;
  if (l.includes('basket')) return ShoppingCart;
  if (l.includes('revenue') || l.includes('sales') || l.includes('income') || l.includes('amount'))
    return DollarSign;
  if (l.includes('growth') || l.includes('change') || l.includes('trend')) return Activity;
  if (l.includes('aov') || l.includes('average order') || l.includes('order value')) return ShoppingCart;
  if (l.includes('margin') || l.includes('profit')) return Percent;
  if (l.includes('product') || l.includes('sku') || l.includes('item')) return Package;
  if (l.includes('category') || l.includes('segment') || l.includes('type')) return Tag;
  if (l.includes('region') || l.includes('location') || l.includes('area') || l.includes('zone')) return MapPin;
  if (l.includes('customer') || l.includes('client') || l.includes('buyer')) return User;
  if (l.includes('unit') || l.includes('quantity') || l.includes('count') || l.includes('volume')) return BarChart3;
  if (l.includes('target') || l.includes('goal')) return Target;
  if (l.includes('score') || l.includes('rating')) return Award;
  return Zap;
};

// ── Description by label ─────────────────────────────────────────────
const resolveDescription = (label: string): string => {
  const l = label.toLowerCase();
  if (l.includes('total revenue') || l.includes('total sales')) return 'Cumulative revenue across all records';
  if (l.includes('growth') || l.includes('change')) return 'vs. previous period';
  if (l.includes('forecast')) return 'Projected next-period revenue';
  if (l.includes('lifetime value') || l.includes('clv')) return 'Average revenue per customer';
  if (l.includes('basket')) return 'Average items per transaction';
  if (l.includes('repeat')) return 'Customers with more than one order';
  if (l.includes('retention')) return 'Share of returning customers';
  if (l.includes('churn')) return 'Share of one-time customers';
  if (l.includes('aov') || l.includes('average order')) return 'Average revenue per transaction';
  if (l.includes('margin')) return 'Net profitability ratio';
  if (l.includes('top product')) return 'Highest revenue-generating product';
  if (l.includes('top category')) return 'Leading revenue category';
  if (l.includes('top region')) return 'Best performing region';
  if (l.includes('top customer')) return 'Highest value customer';
  if (l.includes('top salespeople') || l.includes('salesperson')) return 'Best performing sales rep';
  if (l.includes('unit') || l.includes('quantity')) return 'Total units sold';
  return 'Key metric';
};

// ── Color palette ────────────────────────────────────────────────────
const PALETTE = [
  { bg: 'bg-indigo-50',  icon: 'text-indigo-600',  accent: '#6366F1', light: '#EEF2FF' },
  { bg: 'bg-cyan-50',    icon: 'text-cyan-600',    accent: '#0891B2', light: '#ECFEFF' },
  { bg: 'bg-emerald-50', icon: 'text-emerald-600', accent: '#059669', light: '#ECFDF5' },
  { bg: 'bg-violet-50',  icon: 'text-violet-600',  accent: '#7C3AED', light: '#F5F3FF' },
  { bg: 'bg-amber-50',   icon: 'text-amber-600',   accent: '#D97706', light: '#FFFBEB' },
  { bg: 'bg-rose-50',    icon: 'text-rose-600',    accent: '#E11D48', light: '#FFF1F2' },
  { bg: 'bg-sky-50',     icon: 'text-sky-600',     accent: '#0284C7', light: '#F0F9FF' },
  { bg: 'bg-teal-50',    icon: 'text-teal-600',    accent: '#0D9488', light: '#F0FDFA' },
];

interface Props { kpi: Kpi; index: number }

const KpiCard = ({ kpi, index }: Props) => {
  const Icon    = resolveIcon(kpi.label);
  const desc    = resolveDescription(kpi.label);
  const palette = PALETTE[index % PALETTE.length];
  const dir     = kpi.changeDir ?? 'neutral';

  const isUp      = dir === 'up';
  const isDown    = dir === 'down';
  const isNeutral = dir === 'neutral';

  const isTextValue = isNaN(Number(String(kpi.value).replace(/[₹$%,.KMB+-]/g, '')));
  const showTrend   = !isTextValue && (isUp || isDown);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, ease: [0.22, 1, 0.36, 1], duration: 0.4 }}
      whileHover={{ y: -3, boxShadow: '0 12px 32px -8px rgba(16,24,40,0.14)' }}
      className="relative bg-white rounded-2xl border border-gray-100 p-5 flex flex-col gap-3 cursor-default overflow-hidden group transition-shadow"
    >
      {/* Subtle top accent bar */}
      <div
        className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: palette.accent }}
      />

      {/* Header row */}
      <div className="flex items-start justify-between">
        <div className={`w-10 h-10 rounded-xl ${palette.bg} flex items-center justify-center shrink-0`}>
          <Icon className={`w-5 h-5 ${palette.icon}`} strokeWidth={1.75} />
        </div>

        {/* Trend badge */}
        {showTrend && (
          <span
            className="flex items-center gap-0.5 text-[11px] font-bold px-2 py-1 rounded-lg"
            style={{
              color:      isUp ? '#059669' : '#DC2626',
              background: isUp ? '#ECFDF5' : '#FEF2F2',
            }}
          >
            {isUp
              ? <ArrowUpRight className="w-3 h-3" />
              : <ArrowDownRight className="w-3 h-3" />}
            {String(kpi.value).includes('%') ? kpi.value : `${kpi.changeDir === 'up' ? '+' : ''}${kpi.value}`}
          </span>
        )}
        {isNeutral && !isTextValue && (
          <Minus className="w-3.5 h-3.5 text-gray-300" />
        )}
      </div>

      {/* Value */}
      <div>
        <p
          className="text-2xl font-extrabold tracking-tight leading-none"
          style={{ color: isTextValue ? '#1E293B' : palette.accent }}
        >
          {kpi.value}
        </p>
        {kpi.unit && (
          <p className="text-[11px] text-gray-400 mt-0.5 font-medium">{kpi.unit}</p>
        )}
      </div>

      {/* Label + description */}
      <div>
        <p className="text-[13px] font-semibold text-gray-700 leading-tight">{kpi.label}</p>
        <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">{desc}</p>
      </div>

      {/* Trend direction text */}
      {(isUp || isDown) && (
        <div
          className="flex items-center gap-1 text-[11px] font-medium"
          style={{ color: isUp ? '#059669' : '#DC2626' }}
        >
          {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          <span>{isUp ? 'Trending up' : 'Trending down'} vs. previous period</span>
        </div>
      )}

      {/* Bottom accent line */}
      <div
        className="absolute bottom-0 left-5 right-5 h-px opacity-20"
        style={{ background: palette.accent }}
      />
    </motion.div>
  );
};

export default memo(KpiCard);
