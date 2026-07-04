import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export type ReportStatus = 'generating' | 'ready' | 'failed';
export type AnomalySeverity = 'low' | 'medium' | 'high';
export type ChartType = 'bar' | 'line' | 'pie' | 'scatter' | 'area' | 'hbar';

export interface IInsight {
  title:       string;
  description: string;
  category:    'trend' | 'performance' | 'outlier' | 'summary' | 'recommendation';
  confidence:  number;   // 0–1 score from the AI
}

export interface IAnomaly {
  column:      string;
  rowIndex?:   number;
  value:       string;
  expected:    string;
  severity:    AnomalySeverity;
  description: string;
}

export interface IKpi {
  label:      string;
  value:      string;
  raw:        number;
  unit?:      string;
  changeDir?: 'up' | 'down' | 'neutral';
  color?:     string;
}

export interface IChartData {
  type:    ChartType;
  title:   string;
  xLabel?: string;
  yLabel?: string;
  data:    Record<string, unknown>[];   // Recharts-compatible array
}

export interface IReport {
  tenantId:     Types.ObjectId;
  uploadId:     Types.ObjectId;
  createdBy:    Types.ObjectId;
  title:        string;
  status:       ReportStatus;
  summary:      string;
  insights:     IInsight[];
  anomalies:    IAnomaly[];
  charts:       IChartData[];
  kpis:         IKpi[];
  industry?:    string;
  rawPrompt?:   string;
  tokensUsed?:  number;
  errorMessage?: string;
  createdAt:    Date;
  updatedAt:    Date;
}

export interface IReportDocument extends IReport, Document {
  _id: Types.ObjectId;
  anomalyCount: number;  // virtual
  insightCount: number;  // virtual
}

// ── Sub-schemas ───────────────────────────────────────────────────

const insightSchema = new Schema<IInsight>(
  {
    title:       { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['trend', 'performance', 'outlier', 'summary', 'recommendation'],
      default: 'summary',
    },
    confidence: { type: Number, min: 0, max: 1, default: 1 },
  },
  { _id: false }
);

const anomalySchema = new Schema<IAnomaly>(
  {
    column:      { type: String, required: true },
    rowIndex:    { type: Number, default: null },
    value:       { type: String, required: true },
    expected:    { type: String, required: true },
    severity:    { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    description: { type: String, required: true },
  },
  { _id: false }
);

const kpiSchema = new Schema<IKpi>(
  {
    label:     { type: String, required: true },
    value:     { type: String, required: true },
    raw:       { type: Number, default: 0 },
    unit:      { type: String, default: null },
    changeDir: { type: String, enum: ['up', 'down', 'neutral'], default: null },
    color:     { type: String, default: null },
  },
  { _id: false }
);

const chartDataSchema = new Schema<IChartData>(
  {
    type:   { type: String, enum: ['bar', 'line', 'pie', 'scatter', 'area', 'hbar'], required: true },
    title:  { type: String, required: true },
    xLabel: { type: String, default: null },
    yLabel: { type: String, default: null },
    data:   { type: Schema.Types.Mixed, default: [] },
  },
  { _id: false }
);

// ── Main schema ───────────────────────────────────────────────────

const reportSchema = new Schema<IReportDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    uploadId: {
      type: Schema.Types.ObjectId,
      ref: 'Upload',
      required: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    status: {
      type: String,
      enum: ['generating', 'ready', 'failed'] satisfies ReportStatus[],
      default: 'generating',
    },
    summary: {
      type: String,
      default: '',
    },
    insights:     { type: [insightSchema],   default: [] },
    anomalies:    { type: [anomalySchema],   default: [] },
    charts:       { type: [chartDataSchema], default: [] },
    kpis:         { type: [kpiSchema],       default: [] },
    industry:     { type: String,            default: 'general' },
    rawPrompt:    { type: String, default: null, select: false },
    tokensUsed:   { type: Number, default: null },
    errorMessage: { type: String, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; delete ret['rawPrompt']; return ret; },
    },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

reportSchema.index({ tenantId: 1, createdAt: -1 });
reportSchema.index({ tenantId: 1, status: 1 });
reportSchema.index({ uploadId: 1 }, { unique: true }); // one report per upload

// ── Virtuals ──────────────────────────────────────────────────────

reportSchema.virtual('anomalyCount').get(function () {
  return this.anomalies.length;
});

reportSchema.virtual('insightCount').get(function () {
  return this.insights.length;
});

const Report = model<IReportDocument>('Report', reportSchema);
export default Report;
