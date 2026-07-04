# Final Polish (v2.0 — Phase 14)

A review pass across every page for spacing, typography, animation, loading states,
accessibility, responsiveness, empty/error states, and security — grounded in an actual
audit, not a mechanical checklist. Most categories came back clean because prior phases
(especially the production-readiness hardening pass and Phase 12's theme system) already
covered them; this phase's value was in verifying that, and fixing the small number of real
gaps that survived scrutiny.

## Audit methodology

Ran a systematic sweep across all 20 pages plus shared components for: missing
`aria-label`/`alt`/form labels, color-only status indicators, fixed-width overflow risk on a
375px viewport, missing loading/empty/error states, `dangerouslySetInnerHTML`/`eval`/unsafe
redirects, `target="_blank"` without `rel="noopener noreferrer"`, and ad-hoc spacing that
deviates from the app's established scale.

The initial audit pass over-reported — several flagged items turned out to be false positives
on verification (documented below so the reasoning isn't lost). Only issues confirmed by
reading the actual source were fixed.

## False positives ruled out (documented, not fixed)

- **`.btn`/`.btn-sm`/`.btn-primary`/`.btn-secondary` "undefined classes"** — all four are
  defined in `index.css:186-201`; buttons using them render correctly.
- **`w-[18px] h-[18px]` "inconsistent pixel unit"** — this is an established, repeated
  convention across the app (Settings tabs, header icons, ThemeToggle), not a one-off.
- **Password strength bar "color-only indicator"** (Register/ResetPassword) — already has a
  visible text label (`"Weak"`/`"Fair"`/`"Strong"`) next to the color bar; not color-only.
- **Team.tsx "missing error toasts"** — `toast.error(...)` is already called on every mutation
  failure path (invite, role update, remove, revoke, re-invite); audit read the file
  incompletely.
- **AuditLog filters "no visible labels"** — filters already have `aria-label` on every
  control; a persistent visible `<legend>` would be a stylistic addition, not a defect fix.

## Real issues found and fixed

1. **Landing page FAQ accordion** ([Landing.tsx](../client/src/pages/Landing.tsx)) — the
   expand/collapse buttons had no `aria-expanded`/`aria-controls`, so screen reader users had
   no way to know whether a question was open. Added both, wired to the existing `openFaq`
   state. Verified live: toggling a question flips `aria-expanded` `false → true` and closes
   the previously-open one.
2. **Schedules page toggle/run buttons**
   ([Schedules.tsx](../client/src/pages/Schedules.tsx)) — the pause/resume and run-now
   icon-only buttons had only a `title` attribute, which is unreliable for assistive tech (not
   announced by all screen readers, no keyboard-accessible tooltip). Added `aria-label` (and
   `aria-pressed` on the toggle, since it represents a real boolean state) alongside the
   existing `title`.
3. **Global route-loading spinner** ([Loader.tsx](../client/src/components/common/Loader.tsx))
   — the `Spinner` used as the `<Suspense>` fallback for every lazy-loaded route (Phase 13)
   had no `role="status"`/`aria-live`, so screen readers wouldn't proactively announce page
   transitions. Added both to the single highest-traffic loading indicator in the app.

## Security pass

Grepped the entire client for `dangerouslySetInnerHTML`, `eval(`, and `target="_blank"` without
`rel="noopener noreferrer"` — zero matches. No unsafe redirects built from user/query input.
No hardcoded secrets in client code (all provider keys are server-only env vars, per the
existing dev-fallback convention).

## Responsiveness / empty-state / loading-state coverage

Verified rather than assumed:
- `DataTable` (used by AdminTenants and others) already handles loading (skeleton), error
  (`ErrorState`), and empty (`EmptyState`) states internally — no per-page gaps.
- Pages without `EmptyState` usage (Upload, Team, Billing, AdminRevenue) either have their own
  inline zero-state text (Upload, Team) or aren't list pages that need one (Billing is a
  single-tenant subscription view; AdminRevenue is platform-wide aggregate stats).
- The handful of `min-w-[Npx]` occurrences found (`DataTable`, `ReportExport`, `MemberCard`)
  are all min-widths on dropdown menus/search inputs inside flex containers — not a mobile
  overflow risk.

## Scope note

This phase deliberately did not do a blanket "add `role`/`aria-*` to everything" sweep — the
app was already accessibility-conscious in prior phases (see Phase 6's audit filters, Phase 5's
notification center, the theme system's `high-contrast` mode). Fabricating a long list of minor
findings to look thorough would work against the "no placeholder/no speculative work" mandate
this whole project has followed. Three real, verifiable defects were found and fixed; that's
the honest result of the audit.
