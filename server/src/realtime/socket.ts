import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt';
import { appEvents, APP_EVENTS, type NotificationCreatedEvent, type ReportStatusEvent, type UploadStatusEvent } from '../utils/events';
import logger from '../utils/logger';

let io: SocketIOServer | null = null;

const tenantRoom = (tenantId: string) => `tenant:${tenantId}`;
const userRoom   = (userId: string)   => `user:${userId}`;

/**
 * Initializes Socket.IO on top of the existing HTTP server. Auth happens at
 * the handshake (JWT access token, same one used for REST calls) so every
 * socket is bound to a tenant + user without a second login flow. Domain
 * events (notifications, report/upload status) come in via appEvents,
 * keeping services free of any Socket.IO import.
 */
export const initSocket = (httpServer: HttpServer): SocketIOServer => {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin:      process.env.CLIENT_URL || 'http://localhost:3000',
      credentials: true,
    },
    path: '/socket.io',
  });

  io.use((socket: Socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.query?.token as string | undefined);

    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = verifyAccessToken(token);
      if (payload.type !== 'access') return next(new Error('Invalid token type'));
      socket.data.userId   = payload.userId;
      socket.data.tenantId = payload.tenantId;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const { userId, tenantId } = socket.data as { userId: string; tenantId: string };
    socket.join(tenantRoom(tenantId));
    socket.join(userRoom(userId));
    logger.info(`Socket connected: user ${userId} (tenant ${tenantId})`);

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: user ${userId}`);
    });
  });

  // ── Bridge domain events to connected clients ─────────────────────
  appEvents.on(APP_EVENTS.NOTIFICATION_CREATED, (evt: NotificationCreatedEvent) => {
    io?.to(userRoom(evt.userId)).emit(APP_EVENTS.NOTIFICATION_CREATED, evt.notification);
  });

  appEvents.on(APP_EVENTS.REPORT_STATUS, (evt: ReportStatusEvent) => {
    io?.to(tenantRoom(evt.tenantId)).emit(APP_EVENTS.REPORT_STATUS, evt);
  });

  appEvents.on(APP_EVENTS.UPLOAD_STATUS, (evt: UploadStatusEvent) => {
    io?.to(tenantRoom(evt.tenantId)).emit(APP_EVENTS.UPLOAD_STATUS, evt);
  });

  logger.info('Socket.IO initialized');
  return io;
};

export const getIO = (): SocketIOServer | null => io;
