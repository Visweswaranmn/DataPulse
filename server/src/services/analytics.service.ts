import Report           from '../models/Report.model';
import Upload           from '../models/Upload.model';
import { downloadFile } from '../config/cloudinary';
import { parseDataset, buildDataProfile } from './csv.service';
import { analyzeDataset } from './ai.service';
import { cache }        from '../config/redis';
import { recordAuditLog } from './audit.service';
import { createNotification } from './notification.service';
import { appEvents, APP_EVENTS } from '../utils/events';
import logger           from '../utils/logger';

const REPORT_CACHE_KEY = (id: string) => `report:${id}`;
const LIST_CACHE_KEY   = (tenantId: string) => `reports:list:${tenantId}`;
const STATS_CACHE_KEY  = (tenantId: string) => `reports:stats:${tenantId}`;
const STATS_CACHE_TTL  = 120; // 2 minutes — aggregation is cheap to recompute but hit on every dashboard load

// ── Generate a report from an upload ──────────────────────────────

export const generateReport = async (
  uploadId:  string,
  tenantId:  string,
  createdBy: string,
  force    = false        // when true, discard any existing ready report and re-run
) => {
  // 1. Load the upload (tenant-scoped)
  const upload = await Upload.findOne({ _id: uploadId, tenantId });
  if (!upload) throw Object.assign(new Error('Upload not found'), { statusCode: 404 });

  if (upload.status !== 'completed') {
    throw Object.assign(
      new Error(`Upload is "${upload.status}" — only completed uploads can be analyzed`),
      { statusCode: 409 }
    );
  }

  // 2. One report per upload — return existing unless caller requested a fresh run
  const existing = await Report.findOne({ uploadId, tenantId });
  if (existing && existing.status === 'ready' && !force) {
    return { report: existing, reused: true };
  }

  // If forcing, bust the report cache so stale data isn't served mid-generation
  if (existing && force) {
    await cache.del(REPORT_CACHE_KEY(existing._id.toString()));
  }

  // 3. Create (or reuse) a report shell in "generating" state
  const report = existing ?? new Report({
    tenantId,
    uploadId,
    createdBy,
    title:  `Analysis of ${upload.originalName}`,
    status: 'generating',
  });
  report.status = 'generating';
  await report.save();

  try {
    // 4. Download + parse the file (CSV or XLSX)
    const buffer  = await downloadFile(upload.s3Key);
    const dataset = await parseDataset(buffer, upload.originalName);

    if (dataset.rows.length === 0) {
      throw Object.assign(new Error('Dataset is empty — nothing to analyze'), { statusCode: 422 });
    }

    // 5. Statistical profile
    const profile = buildDataProfile(dataset);

    // 6. AI analysis (Gemini or local fallback)
    const analysis = await analyzeDataset({
      fileName:   upload.originalName,
      profile,
      columns:    dataset.columns.map(c => ({ name: c.name, dataType: c.dataType })),
      sampleRows: dataset.rows.slice(0, 5),
    });

    // 7. Persist results
    report.summary    = analysis.summary;
    report.insights   = analysis.insights;
    report.anomalies  = analysis.anomalies;
    report.charts     = analysis.charts;
    report.kpis       = profile.kpis ?? [];
    report.industry   = profile.industry ?? 'general';
    report.tokensUsed = analysis.tokensUsed;
    report.rawPrompt  = analysis.prompt;
    report.status     = 'ready';
    report.errorMessage = null as unknown as undefined;
    await report.save();

    // 8. Link report back to the upload + bust caches
    upload.reportId = report._id;
    await upload.save();
    await cache.del(LIST_CACHE_KEY(tenantId), STATS_CACHE_KEY(tenantId));

    logger.info(`Report ${report._id} ready via ${analysis.source} (${analysis.insights.length} insights, ${analysis.anomalies.length} anomalies)`);

    appEvents.emit(APP_EVENTS.REPORT_STATUS, { tenantId, reportId: report._id.toString(), status: 'ready' });
    await createNotification({
      tenantId, userId: createdBy, type: 'report.ready',
      title: 'Report ready', message: `"${report.title}" finished analyzing — ${analysis.insights.length} insights, ${analysis.anomalies.length} anomalies found.`,
      link: `/analytics/reports/${report._id}`,
    }).catch((err) => logger.warn('Failed to notify report ready', { err }));

    // Report-ready email (best-effort — never fails the generation flow)
    void (async () => {
      try {
        const { default: User } = await import('../models/User.model');
        const { sendReportReadyEmail } = await import('./email.service');
        const { shouldSendEmail } = await import('./notification.service');
        const author = await User.findById(createdBy).select('email fullName').lean();
        if (author && await shouldSendEmail(createdBy, 'reports')) {
          await sendReportReadyEmail({
            to:        author.email,
            fullName:  author.fullName,
            title:     report.title,
            insights:  analysis.insights.length,
            anomalies: analysis.anomalies.length,
            reportId:  report._id.toString(),
          });
        }
      } catch (err) { logger.warn('Report-ready email failed', { err }); }
    })();

    return { report, reused: false, source: analysis.source };
  } catch (err) {
    report.status       = 'failed';
    report.errorMessage = err instanceof Error ? err.message : 'Analysis failed';
    await report.save();

    appEvents.emit(APP_EVENTS.REPORT_STATUS, { tenantId, reportId: report._id.toString(), status: 'failed' });
    await createNotification({
      tenantId, userId: createdBy, type: 'report.failed',
      title: 'Report generation failed', message: report.errorMessage,
      link: `/analytics/reports/${report._id}`,
    }).catch(() => null);

    throw err;
  }
};

