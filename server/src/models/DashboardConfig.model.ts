import { Schema, model, Document, Types } from 'mongoose';

// Known widget types the frontend registry can render. Kept in sync with
// client/src/components/dashboard/widgets/registry.tsx.
export const WIDGET_TYPES = [
  'stats', 'summary', 'charts', 'insights', 'recentReports', 'anomalies',
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

export interface IWidgetLayout {
  id:      WidgetType;   // one instance per type (MVP — no duplicate widgets)
  x:       number;
  y:       number;
  w:       number;
  h:       number;
  visible: boolean;
}

export interface IDashboardConfig {
  tenantId:  Types.ObjectId;
  userId:    Types.ObjectId;
  name:      string;
  isDefault: boolean;
  widgets:   IWidgetLayout[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IDashboardConfigDocument extends IDashboardConfig, Document {
  _id: Types.ObjectId;
}

const widgetSchema = new Schema<IWidgetLayout>(
  {
    id:      { type: String, enum: WIDGET_TYPES, required: true },
    x:       { type: Number, required: true },
    y:       { type: Number, required: true },
    w:       { type: Number, required: true },
    h:       { type: Number, required: true },
    visible: { type: Boolean, default: true },
  },
  { _id: false }
);

const dashboardConfigSchema = new Schema<IDashboardConfigDocument>(
  {
    tenantId:  { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId:    { type: Schema.Types.ObjectId, ref: 'User',   required: true, index: true },
    name:      { type: String, required: true, trim: true, maxlength: 60 },
    isDefault: { type: Boolean, default: false },
    widgets:   { type: [widgetSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: { transform: (_d, ret: Record<string, unknown>) => { delete ret['__v']; return ret; } },
  }
);

dashboardConfigSchema.index({ userId: 1, createdAt: 1 });

const DashboardConfig = model<IDashboardConfigDocument>('DashboardConfig', dashboardConfigSchema);
export default DashboardConfig;
