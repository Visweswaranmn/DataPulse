# OAuth Authentication (v2.0 — Phase 1)

DataPulse supports social sign-in via **Google**, **Microsoft**, and **GitHub**, alongside
the existing email/password flow. OAuth is **credential-gated**: a provider is only active
when its `CLIENT_ID`/`CLIENT_SECRET` are set in `server/.env`. Unconfigured providers return
`503` and are hidden/greyed in the UI.

## Capabilities

| Feature | Status |
|---|---|
| Google login | ✅ |
| Microsoft login (Azure AD + personal) | ✅ |
| GitHub login | ✅ |
| New-user creation (tenant + owner) | ✅ |
| Account linking by verified email | ✅ |
| Avatar import | ✅ |
| JWT access + refresh token issuance | ✅ |
| Provider disconnect | ✅ |
| Connections settings page | ✅ Settings → Connections |

## Configuration

Set these in `server/.env` (see `.env.example`). `SERVER_URL` builds the callback URLs.

```
SERVER_URL=http://localhost:5000
GOOGLE_CLIENT_ID=…        GOOGLE_CLIENT_SECRET=…
MICROSOFT_CLIENT_ID=…     MICROSOFT_CLIENT_SECRET=…   MICROSOFT_TENANT=common
GITHUB_CLIENT_ID=…        GITHUB_CLIENT_SECRET=…
```

Provider redirect/callback URIs to register:
- Google:    `{SERVER_URL}/api/auth/google/callback`
- Microsoft: `{SERVER_URL}/api/auth/microsoft/callback` (Graph delegated scope `User.Read`)
- GitHub:    `{SERVER_URL}/api/auth/github/callback`

## API

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/auth/{provider}` | public | Start OAuth handshake (full-page redirect) |
| GET | `/api/auth/{provider}/callback` | public | Provider callback → sets refresh cookie, redirects to `/oauth/callback?token=…` |
| GET | `/api/auth/oauth/connections` | JWT | List caller's linked providers + `hasPassword` + which providers the server has configured |
| DELETE | `/api/auth/oauth/connections/:provider` | JWT | Unlink a provider from the caller |

`{provider}` ∈ `google | microsoft | github`.

## Sign-in resolution (server/src/services/oauth.service.ts)

1. **Already linked** (`provider` + `providerId` match) → log in.
2. **Same email exists** → link this provider to that account, mark email verified, log in.
3. **Neither** → create a new tenant (workspace) + admin owner user, mirroring email/password
   registration (with rollback on partial failure).

## Safety & RBAC

- Connection endpoints are **self-only** — they act on `req.user.userId` from the JWT; there is
  no way to read or mutate another user's connections.
- **Disconnect guard:** a user must always retain at least one sign-in method. Removing the last
  provider on a password-less account returns `400` ("Set a password first"). The `User` model's
  `pre('validate')` hook (password OR ≥1 provider) is the backstop.
- Multi-tenant isolation is preserved — OAuth users are scoped to the tenant created/matched at
  sign-in, exactly like email/password users.

## Frontend

- **Login/Register:** `components/auth/OAuthButtons.tsx` renders all three providers (full-page
  nav to `/api/auth/{provider}`).
- **Connections management:** Settings → **Connections** (`components/settings/ConnectionsCard.tsx`)
  lists connected/available providers with connect + disconnect, loading/empty/error/retry states.
- Provider brand icons/labels are shared via `components/auth/providerBrand.tsx` (icons) and
  `providerMeta.ts` (data).
