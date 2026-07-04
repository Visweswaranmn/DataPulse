import {
  PieChart as RePieChart, Pie, Cell, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts';
import { CHART_COLORS, formatValue } from './chartTheme';

interface TooltipPayload { name: string; value: number; payload: Record<string, unknown> }
interface CustomTooltipProps {
  active?:  boolean;
  payload?: TooltipPayload[];
}

const CustomTooltip = ({ active, payload }: CustomTooltipProps) => {
  if (!active || !payload?.length) return null;
  const total = payload[0]?.payload?.total as number | undefined;
  const pct   = total ? Math.round((payload[0].value / total) * 100) : null;
  return (
    <div style={{
      background: '#fff', border: '1px solid #E5E7EB', borderRadius: 14,
      boxShadow: '0 8px 24px -6px rgba(16,24,40,0.14)', padding: '10px 14px',
    }}>
      <p style={{ color: '#6B7280', fontSize: 11, marginBottom: 4, fontWeight: 600 }}>
        {payload[0].name}
      </p>
      <p style={{ color: '#111827', fontSize: 14, fontWeight: 800 }}>
        {formatValue(payload[0].value)}
        {pct !== null && (
          <span style={{ fontSize: 11, color: '#6B7280', fontWeight: 500, marginLeft: 6 }}>
            ({pct}%)
          </span>
        )}
      </p>
    </div>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderLegend = (props: any) => {
  const payload = (props?.payload as { value: string; color: string }[] | undefined) ?? [];
  return (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-3">
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: entry.color }} />
          <span className="text-[11px] text-gray-500 font-medium">{entry.value}</span>
        </div>
      ))}
    </div>
  );
};

interface Props {
  data:      Record<string, unknown>[];
  nameKey?:  string;
  valueKey?: string;
  height?:   number;
}

const PieChart = ({ data, nameKey = 'name', valueKey = 'value', height = 300 }: Props) => {
  const total = data.reduce((s, d) => s + (Number(d[valueKey]) || 0), 0);
  const enriched = data.map(d => ({ ...d, total }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <RePieChart>
        <defs>
          {CHART_COLORS.map((c, i) => (
            <radialGradient key={i} id={`pieGrad${i}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%"   stopColor={c} stopOpacity={0.9} />
              <stop offset="100%" stopColor={c} stopOpacity={1} />
            </radialGradient>
          ))}
        </defs>
        <Pie
          data={enriched}
          dataKey={valueKey}
          nameKey={nameKey}
          cx="50%"
          cy="48%"
          innerRadius={58}
          outerRadius={95}
          paddingAngle={3}
          stroke="none"
          isAnimationActive
          animationBegin={100}
          animationDuration={900}
          animationEasing="ease-out"
        >
          {enriched.map((_, i) => (
            <Cell
              key={i}
              fill={`url(#pieGrad${i % CHART_COLORS.length})`}
              stroke="white"
              strokeWidth={2}
            />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend content={renderLegend} />
      </RePieChart>
    </ResponsiveContainer>
  );
};

export default PieChart;
