import { Router } from 'express';
import authenticate          from '../middleware/auth.middleware';
import attachTenant          from '../middleware/tenant.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { PERMISSIONS }       from '../config/permissions';
import * as sc               from '../controllers/schedule.controller';

const router = Router();

// Viewing schedules needs reports:read; creating/managing them needs reports:create
// (editors + admins), mirroring who can generate reports in the first place.
router.get('/',        authenticate, attachTenant, requirePermission(PERMISSIONS.REPORTS_READ),   sc.listSchedules);
router.post('/',       authenticate, attachTenant, requirePermission(PERMISSIONS.REPORTS_CREATE), sc.createSchedule);
router.put('/:id',     authenticate, attachTenant, requirePermission(PERMISSIONS.REPORTS_CREATE), sc.updateSchedule);
router.delete('/:id',  authenticate, attachTenant, requirePermission(PERMISSIONS.REPORTS_CREATE), sc.deleteSchedule);
router.post('/:id/run',authenticate, attachTenant, requirePermission(PERMISSIONS.REPORTS_CREATE), sc.runSchedule);

export default router;
