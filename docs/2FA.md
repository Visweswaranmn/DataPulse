# Two-Factor Authentication (v2.0 — Phase 2)

DataPulse supports **TOTP-based two-factor authentication** (Google Authenticator, Authy,
1Password, etc.) with single-use **recovery codes**. 2FA is opt-in per user and layered on top
of the existing password/OAuth login without changing either.

## Capabilities

| Feature | Status |
|---|---|
| TOTP (RFC 6238, 30s / 6-digit, ±1 step drift) | ✅ `otplib@12` |
| QR-code enrolment + manual secret entry | ✅ `qrcode` |
| Recovery codes (10, single-use) | ✅ sha256-hashed at rest |
| Enable / disable (code-protected) | ✅ |
| Regenerate recovery codes | ✅ |
| Two-step login challenge | ✅ |
| Status + remaining-codes display | ✅ Settings → Security |

## Data model (`User`)

| Field | Notes |
|---|---|
| `mfaEnabled: boolean` | gate flag |
| `mfaSecret?: string` | confirmed base32 TOTP secret — `select:false` |
| `mfaPendingSecret?: string` | secret during setup, before first verify — `select:false` |
| `mfaRecoveryCodes?: string[]` | **sha256 hashes** of codes — `select:false` |
| `mfaEnabledAt?: Date` | audit timestamp |

Secrets are `select:false` **and** stripped in the model's `toJSON` transform, so they never
leave the server even accidentally.

## API (all `/api/auth/...`)

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/mfa/setup` | JWT | Generate a pending secret + QR (`{ otpauthUrl, qrDataUrl, secret }`) |
| POST | `/mfa/enable` `{ code }` | JWT | Verify code → enable → returns `recoveryCodes` **once** |
| POST | `/mfa/disable` `{ code }` | JWT | Verify TOTP/recovery code → disable |
| POST | `/mfa/recovery-codes` `{ code }` | JWT | Regenerate recovery codes (invalidates old) |
| GET | `/mfa/status` | JWT | `{ enabled, recoveryCodesRemaining }` |
| POST | `/mfa/verify-login` `{ mfaToken, code }` | public | **Step 2 of login** — exchanges a valid code for a session |

## Login flow

1. `POST /auth/login { email, password }`
   - No 2FA → `{ user, token }` + refresh cookie (unchanged behaviour).
   - 2FA on → `{ mfaRequired: true, mfaToken }` — **no session, no cookie yet**. `mfaToken` is a
     5-minute JWT (`type:'mfa'`, no role/tenant claims — it cannot authorize anything).
2. `POST /auth/mfa/verify-login { mfaToken, code }` — accepts a TOTP **or** a recovery code
   (recovery codes are consumed on use). On success → `{ user, token }` + refresh cookie.

Frontend: `Login.tsx` renders a second "Two-factor verification" step; `authSlice` exposes
`loginUser` (returns the challenge) and `verifyMfaLogin` (completes it).

## Security notes

- All management endpoints are **self-only** (act on `req.user.userId`).
- Disable / regenerate require a **currently valid** code — a stolen session alone can't turn 2FA off.
- Recovery codes are single-use and stored only as sha256 hashes.
- The MFA challenge token is short-lived and privilege-free; it is not accepted by `authenticate`
  (which requires `type:'access'`).
- No new dependencies affect the auth of non-2FA users — the flow is fully backward-compatible.
