import { Router }            from 'express';
import authenticate          from '../middleware/auth.middleware';
import attachTenant          from '../middleware/tenant.middleware';
import { requirePermission, requireScope } from '../middleware/rbac.middleware';
import { PERMISSIONS }       from '../config/permissions';
import * as ac               from '../controllers/analytics.controller';

const router = Router();

// POST /api/analytics/generate/:uploadId — editors + admins (reports:create)
router.post(
  '/generate/:uploadId',
  authenticate, attachTenant,
  requireScope('analytics:write'),
  requirePermission(PERMISSIONS.REPORTS_CREATE),
  ac.generateReport
);

// GET /api/analytics/reports/stats — must come BEFORE /reports/:id
router.get(
  '/reports/stats',
  authenticate, attachTenant,
  requireScope('analytics:read'),
  requirePermission(PERMISSIONS.REPORTS_READ),
  ac.getReportStats
);

// GET /api/analytics/reports — list (paginated, filter by status/date/search)
router.get(
  '/reports',
  authenticate, attachTenant,
  requireScope('analytics:read'),
  requirePermission(PERMISSIONS.REPORTS_READ),
  ac.listReports
);

// GET /api/analytics/reports/:id — single report (all members)
router.get(
  '/reports/:id',
  authenticate, attachTenant,
  requireScope('analytics:read'),
  requirePermission(PERMISSIONS.REPORTS_READ),
  ac.getReport
);

// DELETE /api/analytics/reports/:id — editors + admins (reports:delete)
router.delete(
  '/reports/:id',
  authenticate, attachTenant,
  requireScope('analytics:write'),
  requirePermission(PERMISSIONS.REPORTS_DELETE),
  ac.deleteReport
);

// GET /api/analytics/reports/:id/export?format=pdf|excel — all roles (reports:read)
router.get(
  '/reports/:id/export',
  authenticate, attachTenant,
  requireScope('reports:read'),
  requirePermission(PERMISSIONS.REPORTS_READ),
  ac.exportReport
);

export default router;
