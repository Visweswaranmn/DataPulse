import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle, AlertCircle, AlertOctagon,
  Info, Lightbulb, Eye,
} from 'lucide-react';
import type { Anomaly, AnomalySeverity } from '../../types/analytics.types';
import { fadeUpItem } from '../../utils/motion';

const SEVERITY_META: Record<AnomalySeverity, {
  Icon:   typeof AlertTriangle;
  color:  string;
  bg:     string;
  border: string;
  label:  string;
  priority: string;
  priorityBg: string;
}> = {
  low: {
    Icon:       AlertCircle,
    color:      '#0891B2',
    bg:         '#ECFEFF',
    border:     '#A5F3FC',
    label:      'Low Severity',
    priority:   'Low',
    priorityBg: '#ECFEFF',
  },
  medium: {
    Icon:       AlertTriangle,
    color:      '#D97706',
    bg:         '#FFFBEB',
    border:     '#FDE68A',
    label:      'Medium Severity',
    priority:   'Medium',
    priorityBg: '#FFFBEB',
  },
  high: {
    Icon:       AlertOctagon,
    color:      '#DC2626',
    bg:         '#FEF2F2',
    border:     '#FECACA',
    label:      'High Severity',
    priority:   'High',
    priorityBg: '#FEF2F2',
  },
};

// Generate a contextual recommendation from the anomaly data
const buildRecommendation = (anomaly: Anomaly): string => {
  const col = anomaly.column.toLowerCase();
  const sev = anomaly.severity;

  if (col.includes('discount'))
    return sev === 'high'
      ? 'Cap discounts at the expected threshold — escalate to pricing team for immediate review.'
      : 'Review discount approval process to prevent recurrence.';
  if (col.includes('revenue') || col.includes('sales') || col.includes('amount'))
    return 'Cross-check this transaction against source records. Flag for finance audit if confirmed.';
  if (col.includes('profit') || col.includes('margin'))
    return 'Investigate cost drivers for this entry. Negative margin may indicate data-entry error or pricing issue.';
  if (col.includes('price') || col.includes('rate'))
    return 'Validate pricing against the approved price list. Update if catalog error is confirmed.';
  if (col.includes('quantity') || col.includes('qty') || col.includes('units'))
    return 'Verify inventory records match this quantity. Large deviations may indicate a fulfillment issue.';

  return sev === 'high'
    ? 'Immediate review recommended — this deviation is statistically significant.'
    : 'Monitor this pattern over the next reporting period for further deviation.';
};

const AnomalyAlert = ({ anomaly }: { anomaly: Anomaly; index?: number }) => {
  const meta = SEVERITY_META[anomaly.severity] ?? SEVERITY_META.medium;
  const { Icon } = meta;
  const recommendation = buildRecommendation(anomaly);

  return (
    <motion.div
      variants={fadeUpItem}
      whileHover={{ x: 2 }}
      className="bg-white rounded-2xl border overflow-hidden transition-shadow hover:shadow-md"
      style={{ borderColor: meta.border }}
    >
      {/* Severity stripe */}
      <div className="h-1" style={{ background: meta.color }} />

      <div className="p-5">
        {/* Header */}
        <div className="flex items-start gap-3.5 mb-4">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: meta.bg }}
          >
            <Icon className="w-5 h-5" style={{ color: meta.color }} strokeWidth={2} />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h4 className="text-gray-900 font-bold text-sm leading-tight">{anomaly.column}</h4>
              <span
                className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border"
                style={{ color: meta.color, backgroundColor: meta.bg, borderColor: meta.border }}
              >
                {meta.label}
              </span>
            </div>
            <p className="text-gray-600 text-[13px] leading-relaxed">{anomaly.description}</p>
          </div>
        </div>

        {/* Data grid */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="rounded-xl p-3" style={{ backgroundColor: meta.bg }}>
            <p className="text-[10px] font-bold uppercase tracking-wide mb-1" style={{ color: meta.color }}>
              Detected Value
            </p>
            <p className="text-gray-900 font-bold text-sm tabular-nums">{anomaly.value}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mb-1">
              Expected Range
            </p>
            <p className="text-gray-700 font-bold text-sm tabular-nums">{anomaly.expected}</p>
          </div>
        </div>

        {/* Priority row */}
        <div className="flex items-center gap-2 mb-3">
          <Eye className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-[11px] text-gray-500 font-medium">Priority:</span>
          <span
            className="text-[11px] font-bold px-2 py-0.5 rounded"
            style={{ color: meta.color, backgroundColor: meta.priorityBg }}
          >
            {meta.priority}
          </span>
          {anomaly.rowIndex !== undefined && (
            <>
              <span className="text-gray-200 mx-1">·</span>
              <span className="text-[11px] text-gray-400">Row {anomaly.rowIndex + 1}</span>
            </>
          )}
        </div>

        {/* Recommendation */}
        <div className="flex items-start gap-2 rounded-xl bg-gray-50 border border-gray-100 p-3">
          <Lightbulb className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-amber-600 mb-0.5">Recommendation</p>
            <p className="text-gray-600 text-[12px] leading-relaxed">{recommendation}</p>
          </div>
        </div>

        {/* Info footer */}
        <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-gray-100">
          <Info className="w-3 h-3 text-gray-300" />
          <p className="text-[10px] text-gray-400">
            Detected via statistical z-score analysis · Deviation threshold: 3σ
          </p>
        </div>
      </div>
    </motion.div>
  );
};

export default memo(AnomalyAlert);
