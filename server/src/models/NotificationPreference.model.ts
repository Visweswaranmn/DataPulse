import { Schema, model, Document, Types } from 'mongoose';
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from './Notification.model';

// Per-user delivery preferences. One document per user; a missing document
// means "all defaults on" (see DEFAULT_CHANNELS in notification.service).

export interface IChannelPref {
  inApp: boolean;
  email: boolean;
}

export interface INotificationPreference {
  userId:   Types.ObjectId;
  channels: Record<NotificationCategory, IChannelPref>;
  updatedAt: Date;
}

export interface INotificationPreferenceDocument extends INotificationPreference, Document {
  _id: Types.ObjectId;
}

const channelSchema = new Schema<IChannelPref>(
  { inApp: { type: Boolean, default: true }, email: { type: Boolean, default: true } },
  { _id: false }
);

const channelsShape = NOTIFICATION_CATEGORIES.reduce(
  (acc, cat) => ({ ...acc, [cat]: { type: channelSchema, default: () => ({ inApp: true, email: true }) } }),
  {} as Record<NotificationCategory, unknown>
);

const preferenceSchema = new Schema<INotificationPreferenceDocument>(
  {
    userId:   { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    channels: channelsShape,
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

const NotificationPreference = model<INotificationPreferenceDocument>('NotificationPreference', preferenceSchema);
export default NotificationPreference;
