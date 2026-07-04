// Shared palette + tooltip styling for all Recharts components (light theme).

export const CHART_COLORS = ['#4F46E5', '#6366F1', '#0891B2', '#16A34A', '#F59E0B', '#DC2626', '#DB2777', '#0D9488'];

export const GRID_COLOR = '#EEF1F5';
export const AXIS_COLOR = '#9CA3AF';

export const tooltipStyle = {
  backgroundColor: '#FFFFFF',
  border:          '1px solid #E5E7EB',
  borderRadius:    '12px',
  color:           '#111827',
  fontSize:        '13px',
  boxShadow:       '0 8px 24px -6px rgba(16,24,40,0.12)',
  padding:         '8px 12px',
};

export const tooltipItemStyle = { color: '#111827' };
export const tooltipLabelStyle = { color: '#6B7280', marginBottom: '4px', fontWeight: 500 };

export const formatValue = (v: number): string => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000)     return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)         return `${(v / 1_000).toFixed(1)}K`;
  return v % 1 === 0 ? v.toString() : v.toFixed(2);
};

export const formatAxisValue = (v: number | string): string => {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  if (isNaN(n)) return String(v);
  return formatValue(n);
};
