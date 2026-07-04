import { Router } from 'express';
import authenticate               from '../middleware/auth.middleware';
import attachTenant               from '../middleware/tenant.middleware';
import { requirePermission }      from '../middleware/rbac.middleware';
import { PERMISSIONS }            from '../config/permissions';
import * as tc                    from '../controllers/tenant.controller';

const router = Router();

// Middleware chain on every route:
//   authenticate   → verifies JWT, populates req.user
//   attachTenant   → loads workspace from Redis/DB, populates req.tenant
//   requirePermission → enforces the permission matrix

// GET  /api/tenants/me  — all members can read workspace details
router.get(
  '/me',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.WORKSPACE_READ),
  tc.getMyTenant
);

// PATCH /api/tenants/me  — admin only
router.patch(
  '/me',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
  tc.updateMyTenant
);

// DELETE /api/tenants/me  — admin only (owner check enforced in service)
router.delete(
  '/me',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.WORKSPACE_DELETE),
  tc.deleteMyTenant
);

// GET /api/tenants/me/subscription  — admin + editor + viewer can read billing
router.get(
  '/me/subscription',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.BILLING_READ),
  tc.getMySubscription
);

// GET /api/tenants/me/audit-logs — admin only (sensitive action history)
router.get(
  '/me/audit-logs',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
  tc.getMyAuditLogs
);

export default router;
