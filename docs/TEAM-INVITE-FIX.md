# Team Invitation — Accept Flow Fix

Fixes a severe, confirmed bug: team invite emails linked to `/invite/accept?token=...`, but no
frontend route existed for that path — every invited user hit a 404 and could never join. Also
brought the accept-invite login path in line with the session-binding architecture introduced in
Phase 3, which it predated and had drifted from.

## The two problems

1. **Missing frontend page.** `email.service.ts`'s invite email correctly links to
   `${CLIENT_URL}/invite/accept?token=...`, and the backend (`GET /api/invites/verify/:token`,
   `POST /api/invites/accept/:token`) was fully implemented — but `App.tsx` had no route for
   `/invite/accept` at all, so the link 404'd unconditionally.
2. **Stale token issuance.** `invite.service.ts`'s `acceptInvite` issued only a bare access token
   via `signAccessToken(...)` directly, with no session and no refresh token — a leftover from
   before Phase 3 centralized token issuance into `auth.service.issueSessionTokens()` + a
   `session.service.createSession()` call in every other login path (password, 2FA, OAuth).
   An invite-accepted login never showed up in Session Management and had no way to silently
   refresh once the access token expired.

## Backend changes

- **`auth.service.ts`**: exported the existing `toSafeUser()` mapper (was a private helper) so
  other services can build a consistent `SafeUser` shape — no behavior change.
- **`invite.service.ts`**: `acceptInvite` no longer imports `signAccessToken` or issues tokens.
  It now returns `{ user: SafeUser, isNewUser, tenant }` — the same shape as OAuth's
  `OAuthResult`, delegating token issuance to the caller.
- **`invite.controller.ts`**: after calling the service, creates a device session via
  `sessionService.createSession(...)` and issues both tokens via
  `issueSessionTokens(result.user, sessionId)`, sets the `refreshToken` httpOnly cookie (same
  `REFRESH_COOKIE_OPTIONS` as `auth.controller.ts`), and logs an `auth.login` audit entry with
  `metadata: { method: 'invite_accept', isNewUser }` — mirroring the password/2FA/OAuth paths
  exactly.

## Frontend changes

- **`pages/AcceptInvite.tsx`** (new) — mirrors `ResetPassword.tsx`'s structure: reads `token`
  from the URL, calls `GET /invites/verify/:token` on mount to render "Join {tenant}, invited by
  {inviter} as {role}" with the existing `RoleBadge` component, shows a full-name + password +
  confirm form (same password-strength UI as `Register.tsx`), submits to
  `POST /invites/accept/:token`, and redirects to `/dashboard` on success.
- **`api/team.api.ts`**: added `verifyInvite` and `acceptInvite` methods (public — the token
  itself is the credential, no auth header required) plus `InvitePreview`/`AcceptInviteResult`
  types matching the actual backend response shapes.
- **`store/slices/authSlice.ts`**: added an `acceptInvite` thunk (mirrors `registerUser`) that
  stores the returned token/user in `localStorage` and updates auth state.
- **`hooks/useAuth.ts`**: exposed `acceptInvite` alongside the existing `login`/`register`.
- **`App.tsx`**: registered `/invite/accept` as a lazy-loaded public route.

## Verified live, end-to-end

Sent a real invite via the API, extracted the actual `acceptUrl` from the response (same one the
email template sends), navigated to it exactly as an invited user would, confirmed:
- The page renders the correct tenant name, inviter, invitee email, and role badge (no 404).
- Submitting the form successfully creates the account, redirects to `/dashboard`, and the new
  member sees the correct role in the sidebar and a "Welcome to {tenant}" toast.
- `GET /api/auth/sessions` for the new user returns exactly one session with `current: true` —
  confirming the session-creation fix works, not just that login succeeds.
- The `refreshToken` cookie is set (httpOnly, correctly invisible to `document.cookie` — verified
  via the network trace showing the accept response, not by expecting it in JS).

All test data (the test user, session, tenant membership, invite record, and temporarily-bumped
subscription plan used to bypass the Free-tier member quota for testing) was cleaned up
afterward.

## Verification gates

| Check | Result |
|---|---|
| Server `tsc --noEmit` | ✅ pass |
| Client `tsc -b` | ✅ pass |
| Server `npm run build` | ✅ pass |
| Client `npm run build` | ✅ pass |
| Server `npm test` | ✅ 6/6 suites, 21/21 tests |
| Live end-to-end browser verification | ✅ full accept flow confirmed working |
