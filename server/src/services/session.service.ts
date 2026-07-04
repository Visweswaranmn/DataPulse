import type { Request } from 'express';
import { UAParser } from 'ua-parser-js';
import Session, { type ISessionDocument } from '../models/Session.model';
import User from '../models/User.model';
import { sendLoginAlertEmail } from './email.service';
import { cache } from '../config/redis';
import logger from '../utils/logger';

// ── Cache keys ────────────────────────────────────────────────────
const REVOKED_KEY = (id: string) => `sess:revoked:${id}`;
const ACTIVE_KEY  = (id: string) => `sess:active:${id}`;
const REVOKED_TTL = 60 * 60;   // remember a revocation for 1h (> access-token check window)
const ACTIVE_TTL  = 60;        // re-validate active sessions against Mongo at most once/min

// Throttle lastActiveAt writes so an authenticated request storm doesn't
// hammer Mongo — process-local map, best-effort.
const lastTouch = new Map<string, number>();
const TOUCH_INTERVAL_MS = 2 * 60 * 1000;

// ── Client info extraction ────────────────────────────────────────

const clientIp = (req: Request): string => {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.ip || req.socket?.remoteAddress || '';
};

const clientCountry = (req: Request): string => {
  // Populated by common hosting proxies (Cloudflare / Vercel / AWS) — avoids a
  // heavyweight local GeoIP dataset dependency.
  const h = req.headers;
  const c =
    (h['cf-ipcountry'] as string) ||
    (h['x-vercel-ip-country'] as string) ||
    (h['x-appengine-country'] as string) ||
    '';
  return c && c !== 'XX' ? c.toUpperCase() : 'Unknown';
};

const parseUserAgent = (ua: string) => {
  const r = new UAParser(ua).getResult();
  const browser = [r.browser.name, r.browser.version?.split('.')[0]].filter(Boolean).join(' ') || 'Unknown browser';
  const os      = [r.os.name, r.os.version].filter(Boolean).join(' ') || 'Unknown OS';
  const device  = r.device.type ? r.device.type.charAt(0).toUpperCase() + r.device.type.slice(1) : 'Desktop';
  return { browser, os, device };
};

// ── Create ────────────────────────────────────────────────────────

export const createSession = async (
  tenantId: string,
  userId:   string,
  req:      Request
): Promise<string> => {
  const ua = (req.headers['user-agent'] as string) || '';
  const { browser, os, device } = parseUserAgent(ua);

  const session = await Session.create({
    tenantId,
    userId,
    userAgent:    ua.slice(0, 512),
    browser, os, device,
    ip:           clientIp(req),
    location:     clientCountry(req),
    lastActiveAt: new Date(),
  });

  // Fire a "new sign-in" email only when this browser/OS is new for the user —
  // avoids alerting on every routine login. Best-effort, never blocks login.
  void maybeSendLoginAlert(userId, session);

  return session._id.toString();
};

const maybeSendLoginAlert = async (userId: string, session: ISessionDocument): Promise<void> => {
  try {
    const priorCount = await Session.countDocuments({
      userId,
      browser: session.browser,
      os:      session.os,
      _id:     { $ne: session._id },
    });
    if (priorCount > 0) return; // recognised device — no alert

    const user = await User.findById(userId).select('email fullName').lean();
    if (!user) return;

    const { createNotification, shouldSendEmail } = await import('./notification.service');

    // In-app notification (createNotification respects the user's in-app pref).
    await createNotification({
      tenantId: session.tenantId.toString(),
      userId,
      type:     'auth.new_login',
      title:    'New sign-in to your account',
      message:  `${session.browser} on ${session.os} · ${session.location !== 'Unknown' ? session.location : session.ip}`,
      link:     '/settings',
    }).catch(() => null);

    // Email (respects the user's security-category email pref).
    if (await shouldSendEmail(userId, 'security')) {
      await sendLoginAlertEmail({
        to:       user.email,
        fullName: user.fullName,
        browser:  session.browser,
        os:       session.os,
        ip:       session.ip,
        location: session.location,
        when:     session.createdAt,
      });
    }
  } catch (err) {
    logger.warn('Login alert notification failed', { err });
  }
};

