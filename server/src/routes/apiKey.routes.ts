import { Router }            from 'express';
import authenticate          from '../middleware/auth.middleware';
import attachTenant          from '../middleware/tenant.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { PERMISSIONS }       from '../config/permissions';
import * as akc               from '../controllers/apiKey.controller';

const router = Router();

// All API key management routes are admin-only — keys grant broad
// programmatic access to the workspace, equivalent to the creator's role.
router.get(
  '/',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.API_KEYS_MANAGE),
  akc.listApiKeys
);

router.post(
  '/',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.API_KEYS_MANAGE),
  akc.createApiKey
);

router.post(
  '/:id/rotate',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.API_KEYS_MANAGE),
  akc.rotateApiKey
);

router.delete(
  '/:id',
  authenticate, attachTenant,
  requirePermission(PERMISSIONS.API_KEYS_MANAGE),
  akc.revokeApiKey
);

export default router;
