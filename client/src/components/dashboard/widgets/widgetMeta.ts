import { Sparkles, AlertTriangle, BarChart3, Clock, type LucideIcon } from 'lucide-react';
import type { WidgetType, WidgetLayout } from '../../../types/dashboardConfig.types';

// ── Metadata (title shown in the "add widget" panel + grid item header) ──

export const WIDGET_META: Record<WidgetType, { title: string; icon: LucideIcon }> = {
  stats:         { title: 'Key Metrics',      icon: BarChart3 },
  summary:       { title: 'Latest Analysis',  icon: Sparkles },
  charts:        { title: 'Visual Analytics', icon: BarChart3 },
  insights:      { title: 'AI Insights',      icon: Sparkles },
  recentReports: { title: 'Recent Reports',   icon: Clock },
  anomalies:     { title: 'Anomaly Alerts',   icon: AlertTriangle },
};

export const WIDGET_ORDER: WidgetType[] = ['stats', 'summary', 'charts', 'insights', 'recentReports', 'anomalies'];

// Client-side mirror of the server default layout (server/src/services/dashboardConfig.service.ts
// DEFAULT_WIDGETS) — used only to fill in a sane starting position for a widget type the client
// knows about but that's missing from a fetched dashboard (e.g. it was hidden and dropped, or a
// new widget type shipped after the user's dashboard was created).
export const DEFAULT_WIDGETS: WidgetLayout[] = [
  { id: 'stats',         x: 0, y: 0,  w: 12, h: 4,  visible: true },
  { id: 'summary',       x: 0, y: 4,  w: 8,  h: 5,  visible: true },
  { id: 'charts',        x: 0, y: 9,  w: 8,  h: 9,  visible: true },
  { id: 'insights',      x: 0, y: 18, w: 8,  h: 9,  visible: true },
  { id: 'recentReports', x: 8, y: 4,  w: 4,  h: 10, visible: true },
  { id: 'anomalies',     x: 8, y: 14, w: 4,  h: 13, visible: true },
];

/** Ensures every known widget type is present in a fetched layout, appending
 *  defaults (marked hidden) for any that are missing. */
export const mergeWithDefaults = (widgets: WidgetLayout[]): WidgetLayout[] => {
  const byId = new Map(widgets.map(w => [w.id, w]));
  for (const def of DEFAULT_WIDGETS) {
    if (!byId.has(def.id)) byId.set(def.id, { ...def, visible: false });
  }
  return WIDGET_ORDER.map(id => byId.get(id)!).filter(Boolean);
};
