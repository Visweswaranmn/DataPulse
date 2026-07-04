import { Router } from 'express';
import authenticate from '../middleware/auth.middleware';
import { requireSuperAdmin } from '../middleware/rbac.middleware';
import * as ac from '../controllers/admin.controller';

const router = Router();

// Every route here is platform-wide (cross-tenant) — attachTenant is
// intentionally never used, since a platform admin is not scoped to a
// single tenant's data the way regular RBAC routes are.
router.use(authenticate, requireSuperAdmin);

router.get('/stats',   ac.getStats);
router.get('/revenue', ac.getRevenue);

router.get('/tenants',               ac.getTenants);
router.get('/tenants/:id',           ac.getTenantDetail);
router.get('/tenants/:id/audit-logs', ac.getTenantAuditLogs);
router.patch('/tenants/:id/suspend', ac.suspendTenant);
router.patch('/tenants/:id/activate', ac.activateTenant);
router.delete('/tenants/:id',        ac.removeTenant);

export default router;
