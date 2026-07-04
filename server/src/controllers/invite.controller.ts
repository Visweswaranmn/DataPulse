import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as inviteService from '../services/invite.service';
import { issueSessionTokens } from '../services/auth.service';
import { createSession } from '../services/session.service';
import { recordAuditLog } from '../services/audit.service';
import type { InviteRole } from '../models/Invite.model';

const VALID_ROLES: InviteRole[] = ['admin', 'editor', 'viewer'];

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge:   30 * 24 * 60 * 60 * 1000, // 30 days
  path:     '/api/auth',
};

// ── Invite management ─────────────────────────────────────────────

// POST /api/invites
export const sendInvite = asyncHandler(async (req: Request, res: Response) => {
  const { email, role } = req.body as { email?: unknown; role?: unknown };

  if (typeof email !== 'string' || !email) { errorResponse(res, 'email is required', 400); return; }
  if (!role || !VALID_ROLES.includes(role as InviteRole)) {
    errorResponse(res, `role must be one of: ${VALID_ROLES.join(', ')}`, 400);
    return;
  }

  const invite = await inviteService.sendInvite({
    tenantId:  req.user!.tenantId,
    invitedBy: req.user!.userId,
    email:     email.toLowerCase().trim(),
    role:      role as InviteRole,
  });

  successResponse(res, 'Invitation sent', { invite }, 201);
});

// GET /api/invites/:id/link — regenerate the accept link for an existing pending invite
// (powers the "Copy Invite Link" UI action, for invites sent before the admin checks back in)
export const getInviteLink = asyncHandler(async (req: Request, res: Response) => {
  const link = await inviteService.getInviteLink(req.params.id, req.user!.tenantId);
  successResponse(res, 'Invite link fetched', link);
});

// GET /api/invites
export const listInvites = asyncHandler(async (req: Request, res: Response) => {
  const invites = await inviteService.listInvites(req.user!.tenantId);
  successResponse(res, 'Invites fetched', { invites, count: invites.length });
});

// DELETE /api/invites/:id
export const revokeInvite = asyncHandler(async (req: Request, res: Response) => {
  const invite = await inviteService.revokeInvite(req.params.id, req.user!.tenantId, req.user!.userId);
  successResponse(res, 'Invite revoked', { invite });
});

// ── Public accept flow ────────────────────────────────────────────

// GET /api/invites/verify/:token  — no auth, called by frontend to render the accept form
export const verifyToken = asyncHandler(async (req: Request, res: Response) => {
  const info = await inviteService.verifyInviteToken(req.params.token);
  successResponse(res, 'Invite is valid', { invite: info });
});

// POST /api/invites/accept/:token — no auth, creates account and logs user in
export const acceptInvite = asyncHandler(async (req: Request, res: Response) => {
  const { fullName, password } = req.body as { fullName?: unknown; password?: unknown };

  const result = await inviteService.acceptInvite({
    token:    req.params.token,
    fullName: typeof fullName === 'string' ? fullName : undefined,
    password: typeof password === 'string' ? password : undefined,
  });

  // Same session-bound token issuance as every other login path
  // (password/2FA/OAuth) — creates a device session so this sign-in shows
  // up in Session Management, and issues both an access and refresh token.
  const sessionId = await createSession(result.user.tenantId, result.user.id, req);
  const tokens    = issueSessionTokens(result.user, sessionId);

  void recordAuditLog({
    tenantId: result.user.tenantId, actorId: result.user.id, action: 'auth.login',
    metadata: { method: 'invite_accept', isNewUser: result.isNewUser },
  });

  res.cookie('refreshToken', tokens.refreshToken, REFRESH_COOKIE_OPTIONS);
  successResponse(res, 'Invite accepted — welcome to the workspace!', {
    user:   result.user,
    tenant: result.tenant,
    token:  tokens.accessToken,
  });
});

// ── Member management ─────────────────────────────────────────────

// GET /api/invites/members
export const listMembers = asyncHandler(async (req: Request, res: Response) => {
  const members = await inviteService.listMembers(req.user!.tenantId);
  successResponse(res, 'Members fetched', { members, count: members.length });
});

// PATCH /api/invites/members/:userId/role
export const updateMemberRole = asyncHandler(async (req: Request, res: Response) => {
  const { role } = req.body as { role?: string };

  if (!role || !VALID_ROLES.includes(role as InviteRole)) {
    errorResponse(res, `role must be one of: ${VALID_ROLES.join(', ')}`, 400);
    return;
  }

  const result = await inviteService.updateMemberRole(
    req.user!.tenantId,
    req.params.userId,
    role as InviteRole,
    req.user!.userId,
  );

  successResponse(res, 'Member role updated', { result });
});

// DELETE /api/invites/members/:userId
export const removeMember = asyncHandler(async (req: Request, res: Response) => {
  const result = await inviteService.removeMember(
    req.user!.tenantId,
    req.params.userId,
    req.user!.userId,
  );
  successResponse(res, 'Member removed from workspace', { result });
});
