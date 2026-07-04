# Session Management (v2.0 — Phase 3)

Every login now creates a **device session**, so users can see where their account is signed in
and remotely sign out any device. Sessions are bound to the issued JWTs, making revocation real.

## Capabilities

| Feature | Status |
|---|---|
| List active devices (browser, OS, device type) | ✅ |
| IP + country (best-effort) | ✅ proxy headers (CF/Vercel/GAE) |
| Login time + last-activity | ✅ |
| Sign out a specific device | ✅ |
| Sign out all other devices | ✅ |
| "This device" indicator | ✅ |
| Sign out current device | ✅ (normal Logout revokes it) |

Settings → **Sessions**.

## Data model — `Session`

`{ tenantId, userId, userAgent, browser, os, device, ip, location, lastActiveAt, revokedAt, createdAt }`.
`_id` is the session id. Indexes: `{ userId, revokedAt, lastActiveAt }`; a TTL index on `lastActiveAt`
(45 days) auto-cleans stale/idle sessions.

## How binding works

- On **every** login path (password, 2FA completion, OAuth callback, register) a `Session` is created
  and its id is embedded as a `sessionId` claim in **both** access and refresh JWTs.
- The auth middleware rejects any token whose session has been revoked (`isSessionRevoked`), and
  best-effort updates `lastActiveAt` (throttled, non-blocking).
- `refresh` refuses to rotate a revoked session's token.
- `logout` revokes the current session (read from the refresh cookie).

**Backward compatible:** tokens issued before this feature carry no `sessionId` and simply skip the
session check — no forced logout on deploy. API-key auth also has no session and is unaffected.

## Revocation performance

`isSessionRevoked` is **Redis-cached both ways** (`sess:revoked:*` 1h, `sess:active:*` 60s), so the
hot request path costs at most one lean Mongo read per session per minute. With Redis absent (dev
no-op cache) it falls back to a lean Mongo read per request — fine for dev traffic; production runs
with Redis. This matches the app-wide graceful-degradation convention.

> Note: access tokens live up to `JWT_EXPIRES_IN` (default 7d). With Redis configured, revocation is
> effectively immediate (cached deny). Without Redis, a revoked device is blocked on its next request
> via the Mongo fallback and can no longer refresh.

## API (all `/api/auth/...`, self-only)

| Method | Route | Purpose |
|---|---|---|
| GET | `/sessions` | List the caller's active sessions (with `current` flag) |
| DELETE | `/sessions/:id` | Sign out one device |
| POST | `/sessions/revoke-others` | Sign out every device except the current one |

## Files

- `models/Session.model.ts`, `services/session.service.ts`, `controllers/session.controller.ts`
- Token binding: `utils/jwt.ts` (`sessionId` claim), `services/auth.service.ts` (`issueSessionTokens`)
- Enforcement: `middleware/auth.middleware.ts`
- Frontend: `components/settings/SessionsCard.tsx` (Settings → Sessions), `api/auth.api.ts`
