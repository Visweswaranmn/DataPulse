import { Router }            from 'express';
import authenticate          from '../middleware/auth.middleware';
import attachTenant          from '../middleware/tenant.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { PERMISSIONS }       from '../config/permissions';
import * as bc                from '../controllers/billing.controller';

const router = Router();

// GET /api/billing/plans — any authenticated user (used to render pricing cards)
router.get('/plans', authenticate, bc.getPlans);

// GET /api/billing/subscription — all roles (billing:read)
router.get(
  '/subscription',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.BILLING_READ),
  bc.getSubscription
);

// POST /api/billing/checkout — admin only (billing:manage)
router.post(
  '/checkout',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  bc.checkout
);

// POST /api/billing/portal — admin only
router.post(
  '/portal',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  bc.portal
);

// POST /api/billing/cancel — admin only
router.post(
  '/cancel',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  bc.cancel
);

// NOTE: POST /api/billing/webhook is intentionally NOT registered here.
// Stripe webhooks require the raw request body for signature verification,
// which must be captured BEFORE express.json() runs. It is mounted directly
// on the app in index.ts, ahead of the global JSON body parser.

export default router;
