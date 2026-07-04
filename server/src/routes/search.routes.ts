import { Router } from 'express';
import authenticate from '../middleware/auth.middleware';
import * as sc from '../controllers/search.controller';

const router = Router();

// Every tenant member can search their own tenant's reports/uploads/team —
// they already have read access to all of it individually (viewer role has
// REPORTS_READ/UPLOADS_READ/MEMBERS_READ). Tenant results are additionally
// gated inside the service to super-admins only.
router.get('/', authenticate, sc.search);

export default router;
