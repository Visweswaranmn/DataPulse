export type NotificationType =
  | 'report.ready'
  | 'report.failed'
  | 'invite.accepted'
  | 'billing.plan_changed'
  | 'billing.subscription_canceled'
  | 'tenant.suspended'
  | 'tenant.activated'
  | 'security.alert'
  | 'auth.new_login';

export type NotificationCategory = 'reports' | 'billing' | 'team' | 'security' | 'system';

export interface NotificationItem {
  _id: string;
  tenantId: string;
  userId: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  archivedAt?: string | null;
  createdAt: string;
}

export interface ChannelPref { inApp: boolean; email: boolean }
export type NotificationPreferences = Record<NotificationCategory, ChannelPref>;

export interface NotificationState {
  items: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
}
