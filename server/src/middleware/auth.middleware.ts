import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, type JwtPayload } from '../utils/jwt';
import { errorResponse } from '../utils/apiResponse';
import { resolveApiKey, checkApiKeyRateLimit } from '../services/apiKey.service';
import { isSessionRevoked, touchSession } from '../services/session.service';
import User from '../models/User.model';

// ── Extend Express Request ────────────────────────────────────────

declare global {
  namespace Express {
    // Passport (@types/passport) ambiently declares `Express.User` and
    // `Request.user?: User` project-wide the moment passport is imported
    // anywhere — redeclaring `user` here with different optionality would
    // conflict (TS2687/TS2717). Folding our JWT payload into `Express.User`
    // unifies the two: passport's req.user and our own are the same type,
    // and `user` stays optional here because it's genuinely unset until the
    // `authenticate` middleware runs — call sites downstream of it use `!`.
    interface User extends JwtPayload {}
    interface Request {
      user?: User;
      /** Set when the request authenticated via API key instead of a JWT. */
      apiKeyId?: string;
      /** Scopes granted to the authenticating API key (JWT requests: undefined). */
      apiKeyScopes?: string[];
    }
  }
}

const API_KEY_PREFIX = 'dp_live_';

// ── Middleware ────────────────────────────────────────────────────

/**
 * Verifies the Bearer credential in the Authorization header — accepts
 * EITHER a JWT access token (interactive sessions) OR a programmatic API
 * key (`dp_live_...`, see apiKey.service.ts). Both resolve to the same
 * req.user shape, so every existing protected route works unchanged with
 * either credential type — no route duplication needed.
 */
const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    errorResponse(res, 'No token provided', 401);
    return;
  }

  const token = header.slice(7);

  // ── API key path ──
  if (token.startsWith(API_KEY_PREFIX)) {
    try {
      const apiKey = await resolveApiKey(token);
      if (!apiKey) {
        errorResponse(res, 'Invalid or revoked API key', 401);
        return;
      }

      // API keys act on behalf of their creator — load that user's current role.
      const owner = await User.findById(apiKey.createdBy);
      if (!owner || !owner.isActive) {
        errorResponse(res, 'API key owner is no longer active', 401);
        return;
      }

      // Per-key rate limit (Redis-backed; no-op when Redis is unavailable).
      const rl = await checkApiKeyRateLimit(apiKey._id.toString(), apiKey.rateLimitPerMin);
      res.setHeader('X-RateLimit-Limit', String(rl.limit));
      if (!rl.allowed) {
        res.setHeader('Retry-After', '60');
        errorResponse(res, 'API key rate limit exceeded — slow down', 429);
        return;
      }
      if (Number.isFinite(rl.remaining)) res.setHeader('X-RateLimit-Remaining', String(rl.remaining));

      req.user = {
        userId:   owner._id.toString(),
        tenantId: apiKey.tenantId.toString(),
        role:     owner.role,
        type:     'access',
      };
      req.apiKeyId     = apiKey._id.toString();
      req.apiKeyScopes = apiKey.scopes;
      next();
      return;
    } catch {
      errorResponse(res, 'Failed to authenticate API key', 500);
      return;
    }
  }

  // ── JWT path ──
  try {
    const payload = verifyAccessToken(token);

    if (payload.type !== 'access') {
      errorResponse(res, 'Invalid token type', 401);
      return;
    }

    // Session-bound tokens (issued once session tracking shipped) are rejected
    // the moment their device session is revoked. Tokens without a sessionId
    // (older, or API keys) skip this check — fully backward compatible.
    if (payload.sessionId && (await isSessionRevoked(payload.sessionId))) {
      errorResponse(res, 'This session was signed out — please log in again', 401);
      return;
    }

    req.user = payload;
    if (payload.sessionId) touchSession(payload.sessionId);
    next();
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.name === 'TokenExpiredError'
        ? 'Token expired'
        : 'Invalid token';
    errorResponse(res, message, 401);
  }
};

export default authenticate;
