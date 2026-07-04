import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse } from '../utils/apiResponse';
import * as auditService from '../services/audit.service';
import { AUDIT_ACTIONS } from '../models/AuditLog.model';

const parseQuery = (req: Request): auditService.ListAuditLogsQuery => ({
  page:     Number(req.query.page)  || 1,
  limit:    Number(req.query.limit) || 50,
  action:   typeof req.query.action   === 'string' ? req.query.action   : undefined,
  actorId:  typeof req.query.actorId  === 'string' ? req.query.actorId  : undefined,
  fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
  toDate:   typeof req.query.toDate   === 'string' ? req.query.toDate   : undefined,
});

// GET /api/audit — paginated, filtered audit trail (admin-only)
export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const result = await auditService.listAuditLogs(req.user!.tenantId, parseQuery(req));
  successResponse(res, 'Audit logs fetched', result);
});

// GET /api/audit/filters — filter options (actions + actors) for the viewer
export const getAuditFilters = asyncHandler(async (req: Request, res: Response) => {
  const actors = await auditService.listAuditActors(req.user!.tenantId);
  successResponse(res, 'Audit filters', { actions: AUDIT_ACTIONS, actors });
});

// GET /api/audit/export — full CSV of the filtered trail (admin-only)
export const exportAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const csv = await auditService.exportAuditLogsCsv(req.user!.tenantId, parseQuery(req));
  const filename = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});
