# Staging – a demo site with test data

A staging deployment shows the platform to the board and the team leads with **made-up data only**:
23 fictional members (`….demo@esnmesa.org`), four months of events around today (last month,
done; the current month; next month and the one after), and one or two examples of every step of
the monthly workflow (round 2026-12-19: smaller, so it breaks less). Nothing it does leaves the
database: Google Chat, Drive and Directory run on the fakes, and **Demo outbox** shows what would
have been sent.

This page is the checklist for setting it up (the user's step – nothing here was deployed), for
presenting, and for resetting. Design decisions are in `docs/DECISIONS.md` ("Staging").

## What makes a deployment "staging"

| | |
|---|---|
| Build | `NEXT_PUBLIC_APP_ENV=staging` (baked in; a production build contains no staging sign-in code – the bundle scan checks) |
| Runtime | `APP_ENV=staging` (the server refuses to start if build and runtime disagree) |
| Database | its own Supabase project; `STAGING_SUPABASE_PROJECT_REF` = that project, different from `PRODUCTION_SUPABASE_PROJECT_REF`; `private.config` `environment` = `staging` |
| Services | `GOOGLE_MODE=fake`, no service account – the server refuses to start otherwise |
| Visible | an amber banner "Staging – demo data only, nothing is real" on every page, "[Staging]" in the tab title, `X-Robots-Tag: noindex` and a disallow-all `robots.txt` |
| Sign-in | **Demo sign-in** (`/staging`): the shared access code (`STAGING_ACCESS_CODE`, 16+ characters), then a role picker. Google sign-in keeps working for real members, who then see the demo data |

The demo sign-in and the reset need **all** of: staging build, staging runtime, the staging
project ref, and that ref not being the production one. The database adds its own lock: the
functions that create demo members and wipe the data refuse unless `private.config` says
`environment = staging` – a production database never has that row.

## Pre-flight checklist

Before the first deploy, and after changing any setting:

- [ ] A **separate** Supabase project for staging (never the production project, never a copy of
      production data).
- [ ] `STAGING_SUPABASE_PROJECT_REF` = the staging project's ref; `PRODUCTION_SUPABASE_PROJECT_REF`
      = the production project's ref (both set, and different).
- [ ] `NEXT_PUBLIC_APP_ENV=staging` at **build** time and `APP_ENV=staging` at runtime.
- [ ] `GOOGLE_MODE=fake`, `TELEGRAM_MODE=fake`; `GOOGLE_SERVICE_ACCOUNT_*` and
      `TELEGRAM_BOT_TOKEN` **not set**.
- [ ] `STAGING_ACCESS_CODE` set (16+ characters, e.g. `openssl rand -base64 18`) and shared with
      the presenters only – not in slides or the invitation mail to the audience.
- [ ] `private.config`: `environment = staging`, the job runner URL and secret (below).
- [ ] Supabase Auth: Email provider **on** (the demo members sign in with a password the server
      derives); Site URL and redirect URL of the staging domain.
- [ ] Demo data seeded (`staging:reset`), and the site shows the banner.
- [ ] Search engines: `curl -I https://<staging-domain>/login` shows `x-robots-tag: noindex, nofollow`.

If the server does not start, its log says which check failed ("Refusing to start: the staging
configuration is unsafe …").

## Target A – Supabase + Vercel (today's plan)

1. **Supabase project.** In the Supabase dashboard create a project, e.g. `mesa-events-staging`
   (Free plan, region EU Central / Frankfurt). Note its ref (`https://<ref>.supabase.co`), the anon
   key and the service-role key (Settings → API).
2. **Migrations.** From the repo, link the CLI to the **staging** project and push:

   ```bash
   npx -y supabase@2.121.0 link --project-ref <staging-ref>
   npx -y supabase@2.121.0 db push
   ```

   Check the ref twice – `db push` goes wherever the CLI is linked. Never load
   `supabase/seed.sql` (it holds local test accounts). The migrations enable `pg_cron` and `pg_net`;
   if `db push` complains, enable both under Database → Extensions and push again.
3. **Database settings** (SQL editor of the staging project):

   ```sql
   insert into private.config (key, value) values
     ('environment', 'staging'),
     ('job_runner_url', 'https://<staging-domain>/api/jobs/run'),
     ('job_runner_secret', '<JOBS_SECRET>')
   on conflict (key) do update set value = excluded.value;
   ```

   pg_cron then calls the job runner every 30 seconds (the fakes record Chat messages and Drive
   folders; photo reminders and "completed" statuses follow the clock).
4. **Auth** (Authentication → Providers / URL Configuration): enable **Email** (demo members). Any
   sign-up that is not a Google Workspace account is refused by the database, so this opens nothing
   else. Site URL `https://<staging-domain>`, redirect URL `https://<staging-domain>/auth/callback`.
   Optional: Google, with the Workspace's OAuth client and the staging callback URL added.
5. **Vercel project.** New project, e.g. `mesa-events-staging` (framework Next.js, defaults).
   It is deployed by GitHub Actions on every green push to `main`, migrations included – not by
   Vercel's Git integration (`vercel.json` turns that off); the IDs and tokens go into the GitHub
   Environment `staging` (`docs/DEPLOY.md`). Under Settings → Environment Variables add everything from `.env.staging.example` for
   the Production environment of this project – `NEXT_PUBLIC_APP_ENV=staging` must be there before
   the build. Add the staging domain (e.g. `staging.events.esnmesa.org`). Deploy.
6. **Demo data** – from a machine with the repository (`npm ci`), with the staging values in
   `.env.staging`:

   ```bash
   node --env-file=.env.staging scripts/seed-staging.mjs --remote --reset
   ```

   It refuses unless every gate holds for that environment. Later resets: the Admin button (below).
7. **Check** the pre-flight list on the live site: banner, `/staging` asks for the code, every role
   in the picker opens, Admin → background jobs run (the outbox fills as jobs run).

## Target B – a VPS with docker compose (portability)

`docker-compose.staging.yml` builds the staging image (`NEXT_PUBLIC_APP_ENV=staging`) and runs it on
`127.0.0.1:3001`, next to a production container on 3000. The main `docker-compose.yml` and
`Dockerfile` are unchanged in use (the Dockerfile gained the `NEXT_PUBLIC_APP_ENV` build arg,
default `production`, and a `tools` stage).

1. **Supabase**, either
   - a **hosted** staging project: steps 1–4 of Target A; or
   - **self-hosted** Supabase (its own docker-compose,
     https://supabase.com/docs/guides/self-hosting/docker, in its own directory): apply the
     migrations (`npx -y supabase@2.121.0 db push --db-url postgres://…`), run the SQL of step 3,
     configure Auth (step 4) in its `.env`. Then `STAGING_SUPABASE_PROJECT_REF` is the host (and
     port, if any) of `NEXT_PUBLIC_SUPABASE_URL`, e.g. `supabase.staging.example.org`.
2. **Configuration:** `cp .env.staging.example .env.staging` and fill it in (it never goes into git
   or the image).
3. **Start:**

   ```bash
   docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
   ```

4. **TLS:** a reverse proxy (Caddy, nginx) for the staging domain → `127.0.0.1:3001`.
5. **Demo data:**

   ```bash
   docker compose -f docker-compose.staging.yml --env-file .env.staging run --rm tools npm run staging:reset -- --remote
   ```

The CI workflow builds and smoke-tests the staging image too (banner, noindex, refusal with
`GOOGLE_MODE=real`); nothing is pushed anywhere.

## Presenting

Open `https://<staging-domain>/login` → **Demo sign-in (staging)** → access code → pick a role.
**Switch role** (in the amber banner) brings the picker back; **Demo outbox** shows what the
platform would have posted. Every page except the sign-in pages needs a session: a link opened in a
browser that is not signed in lands on `/login`, and the demo sign-in then starts at the persona's
own page, not the link's – use the banner's links after signing in.

| Role | Demo person | Starts at | Shows |
|---|---|---|---|
| Events team | Amara Okafor | Events | Plans the month: ideas → schedule, volunteer form, allocation, roster board, confirmation |
| Member | Hannah Becker | Home | Volunteer form banner (not answered yet), calendar, own ideas, open slots to claim |
| OC (organiser) | Chloé Dubois | Home | Her events today (attendance and cash box open), hand-ins (photos missing, list and cash box to sign off), claims needing Belege; descriptions: one to write for next month, one sent back, one with Comms; an office hour she leads next week; saved bank details, a calendar link |
| Helper | Kwame Mensah | Home | Events he helps at, a drop-out, a slot he claimed, his claims, an office hour shift |
| Comms team | Sofia Marino | Comms | Each event by stage (To write → In review → Approved · in the Chat space → pretix page → Event happened → Report) with its advertising to-dos; pretix pages (some set up, some to do); the advertising to-do list (done, open, one overdue, one without an event) |
| Finance team | Priya Raman | Finance | Budgets to review (one waiting, one under discussion, one declined), claims in every status, the open payout batch, paid batches, an early payout; cash boxes with history (money in and out, a recount, a removed box), cash reports counting, to sign off, to check |
| HR | Ines Kraft | Internal | Office hours every Wednesday, Stammtisch every Thursday, Tuesday Talks, board meetings and internal events: staffed, a helper or the OC missing, cancelled, a full sign-up list; room requests (one booked, one waiting, one declined) |
| Executive (board) | Elif Yıldız | Home | Everything read-only, Finance and board meetings included |
| Admin (IT) | Nadia Haddad | Admin | Roles, settings, jobs, **Reset demo data**; reads every team page |
| Newcomer | Noor Al-Sayed | Confidentiality rules | What a new member sees first |

### A 15-minute walkthrough: one month, end to end

The demo holds four months at four stages, so one month can be followed from idea to payout
without waiting for a deadline: month +3 has ideas but no cycle, month +2 has its volunteer form
open with answers, month +1 is allocated with descriptions being written, and this month has events
today, hand-ins and claims. Keep the **Demo outbox** open in a second tab for steps 4, 6 and 7.

1. **(1 min) An idea.** **Member**: Home shows the planning timeline and the open volunteer form
   in "Waiting for you"; Ideas shows which month new ideas go into and the countdown to the 7th;
   "Get inspired" → "Propose this again" into month +3.
2. **(2 min) Planning the month.** **Events team** → Events → "+ Plan a new month" → month +3 →
   "Start planning": the stepper with the cycle's dates (7 / 10 / 15 / 20); accept the month's
   ideas (Sledging at the Blomberg, Pancake Breakfast and the one just proposed), set type and
   format, a meeting point apart from the location.
3. **(1 min) The volunteer form.** Still Events: "Open volunteer form" (the deadline is prefilled
   with the 15th; normally the form opens by itself on the 10th). **Member**: fill it in, rank OC and
   helper – then it is locked.
4. **(2 min) Allocation and roster.** **Events team** → month +2: "Close the form" → "Run
   allocation" → the roster board with an under-staffed event; move someone → "Confirm roster".
   **Demo outbox**: the Chat spaces and welcome messages (the jobs run every 30 s).
5. **(1 min) The description.** **OC**: "Waiting for you" → the "Panel: Life after Erasmus"
   description Comms sent back: the comment, the live preview, the 4,096 counter → submit.
6. **(2 min) Comms.** **Comms team** → Comms by stage → the Erasmus panel in review → "Approve": it
   goes to the Chat space by itself (**Demo outbox**: the post with @all). pretix pages: paste the
   link of an event's pretix page. Each row lists the event's advertising to-dos ("+ Plan" adds
   one); **Advertising to-dos**: who posts what, where and when – tick one off, see the overdue one.
7. **(1.5 min) Event day.** **OC**: today's Language Café – attendance open (QR code, kiosk, live
   names), the cash box counted. **Helper**: drop out of an upcoming event; the slot is open to all
   members and the OC is told (**Demo outbox**).
8. **(1 min) Hand-in.** **OC**: the Tegernsee trip from two days ago → Hand-in: the to-do list
   (photos, attendance list, report, Belege) → "Sign off & close".
9. **(2 min) Money.** **Finance team**: claims from "not submitted" to "paid", the open batch of this
   month, an early payout above €100, cash boxes, Budgets → approve the Thanksgiving budget, the
   pre-approval for the Prague trip.
10. **(1.5 min) Oversight.** **Executive**: the same pages read-only, closed attendance lists with
    names.

The walkthrough changes the demo data: reset after a dry run, and again shortly before presenting.

Dates move with today: rerun the reset before a presentation if the site has been up for weeks,
so "today" and "next month" still match. The extra office hour "running now" starts half an hour
before the reset – reset shortly before presenting the cash box.

pg_cron keeps working on the demo (reminders, "completed" statuses). Since round 2026-12-19 a
missed description deadline cancels nothing: the event shows as late and the Events team decides.

## Workshops – practice accounts

On `/staging`, after the access code, **Get my practice account** creates a new demo member
(`practice-07.demo@<domain>`, named after the first name typed in, else "Workshop guest 07") with an
event of their own next month (`lib/staging/practice.ts`): they are its OC, two demo helpers are on
the roster, the description is still to write. Like every new member they first accept the
confidentiality rules, pass the welcome step and choose where to start (Academy or app; "Go straight
to the app" opens their event). Pressing the button again on the same device goes
back to that event instead of creating a second account.

- At most 60 practice accounts at a time; then the page asks for a reset.
- Their events sit in next month's demo cycle, titled "… – practice 07", so the Events team and
  Comms personas see them too – handy for showing the other side of the workflow.
- Every seed and **Reset demo data** removes all practice accounts with their events.
- Give out the access code in the workshop only; change `STAGING_ACCESS_CODE` and reset afterwards.

## Resetting

- **Admin → Demo data → Reset demo data** (staging only): type `RESET`, confirm. It wipes all
  workflow data (events, answers, descriptions, claims, the outbox, jobs, the log) and seeds again;
  members who signed in with Google keep their accounts, roles and accepted rules. The reset is
  logged (activity log entry "staging reset" with who did it).
- **From a terminal:** `node --env-file=.env.staging scripts/seed-staging.mjs --remote --reset`
  (Target B: the `tools` service above).
- Without `--reset`, `seed:staging` only replaces the demo's own data.

Every way refuses unless all staging gates hold, and the database refuses unless it is marked
`environment = staging`.

## When something refuses

| Message | Meaning |
|---|---|
| "Refusing to start: the staging configuration is unsafe" (server log) | A pre-flight item is missing; the list under it names which. |
| "Refusing: not a staging target" (seed script with `--remote`) | The environment file does not pass the gates (wrong ref, `APP_ENV`, …). |
| "Not a demo database" | `private.config` has no `environment = staging` row (step 3). |
| "Only demo addresses …" | Something tried to create a demo member with a real-looking address. |
| "Reset refused: no decision for table(s) …" | A newer migration added a table; add it to `private.staging_wipe_lists()` in a new migration. |
| "permission denied for table users" while seeding | The demo members are written into `auth.users` by a function owned by `postgres` (as `supabase/seed.sql` does locally). Not verified on a hosted project – nothing was deployed. Check in the SQL editor: `select has_table_privilege('postgres', 'auth.users', 'insert');` – if it says false, the project does not allow it and the demo members need another way in (docs/DECISIONS.md, "Staging"). |
| `/staging` asks for the code again | The access code changed, or the browser session ended. |
| A role in the picker says "The demo members are missing" | Run the reset. |

## Rehearsing locally

- The local stack uses the same demo data (one dataset since 2026-11-01): `npm run seed:staging`
  loads it, and `npm run dev:local`'s **Local test sign-in** offers the same personas as the demo
  sign-in. `npm run seed:staging -- --remove` takes it out again.
- `npm run build:staging && npm run start:staging` runs a real staging build on
  http://localhost:3200 against the local stack, with the local access code
  `local-staging-access-code` (a test value, `scripts/staging/local-env.mjs`).
- `npm run test:e2e:staging` checks it end to end and leaves the local database as it was.

## Load test of the attendance form

Before a big month (April's welcome events: hundreds of sign-ins within minutes, often from the
same university Wi-Fi), run `scripts/load-attendance.mjs` against staging once. It opens the list
and signs in the way the form does – both calls go from the browser to Supabase with the anon key,
and every sign-in bumps the event's answer counts. Sign-ins have no per-IP limit, so the shared
Wi-Fi is no problem by itself; what matters is the Supabase plan's capacity.

1. On staging, open an event's attendance list (an event that starts within the next hours, or
   now) and copy the public token from its QR link (`/event/<token>`).
2. Run it from a machine where `supabase link` points at staging:

   ```bash
   SUPABASE_URL=https://<staging-ref>.supabase.co SUPABASE_ANON_KEY=<staging anon key> \
     npm run load:attendance -- --token <token> --count 300 --minutes 5 --app https://<staging app>
   ```

   Then a burst: `--count 600 --minutes 1 --concurrency 100`.
3. Good enough: no errors, sign-in p95 under about a second. Then delete the test names (the
   event's list) or reset the demo data.

The script refuses every Supabase project but the local stack and the linked one, and never
`PRODUCTION_SUPABASE_PROJECT_REF`. Without `SUPABASE_URL` it runs against the local stack and
makes (and deletes) its own open list – there, 2,000 sign-ins in 20 seconds stayed under 20 ms
(22 December 2026).
