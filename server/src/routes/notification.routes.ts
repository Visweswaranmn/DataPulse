import { Router } from 'express';
import authenticate from '../middleware/auth.middleware';
import * as nc from '../controllers/notification.controller';

const router = Router();

// Notifications are personal (per-user), not tenant-RBAC-gated — every
// authenticated user manages only their own notification inbox.
router.get('/',                 authenticate, nc.listNotifications);
router.get('/unread-count',     authenticate, nc.getUnreadCount);
router.get('/preferences',      authenticate, nc.getPreferences);
router.put('/preferences',      authenticate, nc.updatePreferences);
router.patch('/read-all',       authenticate, nc.markAllAsRead);
router.patch('/archive-read',   authenticate, nc.archiveAllRead);
router.patch('/:id/read',       authenticate, nc.markAsRead);
router.patch('/:id/archive',    authenticate, nc.archiveNotification);
router.delete('/:id',           authenticate, nc.deleteNotification);

export default router;
