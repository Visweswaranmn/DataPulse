import { Schema, model, Document, Types } from 'mongoose';

export const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];

export const EXPORT_FORMATS = ['pdf', 'excel', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface IReportSchedule {
  tenantId:   Types.ObjectId;
  createdBy:  Types.ObjectId;
  name:       string;
  uploadId:   Types.ObjectId;   // dataset re-analyzed on each run
  frequency:  ScheduleFrequency;
  hourUtc:    number;           // 0–23
  dayOfWeek:  number;           // 0 (Sun) – 6, used when frequency = weekly
  dayOfMonth: number;           // 1–28, used when frequency = monthly
  formats:    ExportFormat[];
  recipients: string[];         // email addresses
  enabled:    boolean;
  lastRunAt?:  Date | null;
  nextRunAt:   Date;
  lastStatus?: 'ok' | 'failed' | null;
  lastError?:  string | null;
  createdAt:  Date;
  updatedAt:  Date;
}

export interface IReportScheduleDocument extends IReportSchedule, Document {
  _id: Types.ObjectId;
}

const scheduleSchema = new Schema<IReportScheduleDocument>(
  {
    tenantId:   { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    createdBy:  { type: Schema.Types.ObjectId, ref: 'User',   required: true },
    name:       { type: String, required: true, trim: true, maxlength: 120 },
    uploadId:   { type: Schema.Types.ObjectId, ref: 'Upload', required: true },
    frequency:  { type: String, enum: SCHEDULE_FREQUENCIES, required: true },
    hourUtc:    { type: Number, default: 8, min: 0, max: 23 },
    dayOfWeek:  { type: Number, default: 1, min: 0, max: 6 },
    dayOfMonth: { type: Number, default: 1, min: 1, max: 28 },
    formats:    { type: [String], enum: EXPORT_FORMATS, default: ['pdf'] },
    recipients: { type: [String], default: [] },
    enabled:    { type: Boolean, default: true },
    lastRunAt:  { type: Date, default: null },
    nextRunAt:  { type: Date, required: true, index: true },
    lastStatus: { type: String, enum: ['ok', 'failed'], default: null },
    lastError:  { type: String, default: null },
  },
  {
    timestamps: true,
    toJSON: { transform: (_d, ret: Record<string, unknown>) => { delete ret['__v']; return ret; } },
  }
);

// The scheduler ticks over due schedules — index the fields it queries.
scheduleSchema.index({ enabled: 1, nextRunAt: 1 });

// listSchedules(tenantId) had no index covering it at all — every call was
// a full collection scan across every tenant's schedules.
scheduleSchema.index({ tenantId: 1, createdAt: -1 });

const ReportSchedule = model<IReportScheduleDocument>('ReportSchedule', scheduleSchema);
export default ReportSchedule;
