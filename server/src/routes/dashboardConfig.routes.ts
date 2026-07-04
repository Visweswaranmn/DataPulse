import { Router } from 'express';
import authenticate from '../middleware/auth.middleware';
import * as dc from '../controllers/dashboardConfig.controller';

const router = Router();

// Dashboard layouts are personal preference data — self-only, no RBAC tier
// beyond authentication (every role may customize their own view).
router.get('/',            authenticate, dc.listDashboards);
router.post('/',           authenticate, dc.createDashboard);
router.put('/:id',         authenticate, dc.updateDashboard);
router.post('/:id/reset',  authenticate, dc.resetDashboard);
router.delete('/:id',      authenticate, dc.deleteDashboard);

export default router;
