# Theme System (v2.0 — Phase 12)

Light / Dark / System theme, 6 accent colors, and a high-contrast mode — scoped to the
authenticated app only.

## Approach — why this isn't `dark:` variants everywhere

The app's ~90 components hardcode Tailwind color utilities directly (`bg-white`, `text-gray-900`,
`bg-indigo-600`, …) rather than semantic tokens. Retrofitting `dark:` variants onto every one of
those classes across every file would be the "textbook" approach, but at this scope it's also the
highest-regression-risk option on an already-shipped, polished light theme.

Instead, this **retargets the exact Tailwind classes already in use** (surveyed via `grep`, not
guessed) through CSS custom properties, all from one file (`index.css`). Because Tailwind's own
utilities live inside its `@layer utilities` cascade layer, any plain/unlayered rule automatically
wins over them — no `!important`, no specificity hacks, no component edits. Concretely:

```css
.dark .text-gray-400 { color: var(--text-400); }      /* dark-mode surface remap */
.text-indigo-600     { color: var(--accent-600); }     /* accent-color remap, always on */
```

**Zero component files were touched for color logic.** The only component changes were structural:
adding `data-accent`/`.dark`/`.high-contrast` to `DashboardLayout`/`AdminLayout`'s root wrapper,
and fixing 3 places that hardcoded `#fff` instead of the already-existing (previously unused)
`--bg-card` variable.

## Scope boundary — public pages are unaffected, on purpose

`.dark`, `[data-accent]`, and `.high-contrast` are applied to **`DashboardLayout`/`AdminLayout`'s
own wrapper div**, not `<html>`. Landing, Login, Register, and other public/auth pages render their
own JSX (never wrapped by those layouts) and keep the fixed light indigo brand look regardless of
a signed-in user's preference — the same pattern Notion, Linear, and Vercel use (marketing/auth
pages don't inherit the in-app theme). **Verified live**: with `dark` + `emerald` accent + high
contrast all set, `/login`'s card stayed `#FFFFFF` and its submit button stayed indigo `#4F46E5`.

## What's covered

| Feature | Mechanism |
|---|---|
| Light / Dark / System | `.dark` class, `prefers-color-scheme` media query for "System" |
| 6 accent colors (Indigo/Blue/Violet/Emerald/Rose/Amber) | `[data-accent]` redefines `--accent-500/600/700` (real Tailwind palette hexes) + `--accent-50/100/200/400`; dark-mode pale tints derive via `color-mix()` against the same base so they don't need per-accent dark values |
| High contrast | `.high-contrast` boosts muted text to full-contrast, thickens card/input/button borders, widens focus rings — reads the same theme-aware variables, not a re-derived palette |
| Persistence | `localStorage` only (`dp_theme_prefs`) — no backend model, matching how virtually every SaaS dashboard does it |

## Deliberately left alone

- `text-white`/`border-white` (text/borders on colored surfaces — correct in both themes as-is)
- `bg-gray-900/950`+`border-gray-800` (AdminSidebar's own intentionally-dark navy sidebar, the
  admin "Refresh" button's deliberate black styling) — already dark by design, don't need remapping
- Modal backdrop scrims (`bg-gray-900/30`, `/40`) — always dark, correct in both themes
- The outer browser/window scrollbar — only *inner* scroll containers within the `.dark`-tagged
  shell get themed scrollbar-thumb colors (a minor, documented limitation, not worth `<html>`-level
  scoping given the public-page trade-off it would force)

## Files

- `hooks/useTheme.ts` — types, `ACCENT_COLORS`, context, the `useTheme()` hook, localStorage load/save
- `hooks/ThemeProvider.tsx` — the provider component (split from `useTheme.ts` to satisfy the
  project's fast-refresh lint rule — same fix pattern as Phase 1's `providerBrand` split)
- `components/settings/AppearanceCard.tsx` — Settings → Appearance tab (mode buttons, accent
  swatches, high-contrast toggle)
- `index.css` — the whole override layer, clearly marked `THEME SYSTEM` section

## Verified live (not just build-checked)

This is the one v2.0 phase with real interactive browser tooling available, so it got a genuine
click-through pass against a running app + real backend + real login, not just `tsc`/build/lint:
- Dark mode: shell/card/text computed colors matched the design hex-for-hex (`#0B1120`/`#131B2E`/`#F1F5F9`)
- Accent switching: `.text-indigo-600` live-retinted to `#059669` on selecting Emerald — confirmed
  the "retarget existing utility classes" mechanism genuinely works app-wide, not just in theory
- High contrast: boosted borders/text confirmed (one apparent failure during testing turned out to
  be a Vite-HMR stale-node-style-cache artifact — resolved on page reload, not a real bug; full
  build was already clean throughout)
- Settings `?tab=appearance` deep-link opens the right tab (built on Phase 11's URL-sync fix)
- Preferences persist correctly across a hard reload
