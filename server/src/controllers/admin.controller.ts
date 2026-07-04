import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as adminService from '../services/admin.service';
import * as auditService from '../services/audit.service';
import type { TenantPlan } from '../models/Tenant.model';

const VALID_PLANS: TenantPlan[] = ['free', 'pro', 'enterprise'];

// GET /api/admin/stats
export const getStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await adminService.getPlatformStats();
  successResponse(res, 'Platform stats fetched', stats);
});

// GET /api/admin/revenue
export const getRevenue = asyncHandler(async (_req: Request, res: Response) => {
  const revenue = await adminService.getRevenueAnalytics();
  successResponse(res, 'Revenue analytics fetched', revenue);
});

// GET /api/admin/tenants?page=&limit=&search=&plan=&status=
export const getTenants = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, search, plan, status } = req.query as Record<string, string | undefined>;

  if (plan && !VALID_PLANS.includes(plan as TenantPlan)) {
    errorResponse(res, `plan must be one of: ${VALID_PLANS.join(', ')}`, 400);
    return;
  }
  if (status && status !== 'active' && status !== 'suspended') {
    errorResponse(res, 'status must be "active" or "suspended"', 400);
    return;
  }

  const result = await adminService.listTenants({
    page:   page ? Math.max(1, parseInt(page, 10) || 1) : 1,
    limit:  limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 20)) : 20,
    search,
    plan:   plan as TenantPlan | undefined,
    status: status as 'active' | 'suspended' | undefined,
  });

  successResponse(res, 'Tenants fetched', result);
});

// GET /api/admin/tenants/:id
export const getTenantDetail = asyncHandler(async (req: Request, res: Response) => {
  const detail = await adminService.getTenantDetail(req.params.id);
  successResponse(res, 'Tenant detail fetched', detail);
});

// GET /api/admin/tenants/:id/audit-logs — platform admin can inspect any tenant's history
export const getTenantAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const result = await auditService.listAuditLogs(req.params.id, {
    page:  Number(req.query.page)  || 1,
    limit: Number(req.query.limit) || 50,
  });
  successResponse(res, 'Audit logs fetched', result);
});

// PATCH /api/admin/tenants/:id/suspend
export const suspendTenant = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await adminService.setTenantActive(req.params.id, false, req.user!.userId);
  successResponse(res, 'Tenant suspended', { tenant });
});

// PATCH /api/admin/tenants/:id/activate
export const activateTenant = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await adminService.setTenantActive(req.params.id, true, req.user!.userId);
  successResponse(res, 'Tenant activated', { tenant });
});

// DELETE /api/admin/tenants/:id
export const removeTenant = asyncHandler(async (req: Request, res: Response) => {
  await adminService.deleteTenant(req.params.id, req.user!.userId);
  successResponse(res, 'Tenant and all associated data deleted');
});
