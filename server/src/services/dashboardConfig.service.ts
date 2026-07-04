import DashboardConfig, {
  type IWidgetLayout, type WidgetType, WIDGET_TYPES,
} from '../models/DashboardConfig.model';
import logger from '../utils/logger';

// ── Default layout ──────────────────────────────────────────────────
// Mirrors the original hand-built Dashboard.tsx layout — used to seed a
// user's first dashboard and to power "Reset to default".
// Grid is 12 columns wide, rowHeight=30px, margin=16px (kept in sync with
// client/src/components/dashboard/widgets/registry.tsx DEFAULT_WIDGETS).

export const DEFAULT_WIDGETS: IWidgetLayout[] = [
  { id: 'stats',         x: 0, y: 0,  w: 12, h: 4,  visible: true },
  { id: 'summary',       x: 0, y: 4,  w: 8,  h: 5,  visible: true },
  { id: 'charts',        x: 0, y: 9,  w: 8,  h: 9,  visible: true },
  { id: 'insights',      x: 0, y: 18, w: 8,  h: 9,  visible: true },
  { id: 'recentReports', x: 8, y: 4,  w: 4,  h: 10, visible: true },
  { id: 'anomalies',     x: 8, y: 14, w: 4,  h: 13, visible: true },
];

const cloneDefault = (): IWidgetLayout[] => DEFAULT_WIDGETS.map(w => ({ ...w }));

// ── Queries ───────────────────────────────────────────────────────

export const listDashboards = async (tenantId: string, userId: string) => {
  let dashboards = await DashboardConfig.find({ tenantId, userId }).sort({ createdAt: 1 }).lean();

  // First-ever visit — seed a default dashboard so the UI always has something to render.
  if (dashboards.length === 0) {
    await DashboardConfig.create({
      tenantId, userId, name: 'My Dashboard', isDefault: true, widgets: cloneDefault(),
    });
    dashboards = await DashboardConfig.find({ tenantId, userId }).sort({ createdAt: 1 }).lean();
    logger.info(`Seeded default dashboard for user ${userId}`);
  }

  return { dashboards, widgetTypes: WIDGET_TYPES };
};

export const createDashboard = async (tenantId: string, userId: string, name: string) => {
  if (!name?.trim()) throw Object.assign(new Error('A dashboard name is required'), { statusCode: 400 });

  const count = await DashboardConfig.countDocuments({ tenantId, userId });
  if (count >= 10) throw Object.assign(new Error('Maximum of 10 dashboards per user'), { statusCode: 409 });

  const dashboard = await DashboardConfig.create({
    tenantId, userId, name: name.trim(), isDefault: count === 0, widgets: cloneDefault(),
  });
  return dashboard;
};

export interface UpdateDashboardInput {
  name?:      string;
  widgets?:   IWidgetLayout[];
  isDefault?: boolean;
}

const sanitizeWidgets = (widgets: unknown): IWidgetLayout[] | undefined => {
  if (!Array.isArray(widgets)) return undefined;
  const clean = widgets.filter((w): w is IWidgetLayout =>
    w && typeof w === 'object' &&
    WIDGET_TYPES.includes((w as { id?: WidgetType }).id as WidgetType) &&
    typeof (w as IWidgetLayout).x === 'number' && typeof (w as IWidgetLayout).y === 'number' &&
    typeof (w as IWidgetLayout).w === 'number' && typeof (w as IWidgetLayout).h === 'number'
  );
  // One entry per widget type — drop duplicates defensively.
  const seen = new Set<string>();
  return clean.filter(w => (seen.has(w.id) ? false : (seen.add(w.id), true)));
};

export const updateDashboard = async (
  id: string, tenantId: string, userId: string, input: UpdateDashboardInput
) => {
  const dashboard = await DashboardConfig.findOne({ _id: id, tenantId, userId });
  if (!dashboard) throw Object.assign(new Error('Dashboard not found'), { statusCode: 404 });

  if (input.name?.trim()) dashboard.name = input.name.trim();

  const widgets = sanitizeWidgets(input.widgets);
  if (widgets) dashboard.widgets = widgets;

  if (input.isDefault === true) {
    // Only one default at a time — demote any previous default for this user.
    await DashboardConfig.updateMany({ tenantId, userId, _id: { $ne: id } }, { isDefault: false });
    dashboard.isDefault = true;
  }

  await dashboard.save();
  return dashboard;
};

export const resetDashboard = async (id: string, tenantId: string, userId: string) => {
  const dashboard = await DashboardConfig.findOne({ _id: id, tenantId, userId });
  if (!dashboard) throw Object.assign(new Error('Dashboard not found'), { statusCode: 404 });
  dashboard.widgets = cloneDefault();
  await dashboard.save();
  return dashboard;
};

export const deleteDashboard = async (id: string, tenantId: string, userId: string) => {
  const count = await DashboardConfig.countDocuments({ tenantId, userId });
  if (count <= 1) throw Object.assign(new Error('Cannot delete your only dashboard'), { statusCode: 409 });

  const dashboard = await DashboardConfig.findOneAndDelete({ _id: id, tenantId, userId });
  if (!dashboard) throw Object.assign(new Error('Dashboard not found'), { statusCode: 404 });

  // If the deleted dashboard was the default, promote the oldest remaining one.
  if (dashboard.isDefault) {
    const next = await DashboardConfig.findOne({ tenantId, userId }).sort({ createdAt: 1 });
    if (next) { next.isDefault = true; await next.save(); }
  }
};
