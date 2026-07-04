import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse } from '../utils/apiResponse';
import * as sessionService from '../services/session.service';

// GET /api/auth/sessions — list the caller's active device sessions
export const listSessions = asyncHandler(async (req: Request, res: Response) => {
  const sessions = await sessionService.listSessions(req.user!.userId, req.user!.sessionId);
  successResponse(res, 'Active sessions', { sessions });
});

// DELETE /api/auth/sessions/:id — sign out a specific device
export const revokeSession = asyncHandler(async (req: Request, res: Response) => {
  await sessionService.revokeSession(req.user!.userId, req.params.id);
  successResponse(res, 'Session signed out');
});

// POST /api/auth/sessions/revoke-others — sign out every other device
export const revokeOtherSessions = asyncHandler(async (req: Request, res: Response) => {
  const result = await sessionService.revokeOtherSessions(req.user!.userId, req.user!.sessionId);
  successResponse(res, `Signed out ${result.revoked} other device(s)`, result);
});
