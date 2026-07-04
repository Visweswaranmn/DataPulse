import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as dashboardService from '../services/dashboardConfig.service';

// GET /api/dashboards — list (auto-seeds a default on first visit)
export const listDashboards = asyncHandler(async (req: Request, res: Response) => {
  const result = await dashboardService.listDashboards(req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Dashboards fetched', result);
});

// POST /api/dashboards  { name }
export const createDashboard = asyncHandler(async (req: Request, res: Response) => {
  const { name } = req.body as { name?: unknown };
  if (typeof name !== 'string' || !name.trim()) {
    errorResponse(res, 'name is required', 400);
    return;
  }
  const dashboard = await dashboardService.createDashboard(req.user!.tenantId, req.user!.userId, name);
  successResponse(res, 'Dashboard created', { dashboard }, 201);
});

// PUT /api/dashboards/:id  { name?, widgets?, isDefault? }
export const updateDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await dashboardService.updateDashboard(
    req.params.id, req.user!.tenantId, req.user!.userId, req.body
  );
  successResponse(res, 'Dashboard updated', { dashboard });
});

// POST /api/dashboards/:id/reset — restore default widget layout
export const resetDashboard = asyncHandler(async (req: Request, res: Response) => {
  const dashboard = await dashboardService.resetDashboard(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Dashboard reset to default layout', { dashboard });
});

// DELETE /api/dashboards/:id
export const deleteDashboard = asyncHandler(async (req: Request, res: Response) => {
  await dashboardService.deleteDashboard(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Dashboard deleted');
});