// ── List (self) ───────────────────────────────────────────────────

export interface SessionView {
  id:           string;
  browser:      string;
  os:           string;
  device:       string;
  ip:           string;
  location:     string;
  loginAt:      Date;
  lastActiveAt: Date;
  current:      boolean;
}

export const listSessions = async (
  userId:           string,
  currentSessionId?: string
): Promise<SessionView[]> => {
  const sessions = await Session.find({ userId, revokedAt: null })
    .sort({ lastActiveAt: -1 })
    .lean();

  return sessions.map((s) => ({
    id:           s._id.toString(),
    browser:      s.browser,
    os:           s.os,
    device:       s.device,
    ip:           s.ip,
    location:     s.location,
    loginAt:      s.createdAt,
    lastActiveAt: s.lastActiveAt,
    current:      s._id.toString() === currentSessionId,
  }));
};

// ── Revoke ────────────────────────────────────────────────────────

export const revokeSession = async (userId: string, sessionId: string): Promise<void> => {
  const session = await Session.findOne({ _id: sessionId, userId });
  if (!session) throw Object.assign(new Error('Session not found'), { statusCode: 404 });
  if (session.revokedAt) return; // already revoked — idempotent

  session.revokedAt = new Date();
  await session.save();

  await cache.set(REVOKED_KEY(sessionId), '1', REVOKED_TTL);
  await cache.del(ACTIVE_KEY(sessionId));
  logger.info(`Session ${sessionId} revoked for user ${userId}`);
};

export const revokeOtherSessions = async (
  userId:           string,
  currentSessionId?: string
): Promise<{ revoked: number }> => {
  const filter: Record<string, unknown> = { userId, revokedAt: null };
  if (currentSessionId) filter._id = { $ne: currentSessionId };

  const toRevoke = await Session.find(filter).select('_id').lean();
  if (toRevoke.length === 0) return { revoked: 0 };

  await Session.updateMany(filter, { $set: { revokedAt: new Date() } });

  await Promise.all(
    toRevoke.map((s) => {
      const id = s._id.toString();
      return Promise.all([cache.set(REVOKED_KEY(id), '1', REVOKED_TTL), cache.del(ACTIVE_KEY(id))]);
    })
  );

  logger.info(`Revoked ${toRevoke.length} other session(s) for user ${userId}`);
  return { revoked: toRevoke.length };
};

// ── Middleware helpers ────────────────────────────────────────────

/**
 * Fast revocation check for the auth middleware. Redis-cached both ways so the
 * hot path costs at most one Mongo read per session per minute. When Redis is
 * unavailable (dev no-op cache), it falls back to a lean Mongo read each time.
 */
export const isSessionRevoked = async (sessionId: string): Promise<boolean> => {
  if (await cache.get(REVOKED_KEY(sessionId))) return true;
  if (await cache.get(ACTIVE_KEY(sessionId)))  return false;

  const session = await Session.findById(sessionId).select('revokedAt').lean();
  if (!session || session.revokedAt) {
    await cache.set(REVOKED_KEY(sessionId), '1', REVOKED_TTL);
    return true;
  }
  await cache.set(ACTIVE_KEY(sessionId), '1', ACTIVE_TTL);
  return false;
};

/** Best-effort, throttled lastActiveAt bump. Never throws into the request path. */
export const touchSession = (sessionId: string): void => {
  const now  = Date.now();
  const prev = lastTouch.get(sessionId) ?? 0;
  if (now - prev < TOUCH_INTERVAL_MS) return;
  lastTouch.set(sessionId, now);
  Session.updateOne({ _id: sessionId }, { $set: { lastActiveAt: new Date() } })
    .catch((err) => logger.warn('touchSession failed', { err }));
};
