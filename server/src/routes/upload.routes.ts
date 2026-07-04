import { Router }               from 'express';
import authenticate             from '../middleware/auth.middleware';
import attachTenant             from '../middleware/tenant.middleware';
import { requirePermission,
         requireScope }         from '../middleware/rbac.middleware';
import { uploadSingle,
         requireFile }          from '../middleware/upload.middleware';
import { requireUploadQuota }   from '../middleware/billing.middleware';
import { PERMISSIONS }          from '../config/permissions';
import * as uc                  from '../controllers/upload.controller';

const router = Router();

// All routes require authentication + tenant context
// ─────────────────────────────────────────────────────────────────

// POST /api/uploads
// editors + admins can upload; viewers cannot; blocked once plan quota is exhausted
router.post(
  '/',
  authenticate, attachTenant,
  requireScope('uploads:write'),
  requirePermission(PERMISSIONS.UPLOADS_CREATE),
  requireUploadQuota,
  uploadSingle, requireFile,          // multer runs AFTER permission + quota checks
  uc.uploadFile
);

// GET /api/uploads/stats  — must come before /:id
router.get(
  '/stats',
  authenticate, attachTenant,
  requireScope('uploads:read'),
  requirePermission(PERMISSIONS.UPLOADS_READ),
  uc.getUploadStats
);

// GET /api/uploads
router.get(
  '/',
  authenticate, attachTenant,
  requireScope('uploads:read'),
  requirePermission(PERMISSIONS.UPLOADS_READ),
  uc.listUploads
);

// GET /api/uploads/:id
router.get(
  '/:id',
  authenticate, attachTenant,
  requireScope('uploads:read'),
  requirePermission(PERMISSIONS.UPLOADS_READ),
  uc.getUpload
);

// DELETE /api/uploads/:id — editors can delete (ownership enforced in service)
router.delete(
  '/:id',
  authenticate, attachTenant,
  requireScope('uploads:write'),
  requirePermission(PERMISSIONS.UPLOADS_DELETE),
  uc.deleteUpload
);

export default router;
