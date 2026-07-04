# v1.0 — Demo/Portfolio Deployment Mode

Scoped decision for v1.0: Razorpay (real payments) and a verified Resend sending domain
(real email) are explicitly deferred. This app ships as a portfolio/demo SaaS — mock billing
and the existing dev email fallback stay as-is, but every feature that depends on them now
fails gracefully with an honest, visible message instead of silently pretending to work.

## What changed

- **Startup log**: `env.ts` now logs `Billing mode: DEMO|LIVE` and `Email mode: DEMO|LIVE` on
  boot, using the same `hasStripeKey()`/`isEmailConfigured()` checks the rest of the app already
  relies on — anyone deploying this build gets immediate, unambiguous visibility into which
  integrations are real vs. mocked.
- **Billing page** ([Billing.tsx](../client/src/pages/Billing.tsx)): the mock-mode banner and
  toasts already existed from earlier work. Fixed one inconsistency — the trust footer
  unconditionally claimed "Secure payments via Stripe" even while the banner above it said
  otherwise. Now conditional: shows "Demo mode — no real payment is processed" when
  `subscription.isMockMode` is true.
- **Forgot Password** ([ForgotPassword.tsx](../client/src/pages/ForgotPassword.tsx)): the
  "Check your inbox" confirmation deliberately gives the same message regardless of whether the
  account exists (prevents email enumeration) — that's unchanged. Added a new, separate note
  that appears when `emailConfigured` is false: a clear "Demo mode" callout explaining the reset
  link won't actually arrive by email. This doesn't weaken the enumeration protection —
  `emailConfigured` is a system-wide constant, not tied to any specific account, so exposing it
  reveals nothing about whether `{email}` exists.
- **`forgotPassword` API response** ([auth.controller.ts](../server/src/controllers/auth.controller.ts)):
  now includes `emailConfigured` alongside the existing message, mirroring the pattern already
  proven for team invites (Copy Invite Link feature).

## A severe, previously-undetected bug found and fixed while verifying this

Testing the "Forgot Password" demo-mode note live surfaced a real `500 Internal Server Error` —
**password reset was completely broken for every password-based user**, not a demo-mode
labeling issue. Root cause: `User.model.ts`'s `pre('validate')` hook (*"a user must have a
password or an OAuth provider"*) checked `!this.password`, but `password` is `select: false` on
the schema — nearly every `User.findOne/findById(...).save()` call site across the codebase
loads the user without `.select('+password')`. Since Mongoose re-runs `pre('validate')` on
*every* `.save()` regardless of which field changed, this meant **any** save on such a document
incorrectly tripped the "no password" branch for any password-based (non-OAuth) user.

Confirmed as a live, previously-broken bug in (at least):
- `requestPasswordReset` (forgot password) — 500 on every request for a password-based user
- `completeMfaLogin` — 500 on completing login for any user with 2FA enabled
- `mfa.service.beginSetup` — 500 when a password-based user tries to *enable* 2FA for the first time
- `resendVerificationEmail`

Rather than patching each call site individually (the same class of bug already appeared twice
this session in different files — `createSuperAdmin.ts` and now this), fixed it once at the
source: the hook now uses Mongoose's `isSelected('password')` to only enforce the check when the
field was actually loaded (or the document is new — `isSelected` returns `true` for unsaved
documents, so the original signup-time protection is fully preserved). This eliminates the
entire bug class rather than one instance of it.

**Verified live**: the exact `forgotPassword` request that 500'd now returns 200 with the
correct reset flow; the exact `beginSetup` (2FA setup) request that would have 500'd now returns
a valid QR code. Full `tsc`/build/test suite (6/6 suites, 21/21 tests) still passes.

## What still requires the user's own action (out of scope for v1.0)

- A verified domain on Resend, if real email delivery is ever wanted.
- A Razorpay account/integration, if real payment processing is ever wanted (Stripe's
  architecture stays intact as a drop-in-replaceable reference implementation).

Neither blocks deployment — the app boots and runs its full feature set without them, and every
dependent feature now labels itself honestly instead of pretending to work.
