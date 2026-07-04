# API Key Management (v2.0 — Phase 7)

Extends the existing `dp_live_…` key system (SHA-256 hashed, shown once) with **scopes,
expiration, rotation, usage tracking, and per-key rate limits**.

## Model additions (`ApiKey`)

| Field | Purpose |
|---|---|
| `scopes: ApiKeyScope[]` | Granular permissions (default: full set) |
| `expiresAt?: Date` | `null` = never; expired keys resolve as invalid |
| `rateLimitPerMin: number` | Per-key request ceiling (default 60; `0` = unlimited) |
| `usageCount: number` | Incremented on each authenticated call |
| `rotatedAt?: Date` | Last rotation timestamp |

**Scopes:** `analytics:read`, `analytics:write`, `uploads:read`, `uploads:write`, `reports:read`.

## Behaviour

- **Rotate** (`POST /api-keys/:id/rotate`) — issues a brand-new secret for the same key
  (name/scopes/expiry preserved); the old secret stops working immediately; usage counter resets.
- **Expiration** — `resolveApiKey` returns `null` for expired keys (treated like revoked).
- **Usage tracking** — `usageCount` + `lastUsedAt` updated per call (fire-and-forget).
- **Rate limiting** — `checkApiKeyRateLimit` uses a Redis per-minute window keyed by key id;
  over-limit requests get **429** with `Retry-After: 60`. `X-RateLimit-Limit`/`-Remaining` headers
  are set on API-key requests. Degrades to "always allow" when Redis is unavailable (dev no-op).
- **Scope enforcement** — `requireScope(scope)` middleware is a **no-op for JWT sessions** (governed
  by RBAC) and enforces the scope for API-key requests. Applied to the uploads and analytics routes
  (`uploads:read/write`, `analytics:read/write`, `reports:read`). A key can only ever do a subset of
  its owner's role — scopes narrow that surface further.

## API (`/api/api-keys`, admin-only)

| Method | Route | Body | Purpose |
|---|---|---|---|
| GET | `/` | — | List keys (+ `availableScopes`) |
| POST | `/` | `{ name, scopes?, expiresInDays?, rateLimitPerMin? }` | Create — raw key returned once |
| POST | `/:id/rotate` | — | Rotate — new raw key returned once |
| DELETE | `/:id` | — | Revoke |

Every create / rotate / revoke is written to the audit log (Phase 6).

## Frontend

`components/settings/ApiKeysCard.tsx` (Settings → API Keys) — create form with scope checkboxes,
expiration select, and rate-limit input; key list shows scope badges, usage count, last-used,
rate limit, and expiry (with an "Expired" badge); per-key **Rotate** (one-time reveal) and **Revoke**.
