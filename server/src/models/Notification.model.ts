import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export const NOTIFICATION_TYPES = [
  'report.ready',
  'report.failed',
  'invite.accepted',
  'billing.plan_changed',
  'billing.subscription_canceled',
  'tenant.suspended',
  'tenant.activated',
  'security.alert',
  'auth.new_login',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CATEGORIES = ['reports', 'billing', 'team', 'security', 'system'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** Which category each notification type rolls up into (for filtering + preferences). */
export const CATEGORY_BY_TYPE: Record<NotificationType, NotificationCategory> = {
  'report.ready':                  'reports',
  'report.failed':                 'reports',
  'invite.accepted':               'team',
  'billing.plan_changed':          'billing',
  'billing.subscription_canceled': 'billing',
  'tenant.suspended':              'system',
  'tenant.activated':              'system',
  'security.alert':                'security',
  'auth.new_login':                'security',
};

export interface INotification {
  tenantId:   Types.ObjectId;
  userId:     Types.ObjectId;    // recipient
  type:       NotificationType;
  category:   NotificationCategory;
  title:      string;
  message:    string;
  link?:      string;            // client-side route to navigate to on click
  isRead:     boolean;
  archivedAt?: Date | null;
  metadata?:  Record<string, unknown>;
  createdAt:  Date;
}

export interface INotificationDocument extends INotification, Document {
  _id: Types.ObjectId;
}

// ── Schema ────────────────────────────────────────────────────────

const notificationSchema = new Schema<INotificationDocument>(
  {
    tenantId:  { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId:    { type: Schema.Types.ObjectId, ref: 'User',   required: true, index: true },
    type:      { type: String, enum: NOTIFICATION_TYPES, required: true },
    category:  { type: String, enum: NOTIFICATION_CATEGORIES, required: true, default: 'system' },
    title:     { type: String, required: true, trim: true, maxlength: 150 },
    message:   { type: String, required: true, trim: true, maxlength: 500 },
    link:      { type: String, default: null },
    isRead:    { type: Boolean, default: false },
    archivedAt:{ type: Date, default: null },
    metadata:  { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; return ret; } },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1 });
// Auto-expire after 90 days — notifications are transient, unlike audit logs.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

const Notification = model<INotificationDocument>('Notification', notificationSchema);
export default Notification;
