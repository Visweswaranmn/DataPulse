import { memo } from 'react';
import { motion } from 'framer-motion';
import {
  FileText, Sparkles, ArrowRight, CheckCircle2,
  GripVertical, EyeOff,
  type LucideIcon,
} from 'lucide-react';
import StatCard      from '../StatCard';
import InsightCard   from '../InsightCard';
import AnomalyAlert  from '../AnomalyAlert';
import ChartRenderer from '../../charts/ChartRenderer';
import { staggerContainer } from '../../../utils/motion';
import { WIDGET_META } from './widgetMeta';
import type { WidgetType } from '../../../types/dashboardConfig.types';
import type { Report, ReportSummary } from '../../../types/analytics.types';

// ── Rendering context — the data every widget might need ──────────────

export interface DashboardWidgetContext {
  stats:         { label: string; value: string | number; icon: LucideIcon; accent: string; hint: string }[];
  statsLoading:  boolean;
  report:        Report | null;
  reports:       ReportSummary[];
  onSelectReport: (report: ReportSummary) => void;
  onUpload:      () => void;
}

// Each widget is memoized — paired with Dashboard.tsx's now-useMemo'd
// widgetCtx, this means a widget only re-renders when the specific slice of
// data it actually reads changes, not on every parent render (e.g. drag/edit
// UI state toggling no longer re-renders the chart/insight lists).

const StatsWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) => (
  <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 h-full">
    {ctx.stats.map((s, i) => <StatCard key={s.label} {...s} index={i} />)}
  </div>
);
export const StatsWidget = memo(StatsWidgetBase);

const SummaryWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) =>
  ctx.report ? (
    <div className="h-full overflow-y-auto">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="w-4 h-4 text-indigo-600" />
        <span className="text-[13px] uppercase tracking-[0.06em] text-indigo-600 font-semibold">Latest Analysis</span>
      </div>
      <h2 className="text-lg font-semibold text-gray-900 mb-2 tracking-tight">{ctx.report.title}</h2>
      <p className="text-gray-600 text-sm leading-relaxed">{ctx.report.summary}</p>
    </div>
  ) : (
    <p className="text-gray-400 text-sm">No report analyzed yet.</p>
  );
export const SummaryWidget = memo(SummaryWidgetBase);

const ChartsWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) =>
  ctx.report?.charts?.length ? (
    <div className="h-full overflow-y-auto grid grid-cols-1 gap-4 pr-1">
      {ctx.report.charts.slice(0, 2).map((c, i) => <ChartRenderer key={i} chart={c} index={i} />)}
    </div>
  ) : (
    <p className="text-gray-400 text-sm">No charts available yet.</p>
  );
export const ChartsWidget = memo(ChartsWidgetBase);

const InsightsWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) =>
  ctx.report?.insights?.length ? (
    <motion.div
      variants={staggerContainer()} initial="hidden" animate="visible"
      className="h-full overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 pr-1"
    >
      {ctx.report.insights.map((ins, i) => <InsightCard key={i} insight={ins} index={i} />)}
    </motion.div>
  ) : (
    <p className="text-gray-400 text-sm">No insights yet.</p>
  );
export const InsightsWidget = memo(InsightsWidgetBase);

const RecentReportsWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) => (
  <div className="h-full overflow-y-auto -mx-1">
    {ctx.reports.length === 0 ? (
      <p className="text-gray-400 text-sm px-1">No reports yet.</p>
    ) : (
      <div className="divide-y divide-gray-100">
        {ctx.reports.slice(0, 8).map((r) => (
          <button
            key={r._id}
            onClick={() => ctx.onSelectReport(r)}
            className="w-full text-left px-1 py-3 hover:bg-gray-50 transition-colors flex items-center gap-3 rounded-lg"
          >
            <span className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-indigo-600" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900 truncate">{r.title}</span>
              <span className="block text-xs text-gray-400">{new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-gray-300 shrink-0" />
          </button>
        ))}
      </div>
    )}
  </div>
);
export const RecentReportsWidget = memo(RecentReportsWidgetBase);

const AnomaliesWidgetBase = ({ ctx }: { ctx: DashboardWidgetContext }) =>
  ctx.report && ctx.report.anomalies?.length > 0 ? (
    <motion.div
      variants={staggerContainer(0.05)} initial="hidden" animate="visible"
      className="h-full overflow-y-auto space-y-3 pr-1"
    >
      {ctx.report.anomalies.map((a, i) => <AnomalyAlert key={i} anomaly={a} index={i} />)}
    </motion.div>
  ) : (
    <div className="h-full flex items-center gap-2 text-sm text-gray-500">
      <CheckCircle2 className="w-4 h-4 text-green-600" /> No anomalies detected
    </div>
  );
export const AnomaliesWidget = memo(AnomaliesWidgetBase);

// ── Card shell every grid item is wrapped in ───────────────────────

interface WidgetCardProps {
  type:     WidgetType;
  editing:  boolean;
  onHide:   () => void;
  children: React.ReactNode;
}

export const WidgetCard = ({ type, editing, onHide, children }: WidgetCardProps) => {
  const meta = WIDGET_META[type];
  const Icon = meta.icon;
  return (
    <div className="card shadow-soft h-full flex flex-col overflow-hidden">
      <div
        className={`flex items-center gap-2 px-4 py-3 border-b border-gray-100 shrink-0 ${editing ? 'widget-drag-handle select-none' : ''}`}
      >
        {editing && <GripVertical className="w-4 h-4 text-gray-300 shrink-0" />}
        <Icon className="w-4 h-4 text-indigo-500 shrink-0" />
        <span className="text-sm font-semibold text-gray-800 truncate flex-1">{meta.title}</span>
        {editing && (
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onHide}
            aria-label={`Hide ${meta.title}`}
            title="Hide widget"
            className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="flex-1 min-h-0 p-4">{children}</div>
    </div>
  );
};
