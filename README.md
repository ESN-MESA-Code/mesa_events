# MESA Events Platform

ESN MESA's internal web platform for the monthly event workflow: ideas → month schedule →
volunteer form → OC/helper allocation → Google Chat spaces → event descriptions and Comms review →
attendance → hand-in (photos, attendance list, receipts) → reimbursements and payouts.

- **Spec:** [`docs/SPEC.md`](docs/SPEC.md) (authoritative) · **Decisions:** [`docs/DECISIONS.md`](docs/DECISIONS.md) ·
  **Status:** [`docs/PROGRESS.md`](docs/PROGRESS.md)
- **Stack:** Next.js 16 (App Router, React 19, TypeScript, Tailwind 4, shadcn-style components,
  TanStack Table, dnd-kit, date-fns + @date-fns/tz, react-hook-form + zod) and Supabase (Postgres,
  Auth, Realtime, Storage, RLS, pg_cron, pg_net). Attendance comes from MESAttendance; the
  description template from the ESN event description bot.
- **Portable:** standalone Node server, no Vercel features, all scheduling in pg_cron,
  configuration in env, `Dockerfile` + `docker-compose.yml`.

---

## Run it locally

Needs Node 22+ and Docker (or Podman). Nothing here touches a real Supabase project or Google.

```bash
npm install
```

```bash
npm run supabase:start
```

```bash
npm run seed:staging
```

```bash
npm run dev:local
```

Open http://localhost:3000 and pick someone under **Local test sign-in**. Everyone lands on
**Home** ("what's next for me": the open volunteer form, their events with the next step and
deadline, open slots, claims that need something, and a card per team queue for team members).
The list has two groups: the **demo data's people** – the same personas as the staging site's
demo sign-in (Events team, Member, OC, Helper, Comms, Finance, HR,
Board, Admin, Newcomer) – and the **test accounts** of `supabase/seed.sql` the automated tests
use. The local sign-in exists only in development against a Supabase on your machine; production
builds compile it out (tested).

`seed:staging` loads the demo data – the same as on the staging site (docs/STAGING.md): 23
fictional members and four months around today with every workflow state (ideas, the volunteer
form, the roster, descriptions, attendance, hand-ins, claims, pretix links and advertising to-dos), office hours, Stammtisch,
Tuesday Talks, board meetings and internal events, cash boxes, budgets and room requests. Dates move with
today: run it again to start over (`npm run staging:reset` wipes everything else first).

Good to know:

- The local Supabase uses ports **544xx** (API 54421, DB 54422) so it can run next to
  MESAttendance's stack.
- **Google services run on fakes** without a service account: spaces,
  members, messages, Drive folders and files are recorded in the `fake_*` tables
  (Admin page shows "fake mode"). `npm run fake:drive -- <event id> [n]` puts files into an event's
  photo folder, as members would in Drive.
- **History from the description bot:** export the bot's database Sheet (each semester tab as CSV,
  or one JSON file – or the `_Registry` tab as CSV) and run `npm run import:bot-archive -- <files…>`
  (`--dry-run` first); see docs/DECISIONS.md ("D – Get inspired"). Then sort them into categories
  and formats: `npm run sort:events` (a dry run; `--apply` writes) or under Events team →
  Categories and formats.
- **ESN Activities:** Comms installs the browser script from Team → Comms → ESN Activities script
  (Tampermonkey, personal access token).
- **Background jobs** (Chat, Drive, role sync): pg_cron calls `POST /api/jobs/run` every 30 s
  while `dev:local` runs; `npm run jobs:run` runs them at once. Failed jobs retry with backoff;
  admins see and retry them under **Admin**.
- `npm run supabase:reset` rebuilds the database from the migrations and `supabase/seed.sql`.
- After a schema change: `npm run gen:types` (types/database.ts); after adding a server action in
  `lib/actions/*`: `npm run gen:actions` (writes `app/actions/*`; each action declares the pages it revalidates).

## Tests

