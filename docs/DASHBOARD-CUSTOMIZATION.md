# Dashboard Customization (v2.0 — Phase 10)

Drag, resize, hide, and save widget layouts on the main Dashboard; supports multiple named
dashboards per user with a default.

## Capabilities

| Feature | Status |
|---|---|
| Drag widgets | ✅ desktop (`react-grid-layout`, pinned to stable v1.5.2 — the newly-installed v2.x had an incompatible experimental API, downgraded before writing any code) |
| Resize widgets | ✅ desktop, min 2×2 grid units |
| Hide / show widgets | ✅ "Hide" button per widget in edit mode + "Hidden widgets" re-add panel |
| Save layouts | ✅ persisted per dashboard |
| Multiple dashboards | ✅ create/switch/delete/set-default via `DashboardSwitcher` |
| Reset layout | ✅ restores the 6-widget default arrangement |
| Responsive | ✅ desktop (≥1024px) gets the draggable grid; below that, widgets render as a simple stacked list (no drag/resize — doesn't make sense on touch, avoided rather than faked) |

## Data model (`DashboardConfig`)

One document per **(tenant, user, dashboard)** — dashboards are personal, not shared across the
team. `name`, `isDefault`, `widgets: [{ id: WidgetType, x, y, w, h, visible }]`. One widget
instance per type (no duplicates in v1).

**Known widget types:** `stats`, `summary`, `charts`, `insights`, `recentReports`, `anomalies` —
each maps 1:1 to a section of the original hand-built Dashboard page.

## Backend (`/api/dashboards`, self-only — every role customizes their own view)

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | List the caller's dashboards. **Auto-seeds** a default "My Dashboard" on first-ever visit so the UI never has nothing to render. |
| POST | `/` `{ name }` | Create (max 10 per user; first one is auto-default) |
| PUT | `/:id` `{ name?, widgets?, isDefault? }` | Update. Setting `isDefault:true` demotes any previous default. |
| POST | `/:id/reset` | Restore the built-in default layout |
| DELETE | `/:id` | Delete (blocked if it's the user's only dashboard; promotes the oldest remaining one to default if the deleted one was default) |

`sanitizeWidgets()` server-side validates shape and de-dupes by widget type before persisting —
malformed client payloads can't corrupt a layout.

## Frontend

- **`components/dashboard/widgets/`** — split into `widgetMeta.ts` (pure data: titles, icons,
  default layout, `mergeWithDefaults`), `WidgetContent.tsx` (the 6 widget components + `WidgetCard`
  shell), `widgetRegistry.ts` (`renderWidget()` dispatcher, uses `createElement` to stay a plain
  `.ts` file). Split this way (rather than one file) to satisfy the project's fast-refresh lint rule
  — mixing component and non-component exports in one file trips it (same fix applied in Phase 1's
  `providerBrand.tsx`/`providerMeta.ts` split).
- **`components/dashboard/DashboardSwitcher.tsx`** — dropdown listing all dashboards, inline
  "New dashboard" input, per-dashboard set-default (star) and delete actions.
- **`pages/Dashboard.tsx`** — rewritten around `react-grid-layout`'s `WidthProvider(GridLayout)`.
  Edit mode toggles `isDraggable`/`isResizable` and shows Save/Reset/Cancel + the hidden-widgets
  panel. `onLayoutChange` only commits position changes to state while `editMode` is true (RGL
  fires it on mount too, which would otherwise cause spurious state writes). All existing
  loading/error/empty states from the earlier production-polish pass are preserved unchanged;
  the grid only renders once stats, report content, and the dashboard config have all loaded.
- **`hooks/useMediaQuery.ts`** — new generic hook (`matchMedia`-backed) driving the desktop/mobile
  layout split.

## Verification

`tsc -b` (client) and the full `npm run build` both pass with no errors; lint has zero warnings
beyond the project's pre-existing, intentional `exhaustive-deps` exceptions. Grid math was
hand-verified: the default layout's two columns (widgets 0–8 and 8–12) both terminate at row 27
with no overlaps.
