# DataPulse — Multi-Tenant SaaS with AI Analytics

A production-grade, multi-tenant SaaS platform where teams upload CSV/Excel datasets and get
AI-generated insights, anomaly detection, and interactive charts in seconds. Built as a full
end-to-end product: auth, billing, team management, real-time notifications, and a
enterprise-style admin console, all on top of a strict tenant-isolated data model.

> **Demo / portfolio build.** Payments run in mock mode (no Razorpay/Stripe key configured) and
> email falls back to a dev inbox unless a real provider is set up — both are clearly labeled in
> the UI and documented in [`docs/V1-DEMO-MODE.md`](docs/V1-DEMO-MODE.md). Every other feature is
> fully functional.

## Features

- **Multi-tenant workspaces** with role-based access control (Admin / Editor / Viewer) and strict
  per-tenant data isolation enforced at the query layer
- **Authentication**: email/password, Google/GitHub/Microsoft OAuth, two-factor auth (TOTP +
  recovery codes), device session management, JWT access/refresh tokens
- **AI-powered analytics**: upload a CSV/XLSX file → Google Gemini generates a written summary,
  KPIs, trend/anomaly insights, and chart recommendations, with a local statistical fallback when
  no AI key is configured
- **Team management**: invite members by email, accept-invite flow, role changes, a
  "Copy Invite Link" fallback for environments without email delivery
- **Billing**: full Stripe-shaped subscription architecture (plans, usage limits, upgrade/
  downgrade, cancel) running in mock mode pending a live payment provider
- **Report scheduling**: recurring PDF/Excel/CSV report generation emailed to recipients
- **Real-time notifications** via Socket.IO, with per-category email/in-app preferences
- **Audit log** of every security- and data-relevant action, with CSV export
- **API keys** with scoped permissions and per-key rate limiting, for programmatic access
- **Global search** (⌘K / Ctrl+K command palette) across reports, uploads, teammates, and pages
- **Customizable dashboards** with a drag-and-drop widget grid
- **Light/dark theme** with accent colors and a high-contrast mode
- **Platform admin console** (super-admin only) for cross-tenant visibility into tenants and
  revenue

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Redux Toolkit, Tailwind CSS v4, Vite, Framer Motion, Recharts |
| Backend | Node.js, Express, TypeScript, Mongoose (MongoDB), Redis, Socket.IO |
| AI | Google Gemini (`@google/genai`), with a local statistical-analysis fallback |
| Auth | JWT (access + refresh), Passport.js (Google/GitHub/Microsoft OAuth), TOTP 2FA |
| Storage | Cloudinary (file uploads), with a local-disk fallback for development |
| Email | Resend / SMTP / SendGrid, with an Ethereal dev-inbox fallback |
| Payments | Stripe-shaped architecture (mock mode; Razorpay planned for production) |
| Testing | Jest + Supertest (backend), `mongodb-memory-server` for isolated test runs |
| Deployment | Docker, Docker Compose, Nginx |

## Project structure

```
├── client/          React frontend (Vite)
│   └── src/
│       ├── pages/         Route-level page components
│       ├── components/    Reusable UI, grouped by domain
│       ├── store/         Redux Toolkit slices
│       ├── api/           Typed API clients
│       └── hooks/         Custom hooks
├── server/          Express backend (TypeScript)
│   └── src/
│       ├── controllers/   Request handlers
│       ├── services/      Business logic
│       ├── models/        Mongoose schemas
│       ├── routes/        Express routers
│       ├── middleware/     Auth, RBAC, rate limiting, tenant scoping
│       └── config/        Provider setup (DB, Redis, Stripe, Gemini, etc.)
├── docs/            Feature-by-feature technical documentation
└── docker-compose.yml
```

## Getting started

### Prerequisites

- Node.js 20+
- MongoDB (local or Atlas)
- Redis (optional — falls back to an in-memory no-op cache if unavailable)

### 1. Clone and install

```bash
git clone https://github.com/Visweswaranmn/DataPulse.git
cd DataPulse
npm run install:all
```

### 2. Configure environment variables

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Open `server/.env` and fill in at minimum `MONGODB_URI`, `JWT_SECRET`, and `JWT_REFRESH_SECRET`.
Every other integration (Redis, Gemini AI, Cloudinary, OAuth, email, Stripe) is optional and
degrades gracefully — see the comments in `server/.env.example` for exactly what each one
unlocks and how it falls back when absent.

### 3. Run in development

```bash
npm run dev
```

This starts the backend (`:5000`) and frontend (`:3000`) concurrently. Visit
`http://localhost:3000`.

### 4. Run with Docker

```bash
cp server/.env.example server/.env   # fill in real values first
npm run docker:up
```

`docker-compose.yml` requires `MONGO_ROOT_USER`, `MONGO_ROOT_PASS`, and `REDIS_PASSWORD` to be
set (it deliberately fails fast rather than falling back to guessable defaults) — set these in
`server/.env` or your shell environment before running.

## Testing

```bash
cd server && npm test        # Jest + Supertest, isolated in-memory MongoDB
```

## Documentation

Every major feature has a dedicated technical write-up in [`docs/`](docs/), including the
reasoning behind key architecture decisions (e.g. why theming uses CSS layers instead of
`dark:` variants, why OAuth token issuance is centralized, why performance work targeted route
splitting over premature virtualization). Start with [`docs/V1-DEMO-MODE.md`](docs/V1-DEMO-MODE.md)
for what's mocked vs. live in this build.

## License

MIT — see [LICENSE](LICENSE).
