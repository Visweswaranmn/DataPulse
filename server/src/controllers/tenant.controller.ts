import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as tenantService from '../services/tenant.service';
import * as auditService from '../services/audit.service';

// GET /api/tenants/me
export const getMyTenant = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await tenantService.getTenantDetails(req.user!.tenantId);
  successResponse(res, 'Workspace fetched', { tenant });
});

// PATCH /api/tenants/me
export const updateMyTenant = asyncHandler(async (req: Request, res: Response) => {
  const { name, logoUrl, settings } = req.body;

  if (!name && logoUrl === undefined && !settings) {
    errorResponse(res, 'Nothing to update', 400);
    return;
  }

  const tenant = await tenantService.updateTenant(req.user!.tenantId, {
    name,
    logoUrl,
    settings,
  }, req.user!.userId);

  successResponse(res, 'Workspace updated', { tenant });
});

// DELETE /api/tenants/me
export const deleteMyTenant = asyncHandler(async (req: Request, res: Response) => {
  await tenantService.deactivateTenant(req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Workspace deactivated. All members have been logged out.');
});

// GET /api/tenants/me/subscription
export const getMySubscription = asyncHandler(async (req: Request, res: Response) => {
  const subscription = await tenantService.getTenantSubscription(req.user!.tenantId);
  successResponse(res, 'Subscription fetched', { subscription });
});

// GET /api/tenants/me/audit-logs
export const getMyAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const result = await auditService.listAuditLogs(req.user!.tenantId, {
    page:   Number(req.query.page)  || 1,
    limit:  Number(req.query.limit) || 50,
    action: req.query.action as string | undefined,
  });
  successResponse(res, 'Audit logs fetched', result);
});
