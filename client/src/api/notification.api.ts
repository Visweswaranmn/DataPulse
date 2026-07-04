import apiClient from './client';
import type {
  NotificationItem, NotificationCategory, NotificationPreferences,
} from '../types/notification.types';

interface ApiEnvelope<T> { success: boolean; message: string; data: T }

export interface ListNotificationsParams {
  page?:       number;
  limit?:      number;
  unreadOnly?: boolean;
  category?:   NotificationCategory;
  archived?:   boolean;
}

export interface ListNotificationsResult {
  notifications:  NotificationItem[];
  unreadCount:    number;
  categoryCounts: Partial<Record<NotificationCategory, number>>;
  pagination:     { page: number; limit: number; total: number; pages: number };
}

export const notificationApi = {
  list: (params: ListNotificationsParams = {}) =>
    apiClient.get<ApiEnvelope<ListNotificationsResult>>('/notifications', { params }),

  getUnreadCount: () =>
    apiClient.get<ApiEnvelope<{ count: number }>>('/notifications/unread-count'),

  markAsRead: (id: string) =>
    apiClient.patch<ApiEnvelope<{ notification: NotificationItem }>>(`/notifications/${id}/read`),

  markAllAsRead: () =>
    apiClient.patch<ApiEnvelope<{ modified: number }>>('/notifications/read-all'),

  archive: (id: string, archived = true) =>
    apiClient.patch<ApiEnvelope<{ notification: NotificationItem }>>(`/notifications/${id}/archive`, { archived }),

  archiveAllRead: () =>
    apiClient.patch<ApiEnvelope<{ modified: number }>>('/notifications/archive-read'),

  remove: (id: string) =>
    apiClient.delete<ApiEnvelope<null>>(`/notifications/${id}`),

  getPreferences: () =>
    apiClient.get<ApiEnvelope<{ channels: NotificationPreferences }>>('/notifications/preferences'),

  updatePreferences: (channels: Partial<NotificationPreferences>) =>
    apiClient.put<ApiEnvelope<{ channels: NotificationPreferences }>>('/notifications/preferences', { channels }),
};
