import { motion } from 'framer-motion';
import {
  Lightbulb, TrendingUp, AlertTriangle,
  ArrowRight, Star, Zap, ShieldAlert,
} from 'lucide-react';
import type { Insight, Kpi, Anomaly } from '../../types/analytics.types';

type Priority = 'critical' | 'high' | 'medium' | 'low';

interface Rec {
  title:       string;
  description: string;
  priority:    Priority;
  icon:        React.ElementType;
}

const PRIORITY_META: Record<Priority, { label: string; color: string; bg: string; border: string }> = {
  critical: { label: 'Critical', color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
  high:     { label: 'High',     color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  medium:   { label: 'Medium',   color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE' },
  low:      { label: 'Low',      color: '#059669', bg: '#ECFDF5', border: '#6EE7B7' },
};

// Build recommendations from insights, anomalies, and KPIs
const buildRecommendations = (
  insights:  Insight[],
  anomalies: Anomaly[],
  kpis:      Kpi[],
): Rec[] => {
  const recs: Rec[] = [];

  // High-severity anomaly recs
  anomalies.filter(a => a.severity === 'high').forEach(a => {
    recs.push({
      title:       `Resolve High-Severity Issue in ${a.column}`,
      description: `Detected value "${a.value}" deviates significantly from expected "${a.expected}". Immediate review recommended to prevent data quality issues.`,
      priority:    'critical',
      icon:        ShieldAlert,
    });
  });

  // Medium anomaly recs
  anomalies.filter(a => a.severity === 'medium').forEach(a => {
    recs.push({
      title:       `Review ${a.column} Anomaly`,
      description: `Unusual value detected. Verify data entry and cross-reference with source records to confirm accuracy.`,
      priority:    'high',
      icon:        AlertTriangle,
    });
  });

  // KPI-based recs
  const growthKpi  = kpis.find(k => k.label === 'Revenue Growth');
  const marginKpi  = kpis.find(k => k.label === 'Profit Margin');
  const topCat     = kpis.find(k => k.label === 'Top Category');
  const topRegion  = kpis.find(k => k.label === 'Top Region');
  const topProduct = kpis.find(k => k.label === 'Top Product');

  if (growthKpi && growthKpi.raw < 0) {
    recs.push({
      title:       'Address Declining Revenue Trend',
      description: `Revenue dropped ${growthKpi.value} vs prior period. Investigate root cause — consider pricing adjustments, product refresh, or increased marketing spend.`,
      priority:    'critical',
      icon:        TrendingUp,
    });
  } else if (growthKpi && growthKpi.raw > 10) {
    recs.push({
      title:       'Scale High-Growth Segments',
      description: `Revenue is growing at ${growthKpi.value}. Double down on top-performing categories and regions to compound this momentum.`,
      priority:    'medium',
      icon:        TrendingUp,
    });
  }

  if (marginKpi && marginKpi.raw < 10) {
    recs.push({
      title:       'Improve Profit Margins',
      description: `Profit margin of ${marginKpi.value} is below the 10% target. Review COGS, operational expenses, and pricing strategy for high-volume products.`,
      priority:    'high',
      icon:        Zap,
    });
  }

  if (topCat) {
    recs.push({
      title:       `Expand ${topCat.value} Category`,
      description: `${topCat.value} is your top revenue generator. Consider expanding product range, launching loyalty promotions, or increasing inventory depth.`,
      priority:    'medium',
      icon:        Star,
    });
  }

  if (topRegion) {
    recs.push({
      title:       `Leverage ${topRegion.value} Region Success`,
      description: `${topRegion.value} is your strongest region. Apply successful strategies from this region to underperforming markets for geographic growth.`,
      priority:    'medium',
      icon:        Lightbulb,
    });
  }

  if (topProduct) {
    recs.push({
      title:       `Upsell Around ${topProduct.value}`,
      description: `${topProduct.value} leads in revenue. Create bundled offerings or cross-sell complementary products to customers purchasing this item.`,
      priority:    'low',
      icon:        Star,
    });
  }

  // Extract recommendation-category insights
  insights
    .filter(i => i.category === 'recommendation')
    .forEach(i => {
      if (recs.some(r => r.title === i.title)) return;
      recs.push({
        title:       i.title,
        description: i.description,
        priority:    'medium',
        icon:        Lightbulb,
      });
    });

  // Fallback
  if (recs.length === 0) {
    recs.push({
      title:       'Continue Monitoring Key Metrics',
      description: 'Your data looks clean with no critical issues. Set up scheduled reports to track trends and catch anomalies early.',
      priority:    'low',
      icon:        TrendingUp,
    });
  }

  // Sort: critical → high → medium → low
  const order: Priority[] = ['critical', 'high', 'medium', 'low'];
  recs.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority));

  return recs.slice(0, 6);
};

interface Props {
  insights:  Insight[];
  anomalies: Anomaly[];
  kpis:      Kpi[];
}

const RecommendationPanel = ({ insights, anomalies, kpis }: Props) => {
  const recs = buildRecommendations(insights, anomalies, kpis);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {recs.map((rec, i) => {
        const meta   = PRIORITY_META[rec.priority];
        const RecIcon = rec.icon;

        return (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: i * 0.07, ease: [0.22, 1, 0.36, 1], duration: 0.35 }}
            whileHover={{ x: 2 }}
            className="bg-white rounded-2xl border p-5 flex gap-4 items-start hover:shadow-md transition-shadow"
            style={{ borderColor: meta.border }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
              style={{ backgroundColor: meta.bg }}
            >
              <RecIcon className="w-5 h-5" style={{ color: meta.color }} strokeWidth={1.75} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 className="text-gray-900 font-bold text-[13px] leading-snug">{rec.title}</h4>
                <span
                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0"
                  style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
                >
                  {meta.label}
                </span>
              </div>
              <p className="text-gray-500 text-[12px] leading-relaxed">{rec.description}</p>
              <button
                className="flex items-center gap-1 mt-2 text-[11px] font-semibold transition-colors"
                style={{ color: meta.color }}
              >
                Take action <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};

export default RecommendationPanel;
