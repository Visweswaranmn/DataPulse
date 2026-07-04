import { Types } from 'mongoose';
import Notification, {
  type NotificationType, type NotificationCategory,
  CATEGORY_BY_TYPE, NOTIFICATION_CATEGORIES,
} from '../models/Notification.model';
import NotificationPreference, { type IChannelPref } from '../models/NotificationPreference.model';
import Tenant from '../models/Tenant.model';
import { appEvents, APP_EVENTS } from '../utils/events';
import logger from '../utils/logger';

// Everything on by default until the user opts out.
const defaultChannels = (): Record<NotificationCategory, IChannelPref> =>
  NOTIFICATION_CATEGORIES.reduce(
    (acc, c) => ({ ...acc, [c]: { inApp: true, email: true } }),
    {} as Record<NotificationCategory, IChannelPref>
  );

export interface CreateNotificationInput {
  tenantId: string;
  userId:   string;
  type:     NotificationType;
  title:    string;
  message:  string;
  link?:    string;
  metadata?: Record<string, unknown>;
}

/** Creates a notification and emits a live event for the Socket.IO layer to pick
 *  up. Respects the recipient's per-category in-app preference — a user who has
 *  muted a category's in-app channel gets no notification (returns null). */
export const createNotification = async (input: CreateNotificationInput) => {
  const category = CATEGORY_BY_TYPE[input.type] ?? 'system';

  const pref = await NotificationPreference.findOne({ userId: input.userId }).lean();
  const inAppOn = pref?.channels?.[category]?.inApp ?? true;
  if (!inAppOn) return null;

  const notification = await Notification.create({ ...input, category });

  appEvents.emit(APP_EVENTS.NOTIFICATION_CREATED, {
    tenantId: input.tenantId,
    userId:   input.userId,
    notification: notification.toJSON(),
  });

  return notification;
};

// ── Preferences ───────────────────────────────────────────────────

export const getPreferences = async (userId: string) => {
  const pref = await NotificationPreference.findOne({ userId }).lean();
  return { channels: pref?.channels ?? defaultChannels() };
};

export const updatePreferences = async (
  userId:   string,
  channels: Partial<Record<NotificationCategory, IChannelPref>>
) => {
  const current = await NotificationPreference.findOne({ userId });
  const merged  = { ...(current?.channels ?? defaultChannels()), ...channels };
  const saved   = await NotificationPreference.findOneAndUpdate(
    { userId },
    { $set: { channels: merged } },
    { new: true, upsert: true }
  ).lean();
  return { channels: saved!.channels };
};

/** Consulted by the email layer (Phase 4) before sending a category's email. */
export const shouldSendEmail = async (userId: string, category: NotificationCategory): Promise<boolean> => {
  const pref = await NotificationPreference.findOne({ userId }).select('channels').lean();
  return pref?.channels?.[category]?.email ?? true;
};

/** Fan-out helper — notifies every member holding one of the given tenant roles (e.g. all admins). */
export const notifyTenantRoles = async (
  tenantId: string,
  roles: ('admin' | 'editor' | 'viewer')[],
  payload: Omit<CreateNotificationInput, 'tenantId' | 'userId'>
) => {
  const tenant = await Tenant.findById(tenantId).select('members');
  if (!tenant) return;

  const recipients = tenant.members.filter((m) => roles.includes(m.role));
  await Promise.all(
    recipients.map((m) =>
      createNotification({ ...payload, tenantId, userId: m.userId.toString() }).catch((err) =>
        logger.warn('Failed to notify tenant member', { tenantId, userId: m.userId.toString(), err })
      )
    )
  );
};

export interface ListNotificationsQuery {
  page?:       number;
  limit?:      number;
  unreadOnly?: boolean;
  category?:   NotificationCategory;
  archived?:   boolean;
}

export const listNotifications = async (userId: string, query: ListNotificationsQuery = {}) => {
  const page  = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));
  const skip  = (page - 1) * limit;

  const filter: Record<string, unknown> = { userId };
  // Archived is a separate view — the default (and unarchived) list excludes it.
  filter.archivedAt = query.archived ? { $ne: null } : null;
  if (query.unreadOnly) filter.isRead = false;
  if (query.category)   filter.category = query.category;

  // Per-category unread counts (only over non-archived) for the sidebar badges.
  const countsAgg = Notification.aggregate<{ _id: NotificationCategory; count: number }>([
    { $match: { userId: new Types.ObjectId(userId), isRead: false, archivedAt: null } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);

  const [notifications, total, unreadCount, catCounts] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId, isRead: false, archivedAt: null }),
    countsAgg,
  ]);

  const categoryCounts = catCounts.reduce(
    (acc, c) => ({ ...acc, [c._id]: c.count }),
    {} as Record<string, number>
  );

  return {
    notifications,
    unreadCount,
    categoryCounts,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getUnreadCount = async (userId: string): Promise<number> =>
  Notification.countDocuments({ userId, isRead: false, archivedAt: null });

// ── Delete / archive ──────────────────────────────────────────────

export const deleteNotification = async (id: string, userId: string): Promise<void> => {
  const result = await Notification.deleteOne({ _id: id, userId });
  if (result.deletedCount === 0) throw Object.assign(new Error('Notification not found'), { statusCode: 404 });
};

export const archiveNotification = async (id: string, userId: string, archived = true) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { archivedAt: archived ? new Date() : null, ...(archived && { isRead: true }) },
    { new: true }
  );
  if (!notification) throw Object.assign(new Error('Notification not found'), { statusCode: 404 });
  return notification;
};

export const archiveAllRead = async (userId: string): Promise<{ modified: number }> => {
  const result = await Notification.updateMany(
    { userId, isRead: true, archivedAt: null },
    { archivedAt: new Date() }
  );
  return { modified: result.modifiedCount };
};

export const markAsRead = async (notificationId: string, userId: string) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true },
    { new: true }
  );
  if (!notification) throw Object.assign(new Error('Notification not found'), { statusCode: 404 });
  return notification;
};

export const markAllAsRead = async (userId: string): Promise<{ modified: number }> => {
  const result = await Notification.updateMany({ userId, isRead: false }, { isRead: true });
  return { modified: result.modifiedCount };
};
