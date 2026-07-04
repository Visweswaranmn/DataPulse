import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, TrendingUp, AlertTriangle, Zap } from 'lucide-react';
import type { Report } from '../../types/analytics.types';

// ── Score computation ─────────────────────────────────────────────────
const computeScore = (report: Report): number => {
  let score = 65; // base

  const kpis = report.kpis ?? [];

  const growthKpi  = kpis.find(k => k.label === 'Revenue Growth');
  const marginKpi  = kpis.find(k => k.label === 'Profit Margin');
  const anomalies  = report.anomalies?.length ?? 0;
  const insights   = report.insights?.length ?? 0;

  // Revenue growth
  if (growthKpi) {
    const g = growthKpi.raw ?? 0;
    if (g > 0)  score += 8;
    if (g > 10) score += 5;
    if (g < 0)  score -= 8;
  }

  // Profit margin
  if (marginKpi) {
    const m = marginKpi.raw ?? 0;
    if (m >= 20) score += 10;
    else if (m >= 10) score += 5;
    else if (m < 0)   score -= 10;
  }

  // Anomaly penalty
  if (anomalies === 0)      score += 8;
  else if (anomalies <= 2)  score += 3;
  else if (anomalies <= 5)  score -= 3;
  else                      score -= 8;

  // High-severity penalty
  const highSev = report.anomalies?.filter(a => a.severity === 'high').length ?? 0;
  score -= highSev * 4;

  // Insights richness bonus
  if (insights >= 5)      score += 4;
  else if (insights >= 3) score += 2;

  return Math.min(100, Math.max(0, Math.round(score)));
};

const getRating = (score: number): { label: string; color: string; bg: string; ring: string } => {
  if (score >= 85) return { label: 'Excellent',  color: '#059669', bg: '#ECFDF5', ring: '#6EE7B7' };
  if (score >= 70) return { label: 'Good',        color: '#0891B2', bg: '#ECFEFF', ring: '#67E8F9' };
  if (score >= 55) return { label: 'Fair',        color: '#D97706', bg: '#FFFBEB', ring: '#FCD34D' };
  return              { label: 'Needs Attention', color: '#DC2626', bg: '#FEF2F2', ring: '#FCA5A5' };
};

// SVG arc gauge
const ARC_R = 70;
const ARC_CX = 90;
const ARC_CY = 90;
const ARC_START_DEG = 225;
const ARC_END_DEG   = -45;

const polarToXY = (cx: number, cy: number, r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

const describeArc = (cx: number, cy: number, r: number, startDeg: number, endDeg: number, pct: number) => {
  const sweep = ((endDeg - startDeg + 360) % 360) || 360;
  const filled = (sweep * pct) / 100;
  const endAngle = startDeg + filled;

  const s = polarToXY(cx, cy, r, startDeg);
  const e = polarToXY(cx, cy, r, endAngle);
  const large = filled > 180 ? 1 : 0;

  // full track arc
  const te = polarToXY(cx, cy, r, startDeg + sweep);
  const trackArc = `M ${s.x} ${s.y} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${te.x} ${te.y}`;
  const fillArc  = filled > 0
    ? `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`
    : '';
  return { trackArc, fillArc };
};

interface Props { report: Report }

const PILLARS = [
  { label: 'Revenue Health', icon: TrendingUp },
  { label: 'Data Quality',   icon: ShieldCheck },
  { label: 'AI Insights',    icon: Zap },
  { label: 'Risk Level',     icon: AlertTriangle },
];

const BusinessHealthScore = ({ report }: Props) => {
  const score  = useMemo(() => computeScore(report), [report]);
  const rating = getRating(score);
  const { trackArc, fillArc } = describeArc(ARC_CX, ARC_CY, ARC_R, ARC_START_DEG, ARC_END_DEG, score);

  // Pillar scores
  const pillarScores = useMemo(() => {
    const anomalies  = report.anomalies?.length ?? 0;
    const insights   = report.insights?.length ?? 0;
    const kpis       = report.kpis ?? [];
    const growthKpi  = kpis.find(k => k.label === 'Revenue Growth');
    const marginKpi  = kpis.find(k => k.label === 'Profit Margin');

    const revHealth = Math.min(100, 60 + (growthKpi ? Math.min(30, (growthKpi.raw ?? 0) * 1.5) : 0) + (marginKpi && (marginKpi.raw ?? 0) > 15 ? 10 : 0));
    const dataQual  = Math.max(20, 100 - anomalies * 15);
    const aiScore   = Math.min(100, 50 + insights * 8);
    const riskScore = Math.max(10, 100 - (report.anomalies?.filter(a => a.severity === 'high').length ?? 0) * 20 - anomalies * 5);

    return [
      Math.round(revHealth),
      Math.round(dataQual),
      Math.round(aiScore),
      Math.round(riskScore),
    ];
  }, [report]);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
      <div className="flex flex-col lg:flex-row gap-8 items-center">

        {/* Gauge */}
        <div className="flex flex-col items-center shrink-0">
          <div className="relative">
            <svg width={180} height={130} viewBox="0 0 180 130">
              {/* Track */}
              <path
                d={trackArc}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth={14}
                strokeLinecap="round"
              />
              {/* Fill */}
              <motion.path
                d={fillArc}
                fill="none"
                stroke={rating.color}
                strokeWidth={14}
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              />
              {/* Center text */}
              <text
                x={ARC_CX} y={ARC_CY - 4}
                textAnchor="middle"
                className="font-extrabold"
                style={{ fill: '#111827', fontSize: 28, fontWeight: 800 }}
              >
                {score}
              </text>
              <text
                x={ARC_CX} y={ARC_CY + 16}
                textAnchor="middle"
                style={{ fill: '#9CA3AF', fontSize: 11 }}
              >
                out of 100
              </text>
            </svg>

            {/* Rating badge */}
            <div className="flex justify-center -mt-2">
              <span
                className="text-xs font-bold px-3 py-1.5 rounded-full border"
                style={{ color: rating.color, background: rating.bg, borderColor: rating.ring }}
              >
                {rating.label}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-gray-400 text-center mt-3 max-w-[160px] leading-relaxed">
            Computed from revenue growth, data quality, AI insights & risk signals
          </p>
        </div>

        {/* Pillars */}
        <div className="flex-1 grid grid-cols-2 gap-4 w-full">
          {PILLARS.map((pillar, i) => {
            const pScore = pillarScores[i];
            const pRating = getRating(pScore);
            const PIcon = pillar.icon;
            return (
              <div key={pillar.label} className="flex flex-col gap-2 p-4 rounded-xl bg-gray-50 border border-gray-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PIcon className="w-3.5 h-3.5 text-gray-400" />
                    <span className="text-[12px] font-semibold text-gray-600">{pillar.label}</span>
                  </div>
                  <span
                    className="text-[11px] font-bold tabular-nums"
                    style={{ color: pRating.color }}
                  >
                    {pScore}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: pRating.color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pScore}%` }}
                    transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: i * 0.1 }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default BusinessHealthScore;
