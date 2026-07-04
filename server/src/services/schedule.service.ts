import ReportSchedule, {
  type ScheduleFrequency, type ExportFormat,
  SCHEDULE_FREQUENCIES, EXPORT_FORMATS,
} from '../models/ReportSchedule.model';
import Upload from '../models/Upload.model';
import Report from '../models/Report.model';
import { generateReport } from './analytics.service';
import { buildReportPdfBuffer, buildReportExcel, buildReportCsv } from './export.service';
import { sendScheduledReportEmail, type EmailAttachment } from './email.service';
import logger from '../utils/logger';

// ── Next-run computation (all times in UTC) ───────────────────────

export const computeNextRun = (
  frequency:  ScheduleFrequency,
  hourUtc:    number,
  dayOfWeek:  number,
  dayOfMonth: number,
  from:       Date = new Date()
): Date => {
  const next = new Date(from);
  next.setUTCMinutes(0, 0, 0);
  next.setUTCHours(hourUtc);

  if (frequency === 'daily') {
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }

  if (frequency === 'weekly') {
    const delta = (dayOfWeek - next.getUTCDay() + 7) % 7;
    next.setUTCDate(next.getUTCDate() + delta);
    if (next <= from) next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }

  // monthly — clamp day to 1–28 (set at model level) so every month has it
  next.setUTCDate(dayOfMonth);
  if (next <= from) next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

// ── Validation helpers ────────────────────────────────────────────

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export interface ScheduleInput {
  name?:       string;
  uploadId?:   string;
  frequency?:  ScheduleFrequency;
  hourUtc?:    number;
  dayOfWeek?:  number;
  dayOfMonth?: number;
  formats?:    ExportFormat[];
  recipients?: string[];
  enabled?:    boolean;
}

const sanitize = (input: ScheduleInput) => {
  const formats = Array.isArray(input.formats)
    ? input.formats.filter((f): f is ExportFormat => (EXPORT_FORMATS as readonly string[]).includes(f))
    : [];
  const recipients = Array.isArray(input.recipients)
    ? input.recipients.map(r => String(r).trim().toLowerCase()).filter(r => EMAIL_RE.test(r))
    : [];
  return { formats, recipients };
};

// ── CRUD ──────────────────────────────────────────────────────────

export const createSchedule = async (tenantId: string, userId: string, input: ScheduleInput) => {
  if (!input.name?.trim())  throw Object.assign(new Error('A schedule name is required'), { statusCode: 400 });
  if (!input.uploadId)      throw Object.assign(new Error('A dataset (uploadId) is required'), { statusCode: 400 });
  if (!input.frequency || !SCHEDULE_FREQUENCIES.includes(input.frequency))
    throw Object.assign(new Error('frequency must be daily, weekly, or monthly'), { statusCode: 400 });

  // The dataset must belong to this tenant.
  const upload = await Upload.findOne({ _id: input.uploadId, tenantId });
  if (!upload) throw Object.assign(new Error('Dataset not found'), { statusCode: 404 });

  const { formats, recipients } = sanitize(input);
  if (formats.length === 0)    throw Object.assign(new Error('Select at least one export format'), { statusCode: 400 });
  if (recipients.length === 0) throw Object.assign(new Error('Add at least one valid recipient email'), { statusCode: 400 });

  const hourUtc    = Math.min(23, Math.max(0, input.hourUtc ?? 8));
  const dayOfWeek  = Math.min(6, Math.max(0, input.dayOfWeek ?? 1));
  const dayOfMonth = Math.min(28, Math.max(1, input.dayOfMonth ?? 1));

  const schedule = await ReportSchedule.create({
    tenantId, createdBy: userId,
    name: input.name.trim(), uploadId: input.uploadId,
    frequency: input.frequency, hourUtc, dayOfWeek, dayOfMonth,
    formats, recipients,
    enabled: input.enabled !== false,
    nextRunAt: computeNextRun(input.frequency, hourUtc, dayOfWeek, dayOfMonth),
  });

  logger.info(`Report schedule created: ${schedule._id} (${schedule.frequency})`);
  return schedule;
};

export const listSchedules = (tenantId: string) =>
  // No pagination UI for this list — capped defensively rather than left
  // fully unbounded (realistic per-tenant schedule counts are small).
  ReportSchedule.find({ tenantId })
    .sort({ createdAt: -1 })
    .populate('uploadId', 'originalName')
    .populate('createdBy', 'fullName email')
    .limit(500)
    .lean();

export const updateSchedule = async (id: string, tenantId: string, input: ScheduleInput) => {
  const schedule = await ReportSchedule.findOne({ _id: id, tenantId });
  if (!schedule) throw Object.assign(new Error('Schedule not found'), { statusCode: 404 });

  if (input.name?.trim())   schedule.name = input.name.trim();
  if (input.frequency && SCHEDULE_FREQUENCIES.includes(input.frequency)) schedule.frequency = input.frequency;
  if (typeof input.hourUtc    === 'number') schedule.hourUtc    = Math.min(23, Math.max(0, input.hourUtc));
  if (typeof input.dayOfWeek  === 'number') schedule.dayOfWeek  = Math.min(6, Math.max(0, input.dayOfWeek));
  if (typeof input.dayOfMonth === 'number') schedule.dayOfMonth = Math.min(28, Math.max(1, input.dayOfMonth));
  if (typeof input.enabled    === 'boolean') schedule.enabled   = input.enabled;

  const { formats, recipients } = sanitize(input);
  if (input.formats    && formats.length)    schedule.formats    = formats;
  if (input.recipients && recipients.length) schedule.recipients = recipients;

  // Recompute the next run whenever the cadence changes.
  schedule.nextRunAt = computeNextRun(schedule.frequency, schedule.hourUtc, schedule.dayOfWeek, schedule.dayOfMonth);
  await schedule.save();
  return schedule;
};

export const deleteSchedule = async (id: string, tenantId: string) => {
  const result = await ReportSchedule.deleteOne({ _id: id, tenantId });
  if (result.deletedCount === 0) throw Object.assign(new Error('Schedule not found'), { statusCode: 404 });
};

// ── Execution ─────────────────────────────────────────────────────

const FORMAT_META: Record<ExportFormat, { ext: string; contentType: string }> = {
  pdf:   { ext: 'pdf',  contentType: 'application/pdf' },
  excel: { ext: 'xlsx', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  csv:   { ext: 'csv',  contentType: 'text/csv' },
};

const safeName = (t: string) => t.replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 40);

/** Run one schedule now: (re)generate the report, build the requested exports,
 *  and email them to every recipient. Records status; never throws to the ticker. */
export const runSchedule = async (scheduleId: string): Promise<void> => {
  const schedule = await ReportSchedule.findById(scheduleId);
  if (!schedule) return;

  try {
    // Regenerate the report from the dataset so the delivery is always fresh.
    const { report } = await generateReport(
      schedule.uploadId.toString(), schedule.tenantId.toString(), schedule.createdBy.toString(), true
    );
    const full = await Report.findById(report._id).lean();
    if (!full) throw new Error('Report not found after generation');

    // Build the requested export attachments.
    const attachments: EmailAttachment[] = [];
    const base = safeName(full.title);
    for (const fmt of schedule.formats) {
      const meta = FORMAT_META[fmt];
      let content: Buffer;
      if (fmt === 'pdf')        content = await buildReportPdfBuffer(full);
      else if (fmt === 'excel') content = Buffer.from(await buildReportExcel(full));
      else                      content = Buffer.from(buildReportCsv(full), 'utf-8');
      attachments.push({ filename: `${base}_report.${meta.ext}`, content, contentType: meta.contentType });
    }

    // Deliver to each recipient (best-effort per address).
    for (const to of schedule.recipients) {
      await sendScheduledReportEmail({
        to, scheduleName: schedule.name, reportTitle: full.title,
        frequency: schedule.frequency, reportId: full._id.toString(), attachments,
      });
    }

    schedule.lastRunAt  = new Date();
    schedule.lastStatus = 'ok';
    schedule.lastError  = null;
    logger.info(`Schedule ${scheduleId} delivered to ${schedule.recipients.length} recipient(s)`);
  } catch (err) {
    schedule.lastRunAt  = new Date();
    schedule.lastStatus = 'failed';
    schedule.lastError  = err instanceof Error ? err.message : 'Unknown error';
    logger.error(`Schedule ${scheduleId} failed`, { err });
  } finally {
    // Always advance nextRunAt so a failing schedule doesn't tight-loop.
    schedule.nextRunAt = computeNextRun(schedule.frequency, schedule.hourUtc, schedule.dayOfWeek, schedule.dayOfMonth);
    await schedule.save();
  }
};

/** Admin/UI "run now" — ignores nextRunAt but still records status + reschedules. */
export const runScheduleNow = async (id: string, tenantId: string) => {
  const schedule = await ReportSchedule.findOne({ _id: id, tenantId });
  if (!schedule) throw Object.assign(new Error('Schedule not found'), { statusCode: 404 });
  await runSchedule(schedule._id.toString());
  return ReportSchedule.findById(id).lean();
};

/** Ticker entry point — runs every due, enabled schedule. Called by the scheduler. */
export const runDueSchedules = async (): Promise<void> => {
  const due = await ReportSchedule.find({ enabled: true, nextRunAt: { $lte: new Date() } }).select('_id').lean();
  if (due.length === 0) return;
  logger.info(`Scheduler: running ${due.length} due report schedule(s)`);
  for (const s of due) await runSchedule(s._id.toString());
};
