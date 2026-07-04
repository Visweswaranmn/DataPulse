import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, LabelList,
} from 'recharts';
import { CHART_COLORS, GRID_COLOR, AXIS_COLOR, formatValue, formatAxisValue } from './chartTheme';

interface TooltipPayload { value: number }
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
      <p style={{ color: '#111827', fontSize: 13, fontWeight: 700 }}>{formatValue(payload[0].value)}</p>
    </div>
  );
};

interface Props {
  data: Record<string, unknown>[];
}

const HorizontalBarChart = ({ data }: Props) => {
  const rows = data.slice(0, 12);

  return (
    <ResponsiveContainer width="100%" height={Math.max(220, rows.length * 42)}>
      <BarChart
        data={rows}
        layout="vertical"
        margin={{ top: 4, right: 56, left: 4, bottom: 4 }}
        barCategoryGap="28%"
      >
        <defs>
          {CHART_COLORS.map((c, i) => (
            <linearGradient key={i} id={`hbarGrad${i}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%"   stopColor={c} stopOpacity={0.7} />
              <stop offset="100%" stopColor={c} stopOpacity={1} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} horizontal={false} />
        <XAxis
          type="number"
          tick={{ fontSize: 11, fill: AXIS_COLOR, fontWeight: 500 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={formatAxisValue}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={118}
          tick={{ fontSize: 11, fill: AXIS_COLOR, fontWeight: 500 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: string) => v?.length > 16 ? `${v.slice(0, 16)}…` : v}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(99,102,241,0.04)', radius: 4 }} />
        <Bar
          dataKey="value"
          radius={[0, 6, 6, 0]}
          maxBarSize={30}
          isAnimationActive
          animationDuration={700}
          animationEasing="ease-out"
        >
          {rows.map((_, i) => (
            <Cell key={i} fill={`url(#hbarGrad${i % CHART_COLORS.length})`} />
          ))}
          <LabelList
            dataKey="value"
            position="right"
            formatter={(v: unknown) => formatValue(Number(v))}
            style={{ fontSize: 10, fill: AXIS_COLOR, fontWeight: 600 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
};

export default HorizontalBarChart;
