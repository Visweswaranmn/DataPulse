import {
  Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Area, ComposedChart, ReferenceLine,
} from 'recharts';
import { GRID_COLOR, AXIS_COLOR, formatAxisValue, formatValue } from './chartTheme';

interface TooltipPayload { value: number; name: string; color: string }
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
      <p style={{ color: '#6B7280', fontSize: 11, marginBottom: 6, fontWeight: 600 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color, fontSize: 13, fontWeight: 700 }}>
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
  color?:  string;
  height?: number;
}

const LineChart = ({ data, xKey = 'name', yKey = 'value', color = '#4F46E5', height = 300 }: Props) => {
  const values = data.map(d => Number(d[yKey]) || 0);
  const avg    = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const gradId = `lineArea_${color.replace('#', '')}`;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 16, right: 12, left: -8, bottom: 8 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={color} stopOpacity={0.2} />
            <stop offset="80%"  stopColor={color} stopOpacity={0.04} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
        <XAxis
          dataKey={xKey}
          tick={{ fill: AXIS_COLOR, fontSize: 11, fontWeight: 500 }}
          tickLine={false}
          axisLine={{ stroke: GRID_COLOR }}
          tickFormatter={(v: string) => typeof v === 'string' && v.length > 10 ? `${v.slice(0, 10)}…` : v}
        />
        <YAxis
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={formatAxisValue}
          width={52}
        />
        <Tooltip content={<CustomTooltip />} />
        {avg > 0 && (
          <ReferenceLine
            y={avg}
            stroke={color}
            strokeDasharray="4 4"
            strokeOpacity={0.35}
            strokeWidth={1.5}
            label={{ value: `Avg: ${formatValue(avg)}`, position: 'right', fontSize: 10, fill: AXIS_COLOR }}
          />
        )}
        <Area
          type="monotone"
          dataKey={yKey}
          stroke="none"
          fill={`url(#${gradId})`}
          isAnimationActive
          animationDuration={900}
          animationEasing="ease-out"
        />
        <Line
          type="monotone"
          dataKey={yKey}
          stroke={color}
          strokeWidth={2.5}
          dot={{ r: 3.5, fill: color, strokeWidth: 2, stroke: '#fff' }}
          activeDot={{ r: 6, fill: color, stroke: '#fff', strokeWidth: 2.5 }}
          isAnimationActive
          animationDuration={900}
          animationEasing="ease-out"
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
};

export default LineChart;
