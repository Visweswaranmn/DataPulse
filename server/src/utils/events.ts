import { EventEmitter } from 'events';

// Decouples services (notifications, reports, uploads) from the Socket.IO
// layer — services emit domain events here without importing socket.ts,
// and socket.ts subscribes to broadcast them to connected clients. Keeps
// real-time delivery an additive concern instead of a hard dependency.
export const appEvents = new EventEmitter();
appEvents.setMaxListeners(50);

export interface NotificationCreatedEvent {
  tenantId: string;
  userId:   string;
  notification: Record<string, unknown>;
}

export interface ReportStatusEvent {
  tenantId: string;
  reportId: string;
  status:   'generating' | 'ready' | 'failed';
}

export interface UploadStatusEvent {
  tenantId: string;
  uploadId: string;
  status:   'pending' | 'processing' | 'completed' | 'failed';
}

export const APP_EVENTS = {
  NOTIFICATION_CREATED: 'notification:created',
  REPORT_STATUS:        'report:status',
  UPLOAD_STATUS:        'upload:status',
} as const;
