import { useEffect, useState, memo, Suspense, lazy } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Sparkles, AlertTriangle, BarChart3,
  FileText, Clock, CheckCircle, XCircle, RefreshCw,
  LayoutDashboard, Lightbulb, TrendingUp, Shield,
  Factory, ShoppingCart, Heart, Users, Megaphone,
  GraduationCap, DollarSign, Activity,
} from 'lucide-react';
import { useAnalytics }         from '../hooks/useAnalytics';
import { analyticsApi }         from '../api/analytics.api';
import DashboardLayout          from '../components/common/DashboardLayout';
import InsightCard              from '../components/dashboard/InsightCard';
import AnomalyAlert             from '../components/dashboard/AnomalyAlert';
import KpiCard                  from '../components/dashboard/KpiCard';
import BusinessHealthScore      from '../components/dashboard/BusinessHealthScore';
import RecommendationPanel      from '../components/dashboard/RecommendationPanel';
import ReportExport             from '../components/dashboard/ReportExport';
import { Skeleton }             from '../components/common/Loader';
import { StatCardsSkeleton, ChartSkeleton } from '../components/common/Skeletons';
import { staggerContainer }     from '../utils/motion';
import type { Report }          from '../types/analytics.types';

// ── Lazy-load heavy charts ────────────────────────────────────────────
const LazyChartRenderer = lazy(() => import('../components/charts/ChartRenderer'));

// ── Section heading ───────────────────────────────────────────────────
const Section = memo(({
  icon: Icon, title, count, children, className = '',
}: {
  icon:      React.ElementType;
  title:     string;
  count?:    number;
  children:  React.ReactNode;
  className?: string;
}) => (
  <section className={`space-y-4 ${className}`}>
    <div className="flex items-center gap-2.5">
      <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center">
        <Icon className="w-3.5 h-3.5 text-gray-500" strokeWidth={2} />
      </div>
      <h2 className="text-[13px] font-bold text-gray-600 uppercase tracking-[0.06em]">{title}</h2>
      {count !== undefined && (
        <span className="text-[11px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full tabular-nums">
          {count}
        </span>
      )}
      <div className="flex-1 h-px bg-gray-100" />
    </div>
    {children}
  </section>
));

// ── Industry meta ─────────────────────────────────────────────────────
const INDUSTRY: Record<string, { label: string; Icon: React.ElementType; color: string }> = {
  retail:        { label: 'Retail',        Icon: ShoppingCart,  color: '#4F46E5' },
  finance:       { label: 'Finance',       Icon: DollarSign,    color: '#0891B2' },
  healthcare:    { label: 'Healthcare',    Icon: Heart,         color: '#DC2626' },
  hr:            { label: 'HR & People',   Icon: Users,         color: '#7C3AED' },
  marketing:     { label: 'Marketing',     Icon: Megaphone,     color: '#D97706' },
  education:     { label: 'Education',     Icon: GraduationCap, color: '#16A34A' },
  manufacturing: { label: 'Manufacturing', Icon: Factory,       color: '#64748B' },
  general:       { label: 'General',       Icon: Activity,      color: '#6366F1' },
};

// ── Status icons ──────────────────────────────────────────────────────
const STATUS_ICON = {
  ready:      <CheckCircle className="w-4 h-4 text-green-600" />,
  generating: <Clock       className="w-4 h-4 text-amber-500 animate-pulse" />,
  failed:     <XCircle     className="w-4 h-4 text-red-600" />,
};

