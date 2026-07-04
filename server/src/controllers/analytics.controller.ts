import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as analyticsService from '../services/analytics.service';
import * as exportService from '../services/export.service';
import { recordAuditLog } from '../services/audit.service';
import Report from '../models/Report.model';

// POST /api/analytics/generate/:uploadId?force=true
// Runs the AI analysis pipeline on a completed upload and saves a Report.
// Pass ?force=true to discard any existing (possibly corrupted) report and re-run from scratch.
export const generateReport = asyncHandler(async (req: Request, res: Response) => {
  const force = req.query.force === 'true';
  const { report, reused, source } = await analyticsService.generateReport(
    req.params.uploadId,
    req.user!.tenantId,
    req.user!.userId,
    force
  );

  const message = reused
    ? 'Report already exists for this upload'
    : `Report generated via ${source}`;

  successResponse(res, message, { report, reused: !!reused }, reused ? 200 : 201);
});

// GET /api/analytics/reports
export const listReports = asyncHandler(async (req: Request, res: Response) => {
  const result = await analyticsService.listReports(req.user!.tenantId, {
    page:     Number(req.query.page)  || 1,
    limit:    Number(req.query.limit) || 20,
    status:   req.query.status   as string | undefined,
    fromDate: req.query.fromDate as string | undefined,
    toDate:   req.query.toDate   as string | undefined,
    search:   req.query.search   as string | undefined,
  });
  successResponse(res, 'Reports fetched', result);
});

// GET /api/analytics/reports/stats
export const getReportStats = asyncHandler(async (req: Request, res: Response) => {
  const stats = await analyticsService.getReportStats(req.user!.tenantId);
  successResponse(res, 'Report stats fetched', { stats });
});

// GET /api/analytics/reports/:id
export const getReport = asyncHandler(async (req: Request, res: Response) => {
  const report = await analyticsService.getReport(req.params.id, req.user!.tenantId);
  successResponse(res, 'Report fetched', { report });
});

// DELETE /api/analytics/reports/:id
export const deleteReport = asyncHandler(async (req: Request, res: Response) => {
  const result = await analyticsService.deleteReport(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Report deleted', { result });
});

// GET /api/analytics/reports/:id/export?format=pdf|excel
const safeFileName = (title: string) => title.replace(/[^a-z0-9]/gi, '_').toLowerCase();

export const exportReport = asyncHandler(async (req: Request, res: Response) => {
  const format = String(req.query.format ?? 'pdf').toLowerCase();
  if (format !== 'pdf' && format !== 'excel') {
    errorResponse(res, 'format must be "pdf" or "excel"', 400);
    return;
  }

  const report = await Report.findOne({ _id: req.params.id, tenantId: req.user!.tenantId });
  if (!report) {
    errorResponse(res, 'Report not found', 404);
    return;
  }
  if (report.status !== 'ready') {
    errorResponse(res, `Report is "${report.status}" — only ready reports can be exported`, 409);
    return;
  }

  const fileBase = safeFileName(report.title);

  void recordAuditLog({
    tenantId: req.user!.tenantId, actorId: req.user!.userId, action: 'report.exported',
    targetType: 'Report', targetId: report._id.toString(), metadata: { format, title: report.title },
  });

  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileBase}_report.pdf"`);
    const doc = exportService.buildReportPdf(report);
    doc.pipe(res);
    return;
  }

  const buffer = await exportService.buildReportExcel(report);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fileBase}_report.xlsx"`);
  res.send(Buffer.from(buffer));
});