// ── Get a single report (tenant-scoped, cached) ───────────────────

export const getReport = async (reportId: string, tenantId: string) => {
  const cached = await cache.get(REPORT_CACHE_KEY(reportId));
  if (cached) {
    const parsed = JSON.parse(cached);
    if (parsed.tenantId === tenantId) return parsed;
  }

  const report = await Report.findOne({ _id: reportId, tenantId })
    .populate('uploadId', 'originalName rowCount columnCount')
    .populate('createdBy', 'fullName email')
    .lean();

  if (!report) throw Object.assign(new Error('Report not found'), { statusCode: 404 });

  await cache.set(REPORT_CACHE_KEY(reportId), JSON.stringify(report), 300);
  return report;
};

// ── List reports (paginated, filterable, cached) ──────────────────

export interface ListReportsQuery {
  page?:     number;
  limit?:    number;
  status?:   string;   // 'generating' | 'ready' | 'failed'
  fromDate?: string;   // ISO date — filter createdAt >=
  toDate?:   string;   // ISO date — filter createdAt <=
  search?:   string;   // matches report title (case-insensitive)
}

export const listReports = async (tenantId: string, query: ListReportsQuery = {}) => {
  const page  = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));
  const skip  = (page - 1) * limit;

  // Build the filter
  const filter: Record<string, unknown> = { tenantId };
  if (query.status) filter.status = query.status;
  if (query.search) filter.title = { $regex: query.search, $options: 'i' };

  // Date range on createdAt
  if (query.fromDate || query.toDate) {
    const range: Record<string, Date> = {};
    if (query.fromDate) {
      const from = new Date(query.fromDate);
      if (Number.isNaN(from.getTime())) throw Object.assign(new Error('Invalid fromDate'), { statusCode: 400 });
      range.$gte = from;
    }
    if (query.toDate) {
      const to = new Date(query.toDate);
      if (Number.isNaN(to.getTime())) throw Object.assign(new Error('Invalid toDate'), { statusCode: 400 });
      // include the whole "to" day
      to.setHours(23, 59, 59, 999);
      range.$lte = to;
    }
    filter.createdAt = range;
  }

  // Only cache the canonical request: page 1, default limit, no filters
  const isSimple = page === 1 && limit === 20 &&
    !query.status && !query.fromDate && !query.toDate && !query.search;
  if (isSimple) {
    const cached = await cache.get(LIST_CACHE_KEY(tenantId));
    if (cached) return JSON.parse(cached);
  }

  const [reports, total] = await Promise.all([
    Report.find(filter)
      .select('-insights -anomalies -charts')   // lightweight list — full data via getReport
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('uploadId', 'originalName rowCount')
      .populate('createdBy', 'fullName email')
      .lean(),
    Report.countDocuments(filter),
  ]);

  const result = {
    reports,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };

  if (isSimple) await cache.set(LIST_CACHE_KEY(tenantId), JSON.stringify(result), 60);

  return result;
};

// ── Delete a report ───────────────────────────────────────────────

export const deleteReport = async (reportId: string, tenantId: string, actorId: string) => {
  const report = await Report.findOne({ _id: reportId, tenantId });
  if (!report) throw Object.assign(new Error('Report not found'), { statusCode: 404 });

  // Unlink from the upload so it can be re-analyzed later
  await Upload.updateOne({ _id: report.uploadId, tenantId }, { $unset: { reportId: '' } });

  await Report.deleteOne({ _id: reportId });

  // Bust caches
  await cache.del(REPORT_CACHE_KEY(reportId), LIST_CACHE_KEY(tenantId), STATS_CACHE_KEY(tenantId));

  await recordAuditLog({
    tenantId, actorId, action: 'report.deleted',
    targetType: 'Report', targetId: reportId,
    metadata: { title: report.title },
  });

  return { deleted: true, reportId };
};

// ── Aggregate stats across all reports for a tenant (cached) ──────

export const getReportStats = async (tenantId: string) => {
  const cached = await cache.get(STATS_CACHE_KEY(tenantId));
  if (cached) return JSON.parse(cached);

  const { Types } = await import('mongoose');
  const stats = await Report.aggregate([
    { $match: { tenantId: new Types.ObjectId(tenantId) } },
    {
      $group: {
        _id:           null,
        totalReports:  { $sum: 1 },
        ready:         { $sum: { $cond: [{ $eq: ['$status', 'ready'] },      1, 0] } },
        generating:    { $sum: { $cond: [{ $eq: ['$status', 'generating'] }, 1, 0] } },
        failed:        { $sum: { $cond: [{ $eq: ['$status', 'failed'] },     1, 0] } },
        totalInsights: { $sum: { $size: { $ifNull: ['$insights', []] } } },
        totalAnomalies:{ $sum: { $size: { $ifNull: ['$anomalies', []] } } },
        totalTokens:   { $sum: { $ifNull: ['$tokensUsed', 0] } },
      },
    },
  ]);

  const result = stats[0] ?? {
    totalReports: 0, ready: 0, generating: 0, failed: 0,
    totalInsights: 0, totalAnomalies: 0, totalTokens: 0,
  };

  await cache.set(STATS_CACHE_KEY(tenantId), JSON.stringify(result), STATS_CACHE_TTL);
  return result;
};
