import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse, errorResponse } from '../utils/apiResponse';
import * as notificationService from '../services/notification.service';
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from '../models/Notification.model';

// GET /api/notifications?page=&limit=&unreadOnly=&category=&archived=
export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const rawCategory = req.query.category as string | undefined;
  const category = rawCategory && (NOTIFICATION_CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as NotificationCategory)
    : undefined;

  const result = await notificationService.listNotifications(req.user!.userId, {
    page:       Number(req.query.page)  || 1,
    limit:      Number(req.query.limit) || 20,
    unreadOnly: req.query.unreadOnly === 'true',
    archived:   req.query.archived === 'true',
    category,
  });
  successResponse(res, 'Notifications fetched', result);
});

// GET /api/notifications/unread-count
export const getUnreadCount = asyncHandler(async (req: Request, res: Response) => {
  const count = await notificationService.getUnreadCount(req.user!.userId);
  successResponse(res, 'Unread count fetched', { count });
});

// PATCH /api/notifications/:id/read
export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
  const notification = await notificationService.markAsRead(req.params.id, req.user!.userId);
  successResponse(res, 'Notification marked as read', { notification });
});

// PATCH /api/notifications/read-all
export const markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.markAllAsRead(req.user!.userId);
  successResponse(res, 'All notifications marked as read', result);
});

// DELETE /api/notifications/:id
export const deleteNotification = asyncHandler(async (req: Request, res: Response) => {
  await notificationService.deleteNotification(req.params.id, req.user!.userId);
  successResponse(res, 'Notification deleted');
});

// PATCH /api/notifications/:id/archive   { archived?: boolean }
export const archiveNotification = asyncHandler(async (req: Request, res: Response) => {
  const archived = req.body?.archived !== false; // default true
  const notification = await notificationService.archiveNotification(req.params.id, req.user!.userId, archived);
  successResponse(res, archived ? 'Notification archived' : 'Notification unarchived', { notification });
});

// PATCH /api/notifications/archive-read
export const archiveAllRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.archiveAllRead(req.user!.userId);
  successResponse(res, 'Read notifications archived', result);
});

// GET /api/notifications/preferences
export const getPreferences = asyncHandler(async (req: Request, res: Response) => {
  const prefs = await notificationService.getPreferences(req.user!.userId);
  successResponse(res, 'Preferences fetched', prefs);
});

// PUT /api/notifications/preferences  { channels }
export const updatePreferences = asyncHandler(async (req: Request, res: Response) => {
  const channels = req.body?.channels;
  if (!channels || typeof channels !== 'object') {
    errorResponse(res, 'channels object is required', 400);
    return;
  }
  const prefs = await notificationService.updatePreferences(req.user!.userId, channels);
  successResponse(res, 'Preferences updated', prefs);
});