// ── Executive summary (enhanced) ──────────────────────────────────────
const ExecutiveSummary = memo(({ report }: { report: Report }) => {
  const kpis      = report.kpis ?? [];
  const revenue   = kpis.find(k => k.label === 'Total Revenue');
  const growth    = kpis.find(k => k.label === 'Revenue Growth');
  const topCat    = kpis.find(k => k.label === 'Top Category');
  const topRegion = kpis.find(k => k.label === 'Top Region');
  const margin    = kpis.find(k => k.label === 'Profit Margin');
  const anomCount = report.anomalies?.length ?? 0;
  const highAnoms = report.anomalies?.filter(a => a.severity === 'high').length ?? 0;

  // Derive an overall verdict
  const isGood = (growth?.raw ?? 0) >= 0 && (margin?.raw ?? 0) >= 10 && anomCount <= 2;
  const verdict = isGood ? 'GOOD' : anomCount > 5 || highAnoms > 0 ? 'NEEDS ATTENTION' : 'FAIR';
  const verdictColor = verdict === 'GOOD' ? '#059669' : verdict === 'FAIR' ? '#D97706' : '#DC2626';

  // Build bullet points
  const bullets: string[] = [];
  if (revenue)   bullets.push(`${revenue.value} in total revenue across this dataset.`);
  if (topCat)    bullets.push(`${topCat.value} is the highest-revenue category.`);
  if (topRegion) bullets.push(`${topRegion.value} region delivers the strongest performance.`);
  if (margin)    bullets.push(`Profit margin stands at ${margin.value}.`);
  if (growth)    bullets.push(`Period-over-period revenue change: ${growth.value}.`);
  if (anomCount) bullets.push(`${anomCount} anomal${anomCount === 1 ? 'y' : 'ies'} detected${highAnoms ? ` (${highAnoms} high severity)` : ''}.`);
  if (!bullets.length && report.summary) bullets.push(report.summary);

  return (
    <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 via-white to-purple-50/40 p-6">
      <div className="flex items-center gap-2.5 mb-4">
        <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-white" />
        </div>
        <div>
          <span className="text-[11px] text-indigo-600 font-bold uppercase tracking-wider">AI Executive Summary</span>
          <p className="text-[10px] text-gray-400">Generated from report data</p>
        </div>
      </div>

      {/* Paragraph AI summary */}
      {report.summary && (
        <p className="text-gray-700 leading-relaxed text-sm mb-4 border-l-2 border-indigo-200 pl-3">
          {report.summary}
        </p>
      )}

      {/* Structured bullets */}
      {bullets.length > 0 && (
        <ul className="space-y-2 mb-4">
          {bullets.map((b, i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06 }}
              className="flex items-start gap-2 text-[13px] text-gray-600 leading-relaxed"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-1.5 shrink-0" />
              {b}
            </motion.li>
          ))}
        </ul>
      )}

      {/* Verdict */}
      <div className="flex items-center gap-2 pt-3 border-t border-indigo-100">
        <span className="text-[12px] text-gray-500 font-medium">Overall performance:</span>
        <span
          className="text-[12px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg"
          style={{ color: verdictColor, background: `${verdictColor}15` }}
        >
          {verdict}
        </span>
      </div>
    </div>
  );
});