| Command | What | Needs |
|---|---|---|
| `npm test` | Unit: allocation, reimbursement rules (every SPEC row) and claim steps, description template, 4,096 limit and search, Berlin dates, auth/open redirects, local login, security headers, Google clients, Chat texts, checklist and next step, cycle steps, My events grouping, plurals, navigation, breadcrumbs, activity texts, generated actions and their revalidation | nothing |
| `npm run test:db` | RLS matrix (every table × 11 roles × select/insert/update/delete, cross-event, anonymous), planning, Chat jobs, descriptions, attendance (ported MESAttendance tests), reimbursements and hand-in photo Storage, server actions re-checking roles | local Supabase |
| `npm run build:local` then `npm run test:bundle` | No service-role key, jobs secret, Google key or test password in `.next/static`; local sign-in compiled out; no source maps | a production build |
| `npm run test:e2e` | Playwright against the **production** build: the whole month across roles (idea → paid reimbursement), dropout and replacement, cancelling and reopening, a cycle's hand-in and Done step, Comms review, Home per role, locked volunteer form and Events clearing a response, cycle month validation, executive read-only Finance, every role's pages at 375 px, security (CSP nonce, headers, job route secret, local login 404, sign-in and confidentiality gates, No access, open redirects, IDOR on every `[id]` route, no receipt photos), the public website behind its password (lock, unlock, rate limit, Admin switch), public form, kiosk, legal pages | local Supabase, Chromium (`npx playwright install chromium`) |

