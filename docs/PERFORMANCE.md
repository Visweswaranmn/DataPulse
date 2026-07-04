# Performance Optimization (v2.0 — Phase 13)

Grounded in an actual survey of the codebase (bundle composition, image usage, list sizes,
pagination coverage) rather than checking off the spec's item list mechanically. Two items from
the spec are explicitly **not** implemented, with reasoning below, rather than faked.

## 1. Route-level lazy loading

`App.tsx` previously statically imported all 21 pages into one ~1.34MB chunk (Vite's own build
output flagged this). Every one is now `React.lazy()`-loaded behind a single `<Suspense>` boundary
(fallback: the existing `Loader` component), so a route's code only downloads when a user actually
visits it.

## 2. Manual vendor chunking

`vite.config.ts` gained a `manualChunks` function isolating the genuinely heavy, page-specific
dependencies identified by grepping `package.json` against actual usage:

| Chunk | Contents | Only needed by |
|---|---|---|
| `charts` | `recharts` (437 KB / 123 KB gz) | Dashboard, ReportDetail, AdminDashboard/Revenue |
| `grid-layout` | `react-grid-layout`, `react-resizable` (75 KB / 21 KB gz) | Dashboard only |
| `realtime` | `socket.io-client` (41 KB / 13 KB gz) | app-wide (notifications) |
| `vendor` | React, React Router, Redux Toolkit (222 KB / 71 KB gz) | everything, cached independently of page code |

Combined with route splitting: a build now produces ~45 chunks instead of 1 — e.g. a visitor
landing on `/login` no longer downloads `recharts` or `react-grid-layout` at all.

**Verified live**, not just via build output: logged in, navigated `/admin/tenants` →
`/admin/dashboard` → `/admin/revenue`, confirmed each page's own chunk (`AdminTenants.tsx`,
etc.) loaded on-demand via network trace, correct content rendered, zero console errors.

## 3. Server pagination — a real bug found and fixed, not just "added"

`AdminTenants.tsx` (built in Phase 9) called `fetchTenants({ plan, status })` with **no `page` or
`limit`** — silently relying on the backend's default `limit=20`, while `DataTable` then
paginated *client-side* over just those 20 rows. On a platform with more than 20 tenants, the
"page 2" button, search, and sort would have all been silently operating on stale/incomplete data
that never reached the server. The backend (`admin.service.listTenants`) already fully supported
`page`/`limit`/`search` — this was purely a frontend wiring gap.

Fixed by adding a `serverPagination` mode to `DataTable` (`ServerPagination` prop: `page`,
`totalPages`, `total`, `onPageChange`) plus an `onSearchChange` callback so the table's own
(already-debounced) search box forwards queries to the caller instead of filtering locally.
`AdminTenants.tsx` now drives real server calls on page/filter/search change, mirroring the
pattern `Analytics.tsx` already used correctly. Backward compatible — `DataTable` has exactly one
other potential consumption pattern (client mode, unchanged) and this was its only usage site.

**Verified live**: network trace showed `GET /api/admin/tenants?page=1&limit=20` on load and
`GET /api/admin/tenants?page=1&limit=20&search=Test` after typing in the search box — confirming
the fix works end-to-end, not just compiles.

## 4. Memoization

- `StatCard`, `KpiCard`, `InsightCard`, `AnomalyAlert` — rendered in lists across
  Dashboard/ReportDetail, not previously memoized (only `ChartRenderer` was, from Phase 8).
- The 6 dashboard widget components (`StatsWidget`, `SummaryWidget`, `ChartsWidget`,
  `InsightsWidget`, `RecentReportsWidget`, `AnomaliesWidget`) — now memoized, **paired with**
  fixing `Dashboard.tsx`'s `widgetCtx`, which was a fresh object (with two fresh inline callbacks)
  recreated on *every* render and handed to every widget — memoizing the widgets alone would have
  been a no-op since their props always "changed" by reference. `onSelectReport`/`onUpload` are now
  `useCallback`'d and `widgetCtx` is `useMemo`'d, so widgets only actually re-render when the data
  they read changes (e.g. toggling edit-mode UI no longer re-renders the insights/anomalies lists).

## 5. Explicitly not implemented, with reasoning

- **Virtual scrolling** — every list in the app is already page-capped to 10–50 rows (reports,
  uploads, notifications, audit logs, the new server-paginated tenants table). There is no genuine
  unbounded/large-DOM-list case to justify `react-window`-style windowing; adding it would be
  complexity with no measurable benefit.
- **Image optimization** — the entire app has exactly one `<img>` tag: a base64 `data:` URI QR
  code in `TwoFactorCard.tsx`. Lazy-loading, `srcset`, or CDN treatment don't apply to a data URI.
- **React Query cache optimization** — `@tanstack/react-query` isn't in this stack; the app uses
  Redux Toolkit thunks plus a server-side Redis cache (`config/redis.ts`, request-level `cache.get`/
  `cache.set` in several services). Migrating the entire data layer to React Query would be a
  large, high-risk rewrite for a problem the existing stack already reasonably addresses. The
  underlying *intent* (avoid redundant work, stable references) was instead addressed via the
  memoization work above.
