import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import GridLayout, { WidthProvider, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import {
  FileText, Sparkles, AlertTriangle, Database, ArrowRight, Inbox, RefreshCw,
  Upload as UploadIcon, Settings2, Save, RotateCcw, X, Plus,
} from 'lucide-react';
import { useAuth }      from '../hooks/useAuth';
import { useAnalytics } from '../hooks/useAnalytics';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { dashboardConfigApi } from '../api/dashboardConfig.api';
import DashboardLayout   from '../components/common/DashboardLayout';
import DashboardSwitcher from '../components/dashboard/DashboardSwitcher';
import EmptyState        from '../components/common/EmptyState';
import ErrorState        from '../components/common/ErrorState';
import { StatCardsSkeleton, DashboardContentSkeleton } from '../components/common/Skeletons';
import { WIDGET_META, WIDGET_ORDER, DEFAULT_WIDGETS, mergeWithDefaults } from '../components/dashboard/widgets/widgetMeta';
import { WidgetCard, type DashboardWidgetContext } from '../components/dashboard/widgets/WidgetContent';
import { renderWidget } from '../components/dashboard/widgets/widgetRegistry';
import type { DashboardConfig, WidgetLayout, WidgetType } from '../types/dashboardConfig.types';
import type { ReportSummary } from '../types/analytics.types';

const RGL = WidthProvider(GridLayout);

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    reports, currentReport, reportStats, uploadStats, isLoading, error,
    fetchReports, fetchReport, fetchDashboardStats, clearError,
  } = useAnalytics();

  const isDesktop = useMediaQuery('(min-width: 1024px)');

  // ── Dashboard-config state (Phase 10: customization) ──────────────
  const [dashboards, setDashboards]         = useState<DashboardConfig[]>([]);
  const [activeId, setActiveId]             = useState<string | null>(null);
  const [widgets, setWidgets]               = useState<WidgetLayout[]>([]);
  const [dashboardsLoading, setDashboardsLoading] = useState(true);
  const [editMode, setEditMode]             = useState(false);
  const [saving, setSaving]                 = useState(false);

  const activeDashboard = dashboards.find((d) => d._id === activeId) ?? null;

  const loadDashboards = useCallback(async (preferId?: string) => {
    setDashboardsLoading(true);
    try {
      const res = await dashboardConfigApi.list();
      const list = res.data.data.dashboards;
      setDashboards(list);
      const next = preferId
        ? list.find((d) => d._id === preferId)
        : list.find((d) => d.isDefault) ?? list[0];
      if (next) {
        setActiveId(next._id);
        setWidgets(mergeWithDefaults(next.widgets));
      }
    } catch {
      toast.error('Failed to load dashboard layout — showing default');
      setWidgets(DEFAULT_WIDGETS);
    } finally {
      setDashboardsLoading(false);
    }
  }, []);

  const loadDashboard = () => {
    clearError();
    fetchDashboardStats();
    fetchReports({ limit: 8 });
  };

  useEffect(() => {
    loadDashboard();
    loadDashboards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reports.length > 0 && !currentReport) fetchReport(reports[0]._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  const stats = useMemo(() => [
    { label: 'Total Uploads', value: uploadStats?.totalUploads ?? 0, icon: Database,      accent: '#4F46E5', hint: `${uploadStats?.totalRows ?? 0} rows analyzed` },
    { label: 'Reports',       value: reportStats?.totalReports ?? 0, icon: FileText,      accent: '#6366F1', hint: `${reportStats?.ready ?? 0} ready` },
    { label: 'AI Insights',   value: reportStats?.totalInsights ?? 0, icon: Sparkles,     accent: '#0891B2', hint: 'across all reports' },
    { label: 'Anomalies',     value: reportStats?.totalAnomalies ?? 0, icon: AlertTriangle, accent: '#F59E0B', hint: 'flagged for review' },
  ], [uploadStats, reportStats]);

  const primaryBtn = 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors';

  // Distinguish first-load (nothing to show yet) from background refreshes.
  const statsLoading   = isLoading && !reportStats && !uploadStats;
  const contentLoading = isLoading && !currentReport && reports.length > 0;
  const hardError      = !!error && !reportStats && !uploadStats && reports.length === 0;

  // Stable callback identities + a memoized context object — without this,
  // a fresh object/functions were created every render and handed to every
  // widget, defeating React.memo on the widget components below regardless
  // of whether their actual data changed.
  const onSelectReport = useCallback((r: ReportSummary) => {
    if (r.status === 'ready') navigate(`/analytics/reports/${r._id}`);
  }, [navigate]);
  const onUpload = useCallback(() => navigate('/upload'), [navigate]);

  const widgetCtx: DashboardWidgetContext = useMemo(() => ({
    stats, statsLoading, report: currentReport, reports, onSelectReport, onUpload,
  }), [stats, statsLoading, currentReport, reports, onSelectReport, onUpload]);

  // ── Edit-mode actions ──────────────────────────────────────────────

  const enterEdit = () => setEditMode(true);

  const cancelEdit = () => {
    if (activeDashboard) setWidgets(mergeWithDefaults(activeDashboard.widgets));
    setEditMode(false);
  };

  const saveLayout = async () => {
    if (!activeId) return;
    setSaving(true);
    try {
      await dashboardConfigApi.update(activeId, { widgets });
      toast.success('Dashboard layout saved');
      setEditMode(false);
      await loadDashboards(activeId);
    } catch {
      toast.error('Failed to save layout');
    } finally {
      setSaving(false);
    }
  };

  const resetLayout = async () => {
    if (!activeId) return;
    if (!window.confirm('Reset this dashboard to the default layout? Your customizations will be lost.')) return;
    setSaving(true);
    try {
      await dashboardConfigApi.reset(activeId);
      toast.success('Dashboard reset to default');
      setEditMode(false);
      await loadDashboards(activeId);
    } catch {
      toast.error('Failed to reset layout');
    } finally {
      setSaving(false);
    }
  };

  const hideWidget = (id: WidgetType) =>
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, visible: false } : w)));

  const showWidget = (id: WidgetType) =>
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, visible: true } : w)));

  const handleLayoutChange = (layout: Layout[]) => {
    if (!editMode) return; // ignore RGL's initial-mount callback
    setWidgets((prev) => prev.map((wg) => {
      const match = layout.find((l) => l.i === wg.id);
      return match ? { ...wg, x: match.x, y: match.y, w: match.w, h: match.h } : wg;
    }));
  };

  // ── Dashboard switcher actions ─────────────────────────────────────

  const selectDashboard = (id: string) => {
    if (editMode && !window.confirm('Discard unsaved layout changes and switch dashboards?')) return;
    setEditMode(false);
    const d = dashboards.find((x) => x._id === id);
    if (d) { setActiveId(id); setWidgets(mergeWithDefaults(d.widgets)); }
  };

  const createDashboard = async (name: string) => {
    try {
      const res = await dashboardConfigApi.create(name);
      toast.success(`Created "${name}"`);
      await loadDashboards(res.data.data.dashboard._id);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to create dashboard');
    }
  };

  const deleteDashboard = async (id: string) => {
    if (!window.confirm('Delete this dashboard? This cannot be undone.')) return;
    try {
      await dashboardConfigApi.remove(id);
      toast.success('Dashboard deleted');
      await loadDashboards();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      toast.error(e.response?.data?.message ?? 'Failed to delete dashboard');
    }
  };

  const setAsDefault = async (id: string) => {
    try {
      await dashboardConfigApi.update(id, { isDefault: true });
      toast.success('Set as default dashboard');
      await loadDashboards(activeId ?? id);
    } catch {
      toast.error('Failed to set default');
    }
  };

  // ── Grid data ───────────────────────────────────────────────────────

  const visibleWidgets = WIDGET_ORDER
    .map((id) => widgets.find((w) => w.id === id))
    .filter((w): w is WidgetLayout => !!w && w.visible);

  const hiddenWidgets = WIDGET_ORDER
    .map((id) => widgets.find((w) => w.id === id))
    .filter((w): w is WidgetLayout => !!w && !w.visible);

  const rglLayout: Layout[] = visibleWidgets.map((w) => ({ i: w.id, x: w.x, y: w.y, w: w.w, h: w.h, minW: 2, minH: 2 }));

  const showGrid = !hardError && !statsLoading && reports.length > 0 && !contentLoading && !dashboardsLoading;

  return (
    <DashboardLayout
      title="Dashboard"
      subtitle={`${greeting}, ${user?.fullName?.split(' ')[0] ?? 'there'}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {showGrid && dashboards.length > 0 && (
            <DashboardSwitcher
              dashboards={dashboards}
              activeId={activeId}
              onSelect={selectDashboard}
              onCreate={createDashboard}
              onDelete={deleteDashboard}
              onSetDefault={setAsDefault}
            />
          )}
          {showGrid && isDesktop && !editMode && (
            <button onClick={enterEdit} className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-700 font-medium shadow-soft transition-colors">
              <Settings2 className="w-4 h-4 text-gray-400" /> Customize
            </button>
          )}
          {showGrid && isDesktop && editMode && (
            <>
              <button onClick={resetLayout} disabled={saving} className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-700 font-medium shadow-soft transition-colors disabled:opacity-50">
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
              <button onClick={cancelEdit} disabled={saving} className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-sm text-gray-700 font-medium shadow-soft transition-colors disabled:opacity-50">
                <X className="w-4 h-4" /> Cancel
              </button>
              <button onClick={saveLayout} disabled={saving} className={primaryBtn + ' disabled:opacity-60'}>
                {saving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Save className="w-4 h-4" />}
                Save Layout
              </button>
            </>
          )}
          <button onClick={() => navigate('/upload')} className={primaryBtn}>
            <UploadIcon className="w-4 h-4" /> Upload Data
          </button>
        </div>
      }
    >
      {/* Hard failure on first load — nothing to show, offer retry */}
      {hardError && (
        <ErrorState kind="server" message={error ?? undefined} onRetry={loadDashboard} retrying={isLoading} />
      )}

      {/* Soft error banner — only when partial data is already on screen */}
      {error && !hardError && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm text-red-700">{error}</p>
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={loadDashboard} className="text-red-700 hover:text-red-800 text-sm font-medium flex items-center gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
            <button onClick={clearError} className="text-red-500 hover:text-red-600 text-sm">Dismiss</button>
          </div>
        </div>
      )}

      {!hardError && statsLoading && <StatCardsSkeleton />}

      {!hardError && !statsLoading && !isLoading && reports.length === 0 && (
        <EmptyState
          icon={Inbox}
          title="No reports yet"
          message="Upload a CSV file and generate your first AI-powered analysis to see insights, anomalies, and charts here."
          action={<button onClick={() => navigate('/upload')} className={primaryBtn}>Upload your first dataset <ArrowRight className="w-4 h-4" /></button>}
        />
      )}

      {!hardError && !statsLoading && (contentLoading || (reports.length > 0 && dashboardsLoading)) && (
        <DashboardContentSkeleton />
      )}

      {/* Add-widget panel — edit mode, desktop only */}
      {showGrid && isDesktop && editMode && hiddenWidgets.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 bg-gray-50">
          <span className="text-xs font-medium text-gray-500 mr-1">Hidden widgets:</span>
          {hiddenWidgets.map((w) => {
            const meta = WIDGET_META[w.id];
            const Icon = meta.icon;
            return (
              <button
                key={w.id}
                onClick={() => showWidget(w.id)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 text-xs text-gray-700 transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-gray-400" /> {meta.title} <Plus className="w-3 h-3 text-indigo-500" />
              </button>
            );
          })}
        </div>
      )}

      {/* Desktop: draggable/resizable grid */}
      {showGrid && isDesktop && (
        <RGL
          className="layout"
          layout={rglLayout}
          cols={12}
          rowHeight={30}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          isDraggable={editMode}
          isResizable={editMode}
          draggableHandle=".widget-drag-handle"
          onLayoutChange={handleLayoutChange}
          compactType="vertical"
          useCSSTransforms
        >
          {visibleWidgets.map((w) => (
            <div key={w.id}>
              <WidgetCard type={w.id} editing={editMode} onHide={() => hideWidget(w.id)}>
                {renderWidget(w.id, widgetCtx)}
              </WidgetCard>
            </div>
          ))}
        </RGL>
      )}

      {/* Mobile / tablet: simple stacked list, no drag/resize */}
      {showGrid && !isDesktop && (
        <div className="space-y-4">
          {visibleWidgets.map((w) => (
            <div key={w.id} className="min-h-[220px]">
              <WidgetCard type={w.id} editing={false} onHide={() => {}}>
                {renderWidget(w.id, widgetCtx)}
              </WidgetCard>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
};

export default Dashboard;
