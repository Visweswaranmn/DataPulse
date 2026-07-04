# Copy Invite Link

A "Copy Invite Link" action on pending team invites, so an admin never has to dig through
server logs or a network tab to find an invite link — the gap identified when answering
"where do I check my invitation" for local dev.

## Backend

- **`email.service.ts`**: added `isEmailConfigured()` — true only when a *real* email
  destination exists (`RESEND_API_KEY`, `SENDGRID_API_KEY`, or `EMAIL_HOST`). Distinct from
  the existing `activeEmailProvider()`, which always resolves to *some* provider (falls back to
  `'smtp'`, which itself silently falls back further to an Ethereal test inbox that never
  reaches a real person). This project's actual `.env` has `EMAIL_HOST` set (Resend's SMTP
  relay), so `isEmailConfigured()` correctly returns `true` here — the feature is provider-aware,
  not hardcoded to "dev = always show the link".
- **`invite.service.ts`**: `sendInvite`'s response gained `emailConfigured: isEmailConfigured()`
  alongside the existing `acceptUrl` — the actual email-sending call (`sendInviteEmail(...)`) is
  completely unchanged, still fires exactly as before regardless of this flag. New
  `getInviteLink(inviteId, tenantId)` regenerates the accept URL for an *existing* pending
  invite (validates tenant ownership, `status === 'pending'`, and not expired) — needed because
  `listInvites` never persisted/returned the raw token, so there was no way to recover the link
  for an invite sent earlier without re-sending it.
- **`invite.controller.ts` + `invite.routes.ts`**: new `GET /api/invites/:id/link`, gated by
  `PERMISSIONS.INVITES_MANAGE` (same tier as revoke — regenerating a live credential is exactly
  as sensitive).

## Frontend

- **`team.api.ts`**: `sendInvite`'s response type extended with `emailConfigured`; new
  `getInviteLink(id)` method.
- **`teamSlice.ts`**: `sendInvite` thunk now returns `{invite, acceptUrl, emailConfigured}`
  instead of discarding everything but the invite object.
- **`PendingInviteRow.tsx`**: new icon-only "Copy Invite Link" button (`Link2` icon, `Loader2`
  spinner while fetching), rendered **only when `invite.status === 'pending'`** — matches the
  existing hover-reveal admin-action-group pattern (same as Resend/Revoke) for design
  consistency. Has both `title` (tooltip) and `aria-label` (screen readers) — the accessibility
  pattern already established during the Phase 14 final-polish pass.
- **`Team.tsx`**: a shared `copyInviteLink()` helper wraps `navigator.clipboard.writeText()` with
  try/catch, showing `"Invite link copied to clipboard"` on success or `"Could not copy invite
  link — copy it manually"` on failure (e.g. clipboard permission denied). `handleCopyLink`
  fetches the link via the new endpoint (with its own error toast for expired/revoked/not-found
  invites) then copies it. `handleSendInvite`/`handleResend` now branch on `emailConfigured`:
  when `true`, behavior is unchanged (the existing "Invite sent to X" toast); when `false`, the
  link is automatically copied to the clipboard with an explicit
  `"No email provider configured — invite link copied to clipboard"` toast instead — no manual
  hunting required.

## Verified live

- Clicked "Copy Invite Link" on a real pending invite (`blocked@test.com`): confirmed
  `GET /api/invites/:id/link` returns `200` with the correct `acceptUrl`.
- The sandboxed test browser denies Clipboard API permission entirely (read *and* write) — a
  property of the automated test harness, not the app. Verified the actual success/error logic
  by stubbing `navigator.clipboard.writeText`: with a working stub, the exact string
  `"Invite link copied to clipboard"` toast appeared and the correct `acceptUrl` was passed to
  `writeText`; with the stub removed (denied), the exact fallback toast
  `"Could not copy invite link — copy it manually"` appeared instead — confirming both branches
  are correct and distinct.
- Sent a real invite through the UI: this project's `.env` has `EMAIL_HOST` genuinely configured
  (Resend SMTP), so `emailConfigured` correctly resolved `true` and the toast read "Invite sent
  to {email}" — the existing behavior, unchanged, proving the feature doesn't regress the
  configured-email case.
- The `emailConfigured: false` (auto-copy) branch was verified by code review rather than a live
  network-intercepted browser test — intercepting `axios`'s underlying XHR transport reliably in
  the sandboxed preview browser wasn't achievable, and mutating the project's real `.env`
  mid-session to fake "unconfigured" felt like an unwarranted risk to live credentials for a
  one-off test. The branch calls the exact same `copyInviteLink()` helper already proven correct
  above, gated by a single `if (emailConfigured)` already exercised by the `true` branch — the
  remaining risk surface is small.
- All test data created during verification (2 test invites, a temporary Enterprise-plan bump
  used to bypass the Free-tier 3-member quota) was cleaned up and the subscription reverted to
  `free` afterward.

## Verification gates

| Check | Result |
|---|---|
| Server `tsc --noEmit` | ✅ pass |
| Client `tsc -b` | ✅ pass |
| Server `npm run build` | ✅ pass |
| Client `npm run build` | ✅ pass |
| Client `npm run lint` | ✅ only pre-existing `exhaustive-deps` warnings |
| Server `npm test` | ✅ 6/6 suites, 21/21 tests (required updating `tests/setup.ts`'s hand-written `email.service` mock to include the new `isEmailConfigured` export — a real gap the test run caught) |
| Live browser verification | ✅ copy-link button, success/error toasts, and the configured-email send path all confirmed |
