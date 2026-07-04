import { Router } from 'express';
import authenticate from '../middleware/auth.middleware';
import requireRole from '../middleware/rbac.middleware';
import * as ac from '../controllers/audit.controller';

const router = Router();

// Audit trail is tenant-scoped (via req.user.tenantId) and admin-only —
// it can expose the actions of every member, so viewers/editors can't read it.
router.get('/',        authenticate, requireRole('admin'), ac.listAuditLogs);
router.get('/filters', authenticate, requireRole('admin'), ac.getAuditFilters);
router.get('/export',  authenticate, requireRole('admin'), ac.exportAuditLogs);

export default router;
