# Global Search (v2.0 — Phase 11)

A `Cmd/Ctrl+K` command palette that searches across the workspace and jumps to any page.

## Honest scope note

The original spec asked for search across "Reports, Uploads, Customers, Products, Users, Tenants,
Settings." Of these, **Customers and Products are not first-class database entities** in this
app — they only exist as values inside uploaded dataset rows (there's no `Customer`/`Product`
collection). Rather than fabricate a fake entity store, this searches the **real, already-persisted
data that exists**: report chart data. Charts titled "Top Products by …" / "Top Customers by …"
carry entity names in their `data[].name` field (produced by `csv.service.ts`'s `aggSum`/`aggAvg`
helpers), so a product/customer search scans ready reports' charts and links each match back to
the report it was found in. This is real functionality over real data, just scoped honestly to
what the data model actually supports.

## Capabilities

| Category | Source | Scope |
|---|---|---|
| Reports | `Report.title` | Tenant |
| Uploads | `Upload.originalName` | Tenant |
| Team (users) | `User.fullName` / `email` | Tenant |
| Products / Customers | Report chart data (see above) | Tenant, ready reports only |
| Tenants | `Tenant.name` / `slug` | **Super-admin only** |
| Pages / Settings | Static list, client-side | Instant, no network round-trip |

## Backend (`GET /api/search?q=`)

`search.service.ts` — `authenticate`-only route (no RBAC tier; every role can search what it can
already read — viewer already has `REPORTS_READ`/`UPLOADS_READ`/`MEMBERS_READ`). Query is
regex-escaped before use; results capped per category (default 6); dataset-entity search is
bounded to the 200 most-recent ready reports per tenant to keep cost predictable. Tenant results
only populate when the caller `isSuperAdmin`.

## Frontend

- **`CommandPalette.tsx`** — the `Cmd/Ctrl+K` modal. Debounces the server call (300ms, 2-char
  minimum); static page/Settings-tab matches render instantly with no debounce. Full keyboard nav
  (↑/↓/Enter/Esc) across a flattened, grouped result list; mouse hover syncs the keyboard selection.
- **`staticPages.ts`** — the client-side "Pages" list: every top-level nav route plus every
  Settings tab (deep-linked via `?tab=`), filtered by admin/super-admin visibility.
- **Settings deep-linking** — `pages/Settings.tsx` now reads `?tab=` via `useSearchParams` on
  mount and writes it back when a tab is clicked, so `/settings?tab=security` (from search, or a
  bookmark) actually opens that tab — added specifically so search results are real navigations,
  not links that silently land on the wrong tab.
- **Trigger** — mounted once in `DashboardLayout` (visible on every authenticated page): a global
  `keydown` listener for `⌘K`/`Ctrl+K`, plus a visible search button in the header (desktop shows
  the shortcut hint, mobile gets an icon button since Ctrl+K doesn't exist on touch keyboards).

## Verification

Server `tsc --noEmit`, client `tsc -b`, full `npm run build`, and client lint all pass clean (zero
new warnings). Route-middleware pattern (`authenticate` only, no `attachTenant`) matches the
precedent already set by the audit-log and dashboard-config routes earlier in this release.
