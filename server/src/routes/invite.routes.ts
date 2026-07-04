import { Router } from 'express';
import authenticate              from '../middleware/auth.middleware';
import attachTenant              from '../middleware/tenant.middleware';
import { requirePermission }     from '../middleware/rbac.middleware';
import { requireMemberQuota }    from '../middleware/billing.middleware';
import { PERMISSIONS }           from '../config/permissions';
import * as ic                   from '../controllers/invite.controller';

const router = Router();

// ── Public: token IS the credential — no JWT required ─────────────
router.get( '/verify/:token',  ic.verifyToken);
router.post('/accept/:token',  ic.acceptInvite);

// ── Read — all authenticated members ──────────────────────────────
router.get(
  '/members',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.MEMBERS_READ),
  ic.listMembers
);

router.get(
  '/',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.INVITES_READ),
  ic.listInvites
);

// ── Write — admin only ─────────────────────────────────────────────
router.post(
  '/',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.MEMBERS_INVITE),
  requireMemberQuota,
  ic.sendInvite
);

router.delete(
  '/:id',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.INVITES_MANAGE),
  ic.revokeInvite
);

// Regenerating a live accept link is as sensitive as revoking — same permission tier
router.get(
  '/:id/link',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.INVITES_MANAGE),
  ic.getInviteLink
);

router.patch(
  '/members/:userId/role',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.MEMBERS_ROLE_UPDATE),
  ic.updateMemberRole
);

router.delete(
  '/members/:userId',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.MEMBERS_REMOVE),
  ic.removeMember
);

export default router;
