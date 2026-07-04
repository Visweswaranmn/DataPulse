import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse } from '../utils/apiResponse';
import * as scheduleService from '../services/schedule.service';
import { SCHEDULE_FREQUENCIES, EXPORT_FORMATS } from '../models/ReportSchedule.model';

// GET /api/schedules
export const listSchedules = asyncHandler(async (req: Request, res: Response) => {
  const schedules = await scheduleService.listSchedules(req.user!.tenantId);
  successResponse(res, 'Schedules fetched', {
    schedules,
    options: { frequencies: SCHEDULE_FREQUENCIES, formats: EXPORT_FORMATS },
  });
});

// POST /api/schedules
export const createSchedule = asyncHandler(async (req: Request, res: Response) => {
  const schedule = await scheduleService.createSchedule(req.user!.tenantId, req.user!.userId, req.body);
  successResponse(res, 'Schedule created', { schedule }, 201);
});

// PUT /api/schedules/:id
export const updateSchedule = asyncHandler(async (req: Request, res: Response) => {
  const schedule = await scheduleService.updateSchedule(req.params.id, req.user!.tenantId, req.body);
  successResponse(res, 'Schedule updated', { schedule });
});

// DELETE /api/schedules/:id
export const deleteSchedule = asyncHandler(async (req: Request, res: Response) => {
  await scheduleService.deleteSchedule(req.params.id, req.user!.tenantId);
  successResponse(res, 'Schedule deleted');
});

// POST /api/schedules/:id/run — run now
export const runSchedule = asyncHandler(async (req: Request, res: Response) => {
  const schedule = await scheduleService.runScheduleNow(req.params.id, req.user!.tenantId);
  successResponse(res, 'Schedule executed', { schedule });
});
