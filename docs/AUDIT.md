# Audit Log Viewer (v2.0 — Phase 6)

An admin-only, tenant-scoped activity trail with filtering and CSV export. Builds on the existing
`AuditLog` model + `recordAuditLog` (fire-and-forget, never blocks the audited action).

## Tracked actions

| Area | Actions |
|---|---|
| Auth | `auth.login` (password / 2fa), `auth.logout` |
| Security | `security.password_changed`, `security.mfa_enabled`, `security.mfa_disabled` |
| Members | `member.role_updated`, `member.removed`, `invite.sent`, `invite.revoked` |
| Settings | `workspace.updated`, `workspace.deactivated` |
| Billing | `billing.plan_changed`, `billing.subscription_canceled` |
| Data | `upload.created`, `upload.deleted`, `report.deleted`, `report.exported` |
| API keys | `apikey.created`, `apikey.revoked` |
| Platform | `tenant.suspended`, `tenant.activated`, `tenant.deleted` |

New wiring this phase: login/logout, password change, 2FA enable/disable, upload created, API-key
create/revoke, report exported. The rest were already recorded by member/invite/billing/tenant flows.

## Access & scope

- **Admin-only** (`requireRole('admin')`). Viewers/editors get 403 — the trail can expose every
  member's actions.
- **Tenant-scoped** via `req.user.tenantId`. Entries auto-expire after 1 year (model TTL index).

## Filters

Date range (`fromDate`/`toDate`), user (`actorId`), and action. `GET /audit/filters` returns the
available action list + the distinct actors who have generated entries (for the dropdowns).

## API (`/api/audit`, admin-only)

| Method | Route | Purpose |
|---|---|---|
| GET | `/` `?action=&actorId=&fromDate=&toDate=&page=` | Paginated, filtered trail (actor populated) |
| GET | `/filters` | Filter options (actions + actors) |
| GET | `/export` `?<same filters>` | Full CSV (≤10k rows) with `Content-Disposition` attachment |

## Frontend

`pages/AuditLog.tsx` — filter bar (action / user / date range), server-paginated table
(Time · Actor · Action badge · Target), **Export CSV** button, skeleton/empty/error states.
Route `/audit`; sidebar link shown **only to admins**. Non-admins who navigate directly see an
"Admins only" notice.
