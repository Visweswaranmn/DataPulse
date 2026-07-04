import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  TrendingUp, Award, AlertTriangle, FileText, Lightbulb,
  DollarSign, Users, Package, MapPin, ShieldAlert,
  Rocket, BarChart3, Target, RefreshCw, LineChart,
} from 'lucide-react';
import type { Insight, InsightCategory } from '../../types/analytics.types';
import { fadeUpItem } from '../../utils/motion';

// Extended icon mapping based on insight title keywords
const resolveIcon = (category: InsightCategory, title: string): React.ElementType => {
  const t = title.toLowerCase();
  if (t.includes('revenue') || t.includes('sales') || t.includes('income')) return DollarSign;
  if (t.includes('customer') || t.includes('client') || t.includes('buyer')) return Users;
  if (t.includes('product') || t.includes('sku') || t.includes('top performer')) return Package;
  if (t.includes('region') || t.includes('location') || t.includes('area')) return MapPin;
  if (t.includes('risk') || t.includes('anomal') || t.includes('warning')) return ShieldAlert;
  if (t.includes('growth') || t.includes('forecast') || t.includes('future')) return Rocket;
  if (t.includes('trend') || t.includes('monthly') || t.includes('time')) return LineChart;
  if (t.includes('distribution') || t.includes('category') || t.includes('segment')) return BarChart3;
  if (t.includes('target') || t.includes('goal') || t.includes('kpi')) return Target;
  if (t.includes('recommend') || t.includes('action') || t.includes('opportunit')) return Lightbulb;
  if (t.includes('profit') || t.includes('margin')) return TrendingUp;
  if (t.includes('inventory') || t.includes('stock')) return RefreshCw;

  const fallback: Record<InsightCategory, React.ElementType> = {
    trend:          TrendingUp,
    performance:    Award,
    outlier:        AlertTriangle,
    summary:        FileText,
    recommendation: Lightbulb,
  };
  return fallback[category] ?? FileText;
};

const CATEGORY_META: Record<InsightCategory, { color: string; bg: string; border: string; label: string }> = {
  trend:          { color: '#0891B2', bg: '#ECFEFF', border: '#A5F3FC', label: 'Trend' },
  performance:    { color: '#059669', bg: '#ECFDF5', border: '#6EE7B7', label: 'Performance' },
  outlier:        { color: '#D97706', bg: '#FFFBEB', border: '#FDE68A', label: 'Outlier' },
  summary:        { color: '#4F46E5', bg: '#EEF2FF', border: '#C7D2FE', label: 'Summary' },
  recommendation: { color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE', label: 'Action' },
};

const InsightCard = ({ insight, index = 0 }: { insight: Insight; index?: number }) => {
  const meta = CATEGORY_META[insight.category] ?? CATEGORY_META.summary;
  const Icon = resolveIcon(insight.category, insight.title);
  const confidencePct = Math.round((insight.confidence ?? 1) * 100);

  return (
    <motion.div
      variants={fadeUpItem}
      whileHover={{ y: -2, boxShadow: '0 10px 30px -8px rgba(16,24,40,0.12)' }}
      className="bg-white rounded-2xl border border-gray-100 p-5 flex flex-col gap-3.5 cursor-default transition-shadow group"
    >
      {/* Icon + badge row */}
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: meta.bg }}
        >
          <Icon className="w-[18px] h-[18px]" style={{ color: meta.color }} strokeWidth={1.75} />
        </div>
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border"
          style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
        >
          {meta.label}
        </span>
      </div>

      {/* Content */}
      <div className="flex-1">
        <h4 className="text-gray-900 font-bold text-sm mb-1.5 leading-snug group-hover:text-indigo-700 transition-colors">
          {insight.title}
        </h4>
        <p className="text-gray-500 text-[13px] leading-relaxed">{insight.description}</p>
      </div>

      {/* Divider */}
      <div className="h-px bg-gray-100" />

      {/* Confidence bar */}
      <div className="flex items-center gap-3">
        <span className="text-[10px] text-gray-400 font-medium uppercase tracking-wide shrink-0">
          Confidence
        </span>
        <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: meta.color }}
            initial={{ width: 0 }}
            whileInView={{ width: `${confidencePct}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: index * 0.04 }}
          />
        </div>
        <span
          className="text-[11px] tabular-nums font-bold shrink-0"
          style={{ color: meta.color }}
        >
          {confidencePct}%
        </span>
      </div>
    </motion.div>
  );
};

export default memo(InsightCard);
