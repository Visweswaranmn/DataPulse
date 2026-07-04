import {
  BarChart as ReBarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, LabelList,
} from 'recharts';
import {
  CHART_COLORS, GRID_COLOR, AXIS_COLOR,
  formatAxisValue, formatValue,
} from './chartTheme';

interface TooltipPayload { value: number; name: string }
interface CustomTooltipProps {
  active?:  boolean;
  payload?: TooltipPayload[];
  label?:   string;
}

const CustomTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#fff', border: '1px solid #E5E7EB', borderRadius: 14,
      boxShadow: '0 8px 24px -6px rgba(16,24,40,0.14)', padding: '10px 14px',
    }}>
      <p style={{ color: '#6B7280', fontSize: 11, marginBottom: 4, fontWeight: 600 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: '#111827', fontSize: 13, fontWeight: 700 }}>
          {formatValue(p.value)}
        </p>
      ))}
    </div>
  );
};

interface Props {
  data:    Record<string, unknown>[];
  xKey?:   string;
  yKey?:   string;
  height?: number;
  showLabels?: boolean;
}

const BarChart = ({ data, xKey = 'name', yKey = 'value', height = 300, showLabels = false }: Props) => (
  <ResponsiveContainer width="100%" height={height}>
    <ReBarChart data={data} margin={{ top: showLabels ? 20 : 8, right: 12, left: -8, bottom: 8 }} barCategoryGap="30%">
      <defs>
        {CHART_COLORS.map((c, i) => (
          <linearGradient key={i} id={`barGrad${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={c} stopOpacity={1} />
            <stop offset="100%" stopColor={c} stopOpacity={0.65} />
          </linearGradient>
        ))}
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
      <XAxis
        dataKey={xKey}
        tick={{ fill: AXIS_COLOR, fontSize: 11, fontWeight: 500 }}
        tickLine={false}
        axisLine={{ stroke: GRID_COLOR }}
        tickFormatter={(v: string) => typeof v === 'string' && v.length > 12 ? `${v.slice(0, 12)}…` : v}
      />
      <YAxis
        tick={{ fill: AXIS_COLOR, fontSize: 11 }}
        tickLine={false}
        axisLine={false}
        tickFormatter={formatAxisValue}
        width={52}
      />
      <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(99,102,241,0.04)', radius: 8 }} />
      <Bar dataKey={yKey} radius={[7, 7, 0, 0]} maxBarSize={52} isAnimationActive animationDuration={700} animationEasing="ease-out">
        {data.map((_, i) => (
          <Cell key={i} fill={`url(#barGrad${i % CHART_COLORS.length})`} />
        ))}
        {showLabels && (
          <LabelList
            dataKey={yKey}
            position="top"
            formatter={(v: unknown) => formatValue(Number(v))}
            style={{ fontSize: 10, fill: AXIS_COLOR, fontWeight: 600 }}
          />
        )}
      </Bar>
    </ReBarChart>
  </ResponsiveContainer>
);

export default BarChart;
