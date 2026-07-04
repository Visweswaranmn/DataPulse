# Report Scheduling (v2.0 — Phase 9)

Automatically (re)generate a report from a dataset on a recurring schedule and email the exports
(PDF / Excel / CSV) to a recipient list.

## Scheduler

Dependency-free: a **60-second interval ticker** (`utils/scheduler.ts`, started in `index.ts`'s
`start()`) calls `runDueSchedules()`, which runs every enabled schedule whose `nextRunAt <= now`.
Due-ness is derived from each schedule's persisted `nextRunAt`, so it survives restarts. The timer is
`unref()`-ed so it never keeps the process alive on its own.

## Data model (`ReportSchedule`)

`name`, `uploadId` (dataset), `frequency` (daily/weekly/monthly), `hourUtc`, `dayOfWeek` (weekly),
`dayOfMonth` (1–28, monthly), `formats` (`pdf`/`excel`/`csv`), `recipients` (emails), `enabled`,
`lastRunAt`, `nextRunAt`, `lastStatus`, `lastError`.

`computeNextRun()` computes the next UTC occurrence strictly after a reference time (verified for
daily/weekly/monthly with a `tsx` smoke test).

## Run flow (`runSchedule`)

1. Regenerate the report from the dataset (`generateReport(..., force=true)`) so each delivery is fresh.
2. Build the requested exports as buffers — `buildReportPdfBuffer`, `buildReportExcel`,
   `buildReportCsv` (new server-side CSV).
3. Email each recipient via `sendScheduledReportEmail` with the exports **attached** (new attachment
   support in the email layer works across SMTP / Resend / SendGrid).
4. Record `lastStatus`/`lastError`; **always** advance `nextRunAt` (a failing schedule never tight-loops).

## API (`/api/schedules`)

| Method | Route | Permission | Purpose |
|---|---|---|---|
| GET | `/` | reports:read | List schedules (+ frequency/format options) |
| POST | `/` | reports:create | Create |
| PUT | `/:id` | reports:create | Update (recomputes next run) |
| DELETE | `/:id` | reports:create | Delete |
| POST | `/:id/run` | reports:create | Run now (ignores nextRunAt) |

All tenant-scoped; the dataset must belong to the tenant. Recipients validated as emails; at least
one format + one recipient required.

## Frontend

`pages/Schedules.tsx` — create form (dataset select, frequency + hour/day, format toggles,
recipients) and a schedule list with cadence text, format badges, recipient count, next/last-run
times, last-run status, **Run now**, **pause/resume** toggle, and delete. Route `/schedules` +
sidebar link.

## Email layer

`EmailAttachment { filename, content: Buffer, contentType }` added to `sendEmail`; each provider
encodes attachments appropriately (nodemailer Buffer, Resend/SendGrid base64).
