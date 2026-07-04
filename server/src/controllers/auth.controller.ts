import type { Request, Response } from 'express';
import asyncHandler                from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as authService            from '../services/auth.service';
import * as mfaService             from '../services/mfa.service';
import * as sessionService         from '../services/session.service';
import { recordAuditLog }          from '../services/audit.service';
import { isEmailConfigured }       from '../services/email.service';
import { verifyMfaChallengeToken, verifyRefreshToken } from '../utils/jwt';
import { ROLE_PERMISSION_SETS }    from '../config/permissions';
import type { UserRole }           from '../models/User.model';

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge:   30 * 24 * 60 * 60 * 1000, // 30 days
  path:     '/api/auth',
};

/**
 * Type guard for request body fields. Without this, a crafted payload like
 * {"email": {"$ne": null}} survives the mongo-sanitize middleware as `{}`
 * (still truthy) and crashes downstream `.toLowerCase()` calls with a 500
 * instead of a clean 400 — every string field read from req.body must be
 * checked with this, not just `if (!field)`.
 */
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

// POST /api/auth/register
export const register = asyncHandler(async (req: Request, res: Response) => {
  const { fullName, email, companyName, password, confirmPassword } = req.body;

  if (!isNonEmptyString(fullName) || !isNonEmptyString(email) ||
      !isNonEmptyString(companyName) || !isNonEmptyString(password)) {
    errorResponse(res, 'All fields are required', 400);
    return;
  }

  if (password !== confirmPassword) {
    errorResponse(res, 'Passwords do not match', 400);
    return;
  }

  if (password.length < 8) {
    errorResponse(res, 'Password must be at least 8 characters', 400);
    return;
  }

  const { user } = await authService.registerUser({ fullName, email, companyName, password });

  const sessionId = await sessionService.createSession(user.tenantId, user.id, req);
  const tokens    = authService.issueSessionTokens(user, sessionId);

  res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);

  successResponse(res, 'Account created successfully', { user, token: tokens.accessToken }, 201);
});

// POST /api/auth/login
export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
    errorResponse(res, 'Email and password are required', 400);
    return;
  }

  const result = await authService.loginUser(email, password);

  // 2FA enabled — return a challenge instead of a session. No refresh cookie
  // is set until the second factor is verified.
  if (result.mfaRequired) {
    successResponse(res, 'Two-factor verification required', {
      mfaRequired: true,
      mfaToken:    result.mfaToken,
    });
    return;
  }

  const sessionId = await sessionService.createSession(result.user.tenantId, result.user.id, req);
  const tokens    = authService.issueSessionTokens(result.user, sessionId);

  void recordAuditLog({ tenantId: result.user.tenantId, actorId: result.user.id, action: 'auth.login', metadata: { method: 'password' } });

  res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
  successResponse(res, 'Login successful', { user: result.user, token: tokens.accessToken });
});

// POST /api/auth/mfa/verify-login  { mfaToken, code }
// Second step of a 2FA login: exchanges a valid TOTP/recovery code for a session.
export const verifyMfaLogin = asyncHandler(async (req: Request, res: Response) => {
  const { mfaToken, code } = req.body as { mfaToken?: unknown; code?: unknown };

  if (!isNonEmptyString(mfaToken) || !isNonEmptyString(code)) {
    errorResponse(res, 'mfaToken and code are required', 400);
    return;
  }

  let userId: string;
  try {
    userId = verifyMfaChallengeToken(mfaToken).userId;
  } catch {
    errorResponse(res, 'Verification session expired — please sign in again', 401);
    return;
  }

  const ok = await mfaService.verifyLoginCode(userId, code);
  if (!ok) {
    errorResponse(res, 'Invalid authentication code', 401);
    return;
  }

  const { user } = await authService.completeMfaLogin(userId);
  const sessionId = await sessionService.createSession(user.tenantId, user.id, req);
  const tokens    = authService.issueSessionTokens(user, sessionId);

  void recordAuditLog({ tenantId: user.tenantId, actorId: user.id, action: 'auth.login', metadata: { method: '2fa' } });

  res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
  successResponse(res, 'Login successful', { user, token: tokens.accessToken });
});

// POST /api/auth/logout
export const logout = asyncHandler(async (req: Request, res: Response) => {
  // Revoke the current device session so its refresh token stops working.
  const rt = req.cookies?.refreshToken;
  if (rt) {
    try {
      const payload = verifyRefreshToken(rt);
      if (payload.sessionId) {
        await sessionService.revokeSession(payload.userId, payload.sessionId);
      }
      void recordAuditLog({ tenantId: payload.tenantId, actorId: payload.userId, action: 'auth.logout' });
    } catch {
      // expired/invalid refresh token — nothing to revoke
    }
  }
  res.clearCookie('refreshToken', { path: '/api/auth' });
  successResponse(res, 'Logged out successfully');
});

// POST /api/auth/refresh
export const refresh = asyncHandler(async (req: Request, res: Response) => {
  // Accept token from cookie or Authorization header (for mobile clients)
  const token =
    req.cookies?.refreshToken ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null);

  if (!token) {
    errorResponse(res, 'No refresh token provided', 401);
    return;
  }

  const { user, tokens } = await authService.refreshTokens(token);

  res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);

  successResponse(res, 'Tokens refreshed', { user, token: tokens.accessToken });
});

// GET /api/auth/me  (protected)
export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getMe(req.user!.userId);
  successResponse(res, 'User profile fetched', { user });
});

// GET /api/auth/permissions  — returns the full permission set for the current user's role
export const getMyPermissions = asyncHandler(async (req: Request, res: Response) => {
  const role        = req.user!.role as UserRole;
  const permissions = Array.from(ROLE_PERMISSION_SETS[role] ?? []);
  successResponse(res, 'Permissions fetched', { role, permissions });
});

// POST /api/auth/forgot-password  { email }
// Always returns 200 with the same message whether or not the email exists,
// so the endpoint can't be used to enumerate registered accounts.
export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body as { email?: unknown };

  if (!isNonEmptyString(email)) {
    errorResponse(res, 'Email is required', 400);
    return;
  }

  await authService.requestPasswordReset(email);
  // emailConfigured doesn't reveal whether THIS account exists (it's a
  // system-wide constant, not account-specific) — safe to expose alongside
  // the deliberately-vague message above, and lets the UI be honest about
  // whether a reset email can actually arrive in this deployment.
  successResponse(res, 'If an account exists for that email, a reset link has been sent.', {
    emailConfigured: isEmailConfigured(),
  });
});

// POST /api/auth/reset-password  { token, password }
export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = req.body as { token?: unknown; password?: unknown };

  if (!isNonEmptyString(token) || !isNonEmptyString(password)) {
    errorResponse(res, 'token and password are required', 400);
    return;
  }

  await authService.resetPassword(token, password);
  successResponse(res, 'Password reset successfully — you can now sign in');
});

// GET /api/auth/verify-email/:token
export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.verifyEmail(req.params.token);
  successResponse(res, 'Email verified successfully', { user });
});

// POST /api/auth/resend-verification  (protected)
export const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  await authService.resendVerificationEmail(req.user!.userId);
  successResponse(res, 'Verification email sent');
});

// POST /api/auth/change-password  { currentPassword, newPassword }  (protected)
export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: unknown; newPassword?: unknown };

  if (!isNonEmptyString(currentPassword) || !isNonEmptyString(newPassword)) {
    errorResponse(res, 'currentPassword and newPassword are required', 400);
    return;
  }

  await authService.changePassword(req.user!.userId, currentPassword, newPassword);
  successResponse(res, 'Password changed successfully');
});
