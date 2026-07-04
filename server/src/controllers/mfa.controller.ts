import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as mfaService from '../services/mfa.service';

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

// GET /api/auth/mfa/status
export const getStatus = asyncHandler(async (req: Request, res: Response) => {
  const status = await mfaService.getStatus(req.user!.userId);
  successResponse(res, 'MFA status', status);
});

// POST /api/auth/mfa/setup — returns a pending secret + QR to scan
export const setup = asyncHandler(async (req: Request, res: Response) => {
  const setupData = await mfaService.beginSetup(req.user!.userId);
  successResponse(res, 'Scan the QR code with your authenticator app', setupData);
});

// POST /api/auth/mfa/enable  { code } — confirms setup, returns recovery codes ONCE
export const enable = asyncHandler(async (req: Request, res: Response) => {
  const { code } = req.body as { code?: unknown };
  if (!isNonEmptyString(code)) {
    errorResponse(res, 'A verification code is required', 400);
    return;
  }
  const { recoveryCodes } = await mfaService.enable(req.user!.userId, code);
  successResponse(res, 'Two-factor authentication enabled', { recoveryCodes });
});

// POST /api/auth/mfa/disable  { code }
export const disable = asyncHandler(async (req: Request, res: Response) => {
  const { code } = req.body as { code?: unknown };
  if (!isNonEmptyString(code)) {
    errorResponse(res, 'A verification or recovery code is required', 400);
    return;
  }
  await mfaService.disable(req.user!.userId, code);
  successResponse(res, 'Two-factor authentication disabled');
});

// POST /api/auth/mfa/recovery-codes  { code } — regenerate (invalidates old codes)
export const regenerateRecoveryCodes = asyncHandler(async (req: Request, res: Response) => {
  const { code } = req.body as { code?: unknown };
  if (!isNonEmptyString(code)) {
    errorResponse(res, 'A verification code is required', 400);
    return;
  }
  const { recoveryCodes } = await mfaService.regenerateRecoveryCodes(req.user!.userId, code);
  successResponse(res, 'New recovery codes generated', { recoveryCodes });
});