`npm run lint` and `npm run typecheck` check the code; `npm run gen:actions -- --check` that the
generated server actions are up to date. `.github/workflows/ci.yml` runs all of it (plus a
types-drift check and the Docker build) on GitHub against a local Supabase in the runner. Stop `dev:local` before `test:db` and
`test:e2e` (its pg_cron job runner would work on the tests' jobs). `test:e2e` builds first; set
`E2E_SKIP_BUILD=1` to reuse the last `build:local`.

Both suites use the same local database as `dev:local` and remove what they created before and
after a run (`scripts/clean-test-data.mjs`: cycles in test months – before 2020 or from 2040 on –
and rows the test helpers tag with `created_by = tests@mesa.invalid`, with everything depending
on them). Run `npm run clean:test-data` by hand after an aborted run.

## Configuration

Every variable is documented in [`.env.example`](.env.example):

- Supabase URL and keys (`NEXT_PUBLIC_*` are baked in at build time; the service-role key is
  server-only),
- `APP_BASE_URL` (your own domain), `NEXT_PUBLIC_GOOGLE_WORKSPACE_DOMAIN`,
- `JOBS_SECRET` for the job runner route,
- the Google groups per role (`GROUP_EVENTS`, `GROUP_COMMS`, `GROUP_FINANCE`,
  `GROUP_HR`, `GROUP_EXECUTIVES`, `GROUP_BOARD`, `GROUP_NEWBIES`,
  `GROUP_ADMINS`; every position group counts as executive board, `GROUP_BOARD` sees every
  team page),
- the Google service account (Directory, Chat as `GOOGLE_CHAT_SUBJECT`, Drive folder).

The database needs the job runner's URL and secret (pg_cron calls the app through pg_net):

```sql
insert into private.config values ('job_runner_url', 'https://events.esnmesa.org/api/jobs/run'),
                                  ('job_runner_secret', '<JOBS_SECRET>')
on conflict (key) do update set value = excluded.value;
```

## Deploying

**Staging and production run on Vercel, deployed by GitHub Actions: every green push to `main`
goes to staging, a version tag (`v2026.12.22`) to production after an approval – setup, every
production variable and the release steps in [`docs/DEPLOY.md`](docs/DEPLOY.md).** Self-hosting:

1. **Supabase:** a hosted project (Free) or self-hosted Supabase. Apply `supabase/migrations`
   (`supabase db push`, or `psql` in order). Never load `supabase/seed.sql` there. Enable Google
   sign-in (Internal OAuth consent screen of the Workspace, as in MESAttendance) and disable the
   other providers; set the Site URL and `https://<domain>/auth/callback`.
2. **App:** build the image with the public values and run it behind a TLS reverse proxy:

   ```bash
   docker build --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... -t mesa-events .
   ```

   or `docker compose up -d --build` with a filled `.env` (see `docker-compose.yml`). Vercel works
   too (no Vercel-only features are used), but the target is the VPS.
3. Set `private.config` (above), the role groups, and the Google service account; check
   **Admin → Background jobs** after the first roster confirmation.

## Backups

Every night at 01:30 (pg_cron `backup-export` → job `backup.export`) the app writes the whole
database to a Google Drive folder, twice over: once to restore, once to read without the app.

```
<Drive folder>/
  2026-12-19/
    Read me                 – a Google Doc: what is where, how to restore
    database.json           – every table and the sign-in accounts (restore with backup:restore)
    Tables (CSV)/<table>.csv
    Readable/               – Google Sheets: Events, Attendance (counts for funding), Budgets,
                              Reimbursements, Cash boxes, Room bookings, Office hours and
                              Stammtisch, Members; a Google Doc with every event description
  Current/                  – the same readable files under fixed names, always the latest
```

Daily folders are kept for 30 days, the first of each month for 12 months (`legal/details.json`
`backups`). Bank details (`payout_details`), access tokens, calendar links and the job queue are
never exported. If the app is gone, the team works on from `Current/` in Drive.

**Set it up:** create a folder in a shared drive, share it with the service account
(`GOOGLE_SERVICE_ACCOUNT_JSON`) as Content manager and with IT and the board only – nobody else –
and set `BACKUP_DRIVE_FOLDER_ID` to the folder's id (the end of its address).
`BACKUP_LOCAL_DIR` writes a copy to a folder on the server as well. **Admin → Backups** shows the
last runs, warns when nothing succeeded for two days and has **Back up now**.

- `npm run backup:now -- ./backup` – a backup of the local stack into a folder;
  `npm run backup:now -- --remote ./backup` of the database in `.env`.
- `npm run backup:restore -- <folder>/database.json > restore.sql`, then
  `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f restore.sql` on a database with the migrations applied: it replaces the
  rows of every table in the backup in one transaction (tables the backup does not have are left
  alone). Try it on a copy first.

## Staging (demo site)

A staging deployment presents the platform with made-up data only: a banner on every page, a demo
sign-in behind a shared access code (a role picker), fakes for every external service and a demo
outbox. `npm run seed:staging` puts the same small demo (23 fictional members, four months around
today, one or two examples of every status) into the local stack; `npm run build:staging && npm run start:staging` runs
a staging build on http://localhost:3200; `npm run test:e2e:staging` tests it. Setting it up on
Supabase + Vercel or a VPS (`docker-compose.staging.yml`), presenting and resetting:
**docs/STAGING.md**.

## Project layout

```
app/(app)/            member area: Home (/), calendar, ideas, volunteer, my events, event pages, no-access
  events/[id]/        overview (roster, claims, checklist), description, attendance, hand-in
  team/events|comms|finance/   team dashboards, cycles and roster, payouts, rules, budgets, cash boxes
  team/internal/      HR and the Board: plan internal events, meetings, office hours (semester)
  internal/[id]  office-hours/[id]   internal event / office hour (cash box, ESNcards)
  admin/              roles, settings, jobs, the public website's password
app/event/[token]     public attendance form    app/kiosk/[id]   form on an organiser's device
app/api/jobs/run      job runner (secret)      .github/workflows/ci.yml   CI (not pushed)
app/api/calendar/[token]   personal iCal feed (token instead of a session)
app/actions/          generated "use server" exports of lib/actions
lib/actions/          server actions: zod input, role checks from the database
lib/allocation.ts     deterministic OC/helper allocation
lib/reimbursement.ts  rules and suggested amounts (mirrored in SQL)
lib/description/      the bot's template and template search
lib/google/           Directory, Chat, Drive clients + fakes
lib/jobs/             job runner and handlers
supabase/migrations/  schema, RLS, functions, cron jobs
tests/unit|db|bundle|e2e
legal/                Impressum, privacy notices, terms (from MESAttendance – to be reviewed)
```
