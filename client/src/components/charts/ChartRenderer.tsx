import { memo } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, PieChart as PieIcon, AlignLeft, Inbox, AlertTriangle } from 'lucide-react';
import BarChart            from './BarChart';
import LineChart           from './LineChart';
import PieChart            from './PieChart';
import HorizontalBarChart  from './HorizontalBarChart';
import ErrorBoundary       from '../common/ErrorBoundary';
import type { ChartData } from '../../types/analytics.types';

const ICONS = {
  bar:     BarChart3,
  line:    TrendingUp,
  area:    TrendingUp,
  pie:     PieIcon,
  scatter: BarChart3,
  hbar:    AlignLeft,
} as const;

// Per-chart fallback — a malformed dataset shouldn't blank the whole report.
const chartFallback = (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <AlertTriangle className="w-6 h-6 text-amber-400 mb-2" />
    <p className="text-gray-500 text-sm font-medium">This chart couldn't be rendered</p>
    <p className="text-gray-400 text-xs mt-0.5">The underlying data may be malformed.</p>
  </div>
);

const ChartRenderer = ({ chart, index = 0 }: { chart: ChartData; index?: number }) => {
  const Icon = ICONS[chart.type] ?? BarChart3;

  const renderChart = () => {
    switch (chart.type) {
      case 'line':
      case 'area':
        return <LineChart data={chart.data} />;
      case 'pie':
        return <PieChart data={chart.data} />;
      case 'hbar':
        return <HorizontalBarChart data={chart.data} />;
      case 'bar':
      case 'scatter':
      default:
        return <BarChart data={chart.data} />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.35, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="card shadow-soft p-5"
    >
      <div className="flex items-center gap-2.5 mb-5">
        <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
          <Icon className="w-4 h-4 text-indigo-600" strokeWidth={2} />
        </div>
        <h3 className="text-sm font-semibold text-gray-900 tracking-tight">{chart.title}</h3>
      </div>

      {chart.data?.length ? (
        <ErrorBoundary fallback={() => chartFallback}>
          {renderChart()}
        </ErrorBoundary>
      ) : (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="w-11 h-11 rounded-2xl bg-gray-100 flex items-center justify-center mb-3">
            <Inbox className="w-5 h-5 text-gray-400" strokeWidth={1.75} />
          </div>
          <p className="text-gray-500 text-sm font-medium">No data for this chart</p>
          <p className="text-gray-400 text-xs mt-0.5">There aren't enough records to visualize.</p>
        </div>
      )}
    </motion.div>
  );
};

// Charts are pure w.r.t their props — memoize to avoid re-renders when the
// parent report page re-renders for unrelated reasons.
export default memo(ChartRenderer);