// ── Main page ─────────────────────────────────────────────────────────
const ReportDetail = () => {
  const { id }   = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    currentReport, isLoading, error, fetchReport, clearCurrentReport,
  } = useAnalytics();
  const [regenerating, setRegenerating] = useState(false);

  const handleRegenerate = async () => {
    if (!id) return;
    const r = currentReport;
    const uploadId = r && typeof r.uploadId === 'object'
      ? r.uploadId._id
      : (r?.uploadId as string | undefined);
    if (!uploadId) { toast.error('Cannot find original upload'); return; }
    setRegenerating(true);
    try {
      const res = await analyticsApi.generateReport(uploadId, true);
      toast.success('Re-analysis complete');
      fetchReport(res.data.data.report._id);
    } catch {
      toast.error('Re-analysis failed — please try again');
    } finally {
      setRegenerating(false);
    }
  };

  useEffect(() => {
    if (id) fetchReport(id);
    return () => { clearCurrentReport(); };
  }, [id]);

  const r = currentReport;
  const uploadName = !r?.uploadId ? 'Dataset'
    : typeof r.uploadId === 'object' ? r.uploadId.originalName : 'Dataset';

  const ind    = INDUSTRY[r?.industry ?? 'general'] ?? INDUSTRY.general;
  const IndIcon = ind.Icon;

  return (
    <DashboardLayout
      title={r?.title ?? 'Report'}
      subtitle={uploadName}
      actions={
        <div className="flex items-center gap-2">
          {r?.status === 'ready' && r && <ReportExport report={r} />}
          {r && (
            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              title="Re-run analysis"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-sm text-gray-600 hover:text-amber-700 shadow-sm transition-all disabled:opacity-50"
            >
              {regenerating
                ? <span className="w-4 h-4 border-2 border-amber-300 border-t-amber-600 rounded-full animate-spin" />
                : <RefreshCw className="w-4 h-4" />}
              {regenerating ? 'Re-analyzing…' : 'Re-analyze'}
            </button>
          )}
          <button
            onClick={() => navigate('/analytics')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-600 shadow-sm transition-all"
          >
            <ArrowLeft className="w-4 h-4" /> Reports
          </button>
        </div>
      }
    >
      {isLoading && (
        <div className="space-y-8">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <StatCardsSkeleton count={5} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartSkeleton height={240} />
            <ChartSkeleton height={240} />
          </div>
        </div>
      )}

      {error && !isLoading && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="text-gray-900 font-semibold mb-1">Failed to load report</p>
          <p className="text-red-600 text-sm">{error}</p>
        </div>
      )}

      {r && !isLoading && (
        <div className="space-y-8">

          {/* ── Meta bar ──────────────────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-wrap items-center gap-3 px-5 py-3.5 bg-white rounded-2xl border border-gray-100 shadow-sm text-sm"
          >
            <div className="flex items-center gap-1.5">
              {STATUS_ICON[r.status]}
              <span className="text-gray-700 font-semibold capitalize">{r.status}</span>
            </div>
            <span className="text-gray-200">·</span>

            {/* Industry badge */}
            <span
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border"
              style={{ color: ind.color, background: `${ind.color}12`, borderColor: `${ind.color}30` }}
            >
              <IndIcon className="w-3 h-3" /> {ind.label}
            </span>
            <span className="text-gray-200">·</span>

            <span className="text-gray-400">
              {new Date(r.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </span>

            {r.tokensUsed !== undefined && r.tokensUsed > 0 && (
              <>
                <span className="text-gray-200">·</span>
                <span className="text-gray-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                  {r.tokensUsed.toLocaleString()} tokens
                </span>
              </>
            )}

            <div className="flex items-center gap-3 ml-auto text-[11px] text-gray-400 font-medium">
              {(r.kpis?.length ?? 0) > 0 && (
                <span className="flex items-center gap-1">
                  <LayoutDashboard className="w-3 h-3" /> {r.kpis!.length} KPIs
                </span>
              )}
              <span>{r.insights?.length ?? 0} insights</span>
              <span className="text-gray-200">·</span>
              <span>{r.anomalies?.length ?? 0} anomalies</span>
              <span className="text-gray-200">·</span>
              <span>{r.charts?.length ?? 0} charts</span>
            </div>
          </motion.div>

          {/* ── Failed ────────────────────────────────────────── */}
          {r.status === 'failed' && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
              <p className="text-gray-900 font-bold mb-1">Analysis Failed</p>
              <p className="text-red-600 text-sm">
                {(r as unknown as { errorMessage?: string }).errorMessage ?? 'Unknown error'}
              </p>
            </div>
          )}

          {/* ── Generating ────────────────────────────────────── */}
          {r.status === 'generating' && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
              <Clock className="w-10 h-10 text-amber-500 mx-auto mb-3 animate-pulse" />
              <p className="text-gray-900 font-bold mb-1">Analysis in Progress</p>
              <p className="text-gray-500 text-sm">Gemini is analyzing your data. Refresh in a moment.</p>
            </div>
          )}

          {r.status === 'ready' && (
            <AnimatePresence>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-8"
              >
                {/* ── KPI Row ───────────────────────────────────── */}
                {(r.kpis?.length ?? 0) > 0 && (
                  <Section icon={LayoutDashboard} title="Key Performance Indicators" count={r.kpis!.length}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                      {r.kpis!.map((kpi, i) => (
                        <KpiCard key={i} kpi={kpi} index={i} />
                      ))}
                    </div>
                  </Section>
                )}

                {/* ── Business Health Score ──────────────────────── */}
                <Section icon={Shield} title="Business Health Score">
                  <BusinessHealthScore report={r} />
                </Section>

                {/* ── Executive Summary ─────────────────────────── */}
                <Section icon={Sparkles} title="Executive Summary">
                  <ExecutiveSummary report={r} />
                </Section>

                {/* ── Charts ────────────────────────────────────── */}
                {(r.charts?.length ?? 0) > 0 && (
                  <Section icon={BarChart3} title="Visual Analytics" count={r.charts.length}>
                    <Suspense fallback={<div className="h-72 bg-gray-50 animate-pulse rounded-2xl" />}>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {r.charts.map((c, i) => (
                          <LazyChartRenderer key={i} chart={c} index={i} />
                        ))}
                      </div>
                    </Suspense>
                  </Section>
                )}

                {/* ── AI Insights ───────────────────────────────── */}
                {(r.insights?.length ?? 0) > 0 && (
                  <Section icon={FileText} title="AI Insights" count={r.insights.length}>
                    <motion.div
                      variants={staggerContainer()}
                      initial="hidden"
                      whileInView="visible"
                      viewport={{ once: true, margin: '-60px' }}
                      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
                    >
                      {r.insights.map((ins, i) => (
                        <InsightCard key={i} insight={ins} index={i} />
                      ))}
                    </motion.div>
                  </Section>
                )}

                {/* ── Recommendations ───────────────────────────── */}
                <Section icon={Lightbulb} title="Recommendations">
                  <RecommendationPanel
                    insights={r.insights ?? []}
                    anomalies={r.anomalies ?? []}
                    kpis={r.kpis ?? []}
                  />
                </Section>

                {/* ── Anomalies ─────────────────────────────────── */}
                <Section icon={AlertTriangle} title="Anomaly Detection" count={r.anomalies?.length ?? 0}>
                  {(r.anomalies?.length ?? 0) > 0 ? (
                    <motion.div
                      variants={staggerContainer(0.06)}
                      initial="hidden"
                      whileInView="visible"
                      viewport={{ once: true, margin: '-40px' }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      {r.anomalies.map((a, i) => (
                        <AnomalyAlert key={i} anomaly={a} index={i} />
                      ))}
                    </motion.div>
                  ) : (
                    <div className="rounded-2xl bg-green-50 border border-green-100 p-6 flex items-center gap-3">
                      <CheckCircle className="w-7 h-7 text-green-500 shrink-0" />
                      <div>
                        <p className="text-gray-900 font-semibold text-sm">No Anomalies Detected</p>
                        <p className="text-gray-500 text-xs mt-0.5">
                          Your dataset passed all statistical checks — data looks clean.
                        </p>
                      </div>
                    </div>
                  )}
                </Section>

                {/* ── Revenue trend hint ────────────────────────── */}
                <motion.div
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  className="rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 p-5 text-white flex flex-col sm:flex-row items-start sm:items-center gap-4"
                >
                  <TrendingUp className="w-7 h-7 opacity-80 shrink-0" />
                  <div className="flex-1">
                    <p className="font-bold text-sm mb-0.5">Want deeper analysis?</p>
                    <p className="text-white/70 text-xs leading-relaxed">
                      Re-run analysis anytime to regenerate AI insights with the latest Gemini model, or upload an updated dataset to track trends over time.
                    </p>
                  </div>
                  <button
                    onClick={handleRegenerate}
                    disabled={regenerating}
                    className="shrink-0 px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {regenerating ? 'Running…' : 'Re-analyze'}
                  </button>
                </motion.div>

              </motion.div>
            </AnimatePresence>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};

export default ReportDetail;
