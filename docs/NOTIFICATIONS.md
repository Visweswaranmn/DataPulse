# Notification Center (v2.0 — Phase 5)

Upgrades the existing real-time notification system with **categories, a full center page,
archive, delete, and per-user preferences** (which also gate Phase 4 emails).

## Capabilities

| Feature | Status |
|---|---|
| Unread count (bell badge) | ✅ existing |
| Real-time delivery (Socket.IO) | ✅ existing |
| **Categories** — reports / billing / team / security / system | ✅ |
| **Notification Center page** (`/notifications`) | ✅ filters, pagination, empty/loading/error |
| Mark one / mark all read | ✅ |
| **Archive** one / archive all read / restore | ✅ |
| **Delete** | ✅ |
| **Per-category preferences** (in-app + email) | ✅ Settings → Notifications |

## Data model

- `Notification` gains `category` (derived from `type` via `CATEGORY_BY_TYPE`, stored for query) and
  `archivedAt` (soft archive; excluded from the default inbox, shown in the Archived view).
- New `NotificationPreference` — one doc per user, `channels: { [category]: { inApp, email } }`.
  Missing doc ⇒ everything on (see `defaultChannels`).

## Preference gating

- **In-app:** `createNotification` skips creation (returns `null`) when the recipient muted that
  category's in-app channel.
- **Email:** the Phase 4 triggers call `shouldSendEmail(userId, category)` before sending —
  report-ready (`reports`), subscription (`billing`), and login-alert (`security`) emails respect it.
- **Always-on:** critical security emails (password change/reset, 2FA enable/disable) ignore
  preferences by design.

New sign-ins now also create an in-app `auth.new_login` notification (security category), so the
login alert appears in the bell/center as well as email.

## API (`/api/notifications`, self-only)

| Method | Route | Purpose |
|---|---|---|
| GET | `/` `?category=&archived=&unreadOnly=&page=` | List (returns `categoryCounts` for badges) |
| GET | `/unread-count` | Bell badge |
| PATCH | `/:id/read`, `/read-all` | Mark read |
| PATCH | `/:id/archive` `{archived}`, `/archive-read` | Archive / restore |
| DELETE | `/:id` | Delete |
| GET / PUT | `/preferences` | Read / update channel prefs |

## Frontend

- `pages/Notifications.tsx` — category rail with unread badges, inbox/archived toggle, per-item
  read/archive/delete, pagination, skeleton/empty/error states. Route + sidebar nav added.
- `NotificationBell` now shows the latest 6 with a **"View all notifications"** link to the center.
- `components/settings/NotificationPrefsCard.tsx` — per-category in-app + email toggles (Settings →
  Notifications), optimistic save.
