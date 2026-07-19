import 'dotenv/config';
import http from 'http';
import express from 'express';
import mongoose from 'mongoose';
import cors    from 'cors';
import helmet  from 'helmet';
import passport from './config/passport';
import compression  from 'compression';
import cookieParser from 'cookie-parser';
import morgan        from 'morgan';
import rateLimit      from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import path         from 'path';

import connectDB        from './config/db';
import { connectRedis, isRedisAvailable } from './config/redis';
import { validateEnv }  from './config/env';
import { startScheduler } from './utils/scheduler';
import logger           from './utils/logger';
import { errorResponse } from './utils/apiResponse';

// ── Routes ────────────────────────────────────────────────────────
import authRoutes   from './routes/auth.routes';
import tenantRoutes from './routes/tenant.routes';
import inviteRoutes from './routes/invite.routes';
import uploadRoutes    from './routes/upload.routes';
import analyticsRoutes from './routes/analytics.routes';
import billingRoutes   from './routes/billing.routes';
import apiKeyRoutes    from './routes/apiKey.routes';
import adminRoutes     from './routes/admin.routes';
import auditRoutes     from './routes/audit.routes';
import scheduleRoutes  from './routes/schedule.routes';
import dashboardConfigRoutes from './routes/dashboardConfig.routes';
import searchRoutes    from './routes/search.routes';
import notificationRoutes from './routes/notification.routes';
import { webhook as billingWebhook } from './controllers/billing.controller';
import { initSocket } from './realtime/socket';

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Security & parsing ────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Every Vercel deployment (preview or "production") gets its own unique
// *.vercel.app URL in addition to the canonical CLIENT_URL alias — a
// hardcoded single origin breaks the moment someone visits a per-deployment
// URL instead of the alias (confirmed live: "login failed" via CORS
// rejection on https://datapulse-<hash>-datapulse-vwd.vercel.app). Scoped to
// this project's own Vercel team slug rather than allowing all of
// *.vercel.app, so it stays no more permissive than intended.
const VERCEL_PREVIEW_ORIGIN = /^https:\/\/(data-pulse|datapulse)-[a-z0-9]+-datapulse-vwd\.vercel\.app$/;

app.use(cors({
  origin: (origin, callback) => {
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    // No Origin header = same-origin request or a non-browser client (curl,
    // server-to-server, mobile) — never subject to CORS, always allow.
    if (!origin || origin === clientUrl || VERCEL_PREVIEW_ORIGIN.test(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials:    true,
  methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(compression());

// Stripe webhook needs the RAW body for signature verification — must be
// registered BEFORE express.json() or the buffer will already be parsed away.
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), billingWebhook);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(passport.initialize()); // session: false everywhere — JWT remains the source of truth

// Strip any keys starting with "$" or containing "." from req.body/query/params
// — blocks NoSQL operator injection (e.g. {"email": {"$ne": null}}).
app.use(mongoSanitize());

if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// ── Static: serve locally-stored uploads (dev only) ──────────────
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// ── Rate limiters ─────────────────────────────────────────────────
// Tight limiter for auth endpoints (login/register/password-reset abuse).
// Generous in development so running multiple PowerShell test suites back
// to back doesn't trip it — production keeps the strict 20/15min ceiling.
const isProd = process.env.NODE_ENV === 'production';
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 20 : 300,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, message: 'Too many requests, please try again later' },
});

// Looser limiter applied to every other API route — defends against runaway
// clients/scripts without affecting normal interactive usage.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { success: false, message: 'Too many requests, please try again later' },
});

// ── Health ────────────────────────────────────────────────────────
// Reports real connectivity to MongoDB and Redis, not just "process is up" —
// suitable for container orchestrators / uptime monitors in production.
app.get('/health', (_req, res) => {
  const mongoUp = mongoose.connection.readyState === 1; // 1 = connected
  const redisUp = isRedisAvailable();
  const healthy = mongoUp; // Redis is cache-only — degraded, not down, if it's unavailable

  res.status(healthy ? 200 : 503).json({
    status:    healthy ? 'ok' : 'degraded',
    env:       process.env.NODE_ENV,
    mongo:     mongoUp ? 'connected' : 'disconnected',
    redis:     redisUp ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString(),
  });
});

// ── API routes ────────────────────────────────────────────────────
app.use('/api/auth',    authLimiter, authRoutes);
app.use('/api/tenants', apiLimiter, tenantRoutes);
app.use('/api/invites', apiLimiter, inviteRoutes);
app.use('/api/uploads',   apiLimiter, uploadRoutes);
app.use('/api/analytics', apiLimiter, analyticsRoutes);
app.use('/api/billing',   apiLimiter, billingRoutes);
app.use('/api/api-keys',  apiLimiter, apiKeyRoutes);
app.use('/api/admin',     apiLimiter, adminRoutes);
app.use('/api/audit',     apiLimiter, auditRoutes);
app.use('/api/schedules', apiLimiter, scheduleRoutes);
app.use('/api/dashboards', apiLimiter, dashboardConfigRoutes);
app.use('/api/search',    apiLimiter, searchRoutes);
app.use('/api/notifications', apiLimiter, notificationRoutes);

// ── 404 ───────────────────────────────────────────────────────────
app.use((_req, res) => errorResponse(res, 'Route not found', 404));

// ── Global error handler ──────────────────────────────────────────
app.use((
  err:  Error & { statusCode?: number; code?: number },
  _req: express.Request,
  res:  express.Response,
  _next: express.NextFunction
) => {
  logger.error('Unhandled error:', { message: err.message, stack: err.stack });
  if (err.code === 11000) { errorResponse(res, 'A record with that value already exists', 409); return; }
  errorResponse(res, err.message || 'Internal server error', err.statusCode ?? 500);
});

// ── Bootstrap ─────────────────────────────────────────────────────
// Socket.IO needs the raw http.Server (not the Express app) to upgrade
// connections, so the app is wrapped explicitly instead of using app.listen.
const httpServer = http.createServer(app);

const start = async () => {
  validateEnv();
  await connectDB();
  await connectRedis();
  initSocket(httpServer);
  startScheduler();
  httpServer.listen(PORT, () =>
    logger.info(`Server running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`)
  );
};

// Tests import `app` directly and manage their own DB connection (mongodb-memory-server)
// — booting the real server (network listeners, real Mongo/Redis) would make them
// slow and order-dependent, so the bootstrap only runs outside the test environment.
if (process.env.NODE_ENV !== 'test') {
  start().catch((err) => { logger.error('Failed to start:', err); process.exit(1); });
}

export default app;
