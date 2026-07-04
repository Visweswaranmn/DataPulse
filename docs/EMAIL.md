# Email Notification System (v2.0 — Phase 4)

Transactional email with a pluggable provider layer. All sends go through one core
(`services/email.service.ts › sendEmail`) that **never throws** — a flaky provider can never
break the request that triggered it (login, billing, report generation, etc.).

## Providers

Selected by `EMAIL_PROVIDER` (or auto-detected from available keys). No extra SDK dependency —
Resend/SendGrid use their HTTP APIs via native `fetch`.

| Provider | Config | Mechanism |
|---|---|---|
| `smtp` (default) | `EMAIL_HOST/PORT/SECURE/USER/PASS` | Nodemailer. Falls back to an **Ethereal** test inbox in dev when no host is set (preview URL logged). |
| `resend` | `RESEND_API_KEY` | `POST https://api.resend.com/emails` |
| `sendgrid` | `SENDGRID_API_KEY` | `POST https://api.sendgrid.com/v3/mail/send` |

`EMAIL_FROM` sets the sender (e.g. `DataPulse <noreply@yourdomain.com>`). `activeEmailProvider()`
resolves the effective provider: explicit `EMAIL_PROVIDER` if its key is present, else auto-detect
(`RESEND_API_KEY` → resend, `SENDGRID_API_KEY` → sendgrid), else `smtp`.

## Events & triggers

| Email | Trigger | Source |
|---|---|---|
| Invite | Team member invited | `invite.service` → `sendInviteEmail` |
| Welcome | Registration | `auth.service.registerUser` |
| Email verification | Registration / resend | `auth.service` |
| Password reset (link) | Forgot-password | `auth.service.requestPasswordReset` |
| **Report ready** | Report finishes generating | `analytics.service.generateReport` → `sendReportReadyEmail` |
| **Login alert** | Sign-in from a **new** browser/OS | `session.service.createSession` → `sendLoginAlertEmail` |
| **Security alert** | Password changed/reset, 2FA enabled/disabled | `auth.service`, `mfa.service` → `sendSecurityAlertEmail` |
| **Subscription** | Plan upgrade (mock) / cancel | `billing.controller` → `sendSubscriptionEmail` |

All new events are **best-effort / fire-and-forget** (`void send…()`), so they never delay or fail
the originating action.

### Login-alert noise control

`session.service` only emails when the sign-in's `browser`+`os` combination hasn't been seen for the
user before — routine logins from a known device don't generate mail.

## Design notes

- One shared responsive HTML `layout()` keeps every template on-brand.
- Every template ships both `html` and `text` parts.
- Errors are logged with the provider name and swallowed.
- Per-user opt-out preferences are **Phase 5** (Notification Center) — this phase delivers the
  transport + templates + triggers.

## Files

`services/email.service.ts` (core + provider senders + all templates); triggers in
`auth.service.ts`, `mfa.service.ts`, `session.service.ts`, `analytics.service.ts`,
`controllers/billing.controller.ts`. Config in `.env.example` (Email section).
