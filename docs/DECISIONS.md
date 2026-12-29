# Decisions

Decisions taken while building Phase 1 autonomously (the user was not available). Each entry:
date, decision, why. `docs/SPEC.md` stays authoritative; these fill its gaps.

## 2026-10-28 – Milestone 1 (foundation)

- **Own local Supabase ports (544xx) and project id `mesa-events`.** MESAttendance's stack was
  running on the default 543xx ports; a second stack on other ports leaves it untouched.
- **Versions:** Next.js 16.4.3 / React 19.3.1 (latest 16.x, newer than MESAttendance's 16.1.6 for
  security fixes), Vitest 4 and TanStack Table 8 (the APIs MESAttendance and shadcn examples use;
  Vitest 5 / Table 9 are fresh majors), Supabase CLI 2.121.0 as in MESAttendance.
- **shadcn/ui components are written by hand** (`components/ui`) in shadcn's pattern (cva +
  tailwind-merge) instead of running the shadcn CLI, which downloads from an external registry.
- **Confidentiality gate kept for everyone.** MESAttendance's organiser confidentiality rules
  (accepted once, versioned) now gate the whole member area, because any member can become OC or
  helper and see attendance lists. `is_workspace_member()` = Workspace Google account + accepted.
- **Roles:** team roles live in `role_members` (`source` = `group` from the Google group sync, or
  `manual` added by an admin, surviving syncs). Group addresses are env variables `GROUP_*`. The
  Treasurer counts as Finance (`has_role('finance')`). Executives are a role (replacing
  MESAttendance's `executives` table). Admin (IT) gets settings, role mapping and the jobs view,
  not data access. Roles are re-checked at each login (like MESAttendance's executive check) and
  synced daily by a pg_cron-enqueued job.
- **"Team" visibility:** Events, Comms, Finance/Treasurer and executives read every event
  (`is_team()`); members read events once they are on the calendar (not drafts/dropped); OC and
  helpers always read their own events.
- **Rosters are visible to members only after the month's allocation is confirmed**
  (`roster_published()`); before that only teams and the person themself see an assignment.
- **OC may edit their own event's details** (location, time, price, capacity, ends) and decide
  whether an under-staffed event runs (`understaffed → confirmed/cancelled`); title, type, helper
  count, cycle and Chat fields are Events-only (`guard_event_update` trigger).
- **No deletes through the API** for cycles, events, series, settings, logs, jobs (as
  MESAttendance: proof must not be destroyable by a stolen session). Events may delete
  assignments while adjusting the roster.
- **Activity log is written only by triggers / definer functions**, never by clients; bank details
  are stripped from logged rows.
- **Jobs queue:** one row per idempotency key; "coalescing" jobs (membership syncs) run again when
  re-enqueued after finishing, and once more if re-enqueued while running (`rerun`). Exponential
  backoff 1, 2, 4 … minutes (max 1 h), dead after `max_attempts` (6); admins retry dead jobs.
  pg_cron runs `private.invoke_job_runner()` every 30 seconds, which POSTs to the app via pg_net
  only when jobs are due. URL and secret live in `private.config` (a schema the API cannot see),
  not in the migration; locally the seed sets them.
- **Google clients pick themselves:** real fetch-based clients when a service account is
  configured, otherwise database-backed fakes (`fake_*` tables, service role only) so the whole
  workflow can be run and inspected locally. `GOOGLE_MODE=fake|real` overrides. Unit tests use
  in-memory fakes.
- **Chat API acts as a Workspace user via domain-wide delegation (`GOOGLE_CHAT_SUBJECT`)**, because
  creating spaces and managing members needs user authentication. Not verifiable locally.
- **Local test sign-in is impossible in production builds:** `localLoginEnabled()` returns false
  whenever `NODE_ENV === "production"` (inlined by `next build`), in addition to MESAttendance's
  flag + local-URL checks. The route answers 404 then. The login page lets you pick any seeded
  role.
- **DB tests sign JWTs with the local stack's secret** for the seeded users' real ids instead of
  password sign-ins (PostgREST checks only the signature), which avoids Auth rate limits; E2E
  tests use real password sessions. Local Auth rate limits are raised in `supabase/config.toml`.
- **CSP with a per-request nonce** (`'strict-dynamic'`), set in `proxy.ts`; the root layout reads
  `headers()` so every page renders per request and gets the nonce. No `'unsafe-inline'` scripts.
- **Server actions** are defined once as `(ctx, input)` functions (`lib/actions/*`) that validate
  with zod and check roles from the database (`my_context()`), and are exported from
  `"use server"` files through `run()`. This makes the server-side authorization testable with
  any member's context; RLS checks again underneath.
- **Times:** all input and display in Europe/Berlin via `@date-fns/tz` (`lib/dates.ts`), whatever
  the browser/server zone (unit tests run with `TZ=America/New_York` to prove it).

## 2026-10-28 – Milestone 2 (planning cycle)

- **Volunteer ranks:** per event, an OC rank and a helper rank of 1 = "top choice", 2 = "happy
  to", 3 = "if needed" (or no). Allocation takes rank 1 first.
- **First come, first served per choice:** each event on the form keeps the time it was first
  added (`volunteer_choices.chosen_at`); changing a rank keeps it, adding an event later gets a
  later time. Fairer than one time per response (which could be gamed by an early, empty
  submission). The first submission time is stored too (`submitted_at`).
- **Allocation details** (`lib/allocation.ts`): events are independent (no caps); the idea's
  proposer is OC by default when they ticked "I want to be OC"; someone who only ranked OC is not
  made a helper; the final tie-break is the profile id, so the result never depends on input
  order; helpers but no OC → `no_oc` (Events assigns one); overlapping assignments of one person
  are reported, not prevented.
- **Allocation runs in the app, is saved by a definer function** (`save_allocation`) which
  replaces the cycle's assignments, so re-running before confirmation is safe. Confirmation sets
  each event's status from its actual staffing (dropped / under-staffed / confirmed).
- **Cycle status changes only through functions** (`open_volunteer_form`, `close_volunteer_form`,
  `save_allocation`, `confirm_allocation`); a trigger refuses direct status updates. pg_cron
  closes forms whose deadline passed (every minute).
- **Roster board:** dnd-kit drag and drop plus a "Move to…" select on every card (keyboard and
  screen-reader friendly, and what the E2E test uses). Moving someone to OC makes the previous OC
  a helper.
- **Ideas are moved between months by changing their date**; the month's cycle page lists ideas
  dated in that month.
- **Activity log has no foreign keys** (entries outlive deleted events) and is kept until the end
  of the third calendar year (cron).

## 2026-10-28 – Milestone 3 (Chat spaces)

- **Space description vs. mentions:** Chat space descriptions are plain text with at most 150
  characters, so the description holds the date and the OC's name; the @-mentions of OC and
  helpers are in a welcome message, and the full roster in the space guidelines.
- **Who is invited:** active OC and helpers plus everyone with the Events or Comms role
  (individually, from `role_members`). The platform records whom it added
  (`event_chat_members`) and removes only those people, never members added by hand in Chat.
- **Membership sync is one coalescing job per event**, re-run on every roster or team change.
- **Staffing follows dropouts and claims:** a dropout makes a confirmed event under-staffed, a
  claim that fills the last slot makes it confirmed again. The OC's explicit decision
  (run/cancel) is still possible on an under-staffed event.
- **Notifications:** dropouts and claims are posted to the space (@-mentioning the OC) and sent
  to the OC as a direct message, unless the admin setting `chat_notifications` is off.
- **Trusted definer functions mark their own event updates** with a transaction-local setting
  (`mesa.system_update`, `mesa.cycle_transition`); PostgREST cannot set these, so clients still
  hit the guards.

## 2026-10-28 – Milestone 4 (descriptions)

- **Port of the bot is literal** (template, emojis, headings, TBA, normalisers, messages); the
  only change is that impossible dates (30 February) are refused. The ESN Activities type and
  objectives are kept (they were required fields in the bot).
- **Who edits:** the OC, the Events team and the Comms team (Comms may fix typos during review
  without sending it back). Helpers read. Submitting: OC or Events. Reviewing and publishing:
  Comms only.
- **Autosave merges per field** (`save_description(event, patch)`), so two editors working on
  different fields never overwrite each other; others' changes arrive through Realtime and
  presence shows who else is editing. No CRDT/Yjs (per spec).
- **Every change after approval or publication needs a new review**; publishing then edits the
  same Chat message (fixed client message id), never posts a second one.
- **@all:** the description is posted with `<users/all>` appended; if that would exceed 4,096
  characters, @all is posted as a separate short message. The editor's counter counts the Chat
  text as in the bot.
- **Members can read published descriptions** (for templates from past events); drafts only the
  event's staff and the teams.

## 2026-10-28 – Milestone 5 (attendance)

- **One attendance list per event** (`attendance_lists`, created by trigger), instead of
  MESAttendance's columns on `events`.
- **Who runs a list:** the event's OC and helpers and the Events team (MESAttendance: every
  organiser). Names while open: those people; closed lists: executives only (unchanged). Numbers:
  staff and all teams (Finance checks counts).
- **Sign-off:** by the event's OC (MESAttendance: the creator); the Events team only when the
  event has no OC.
- **Retention deletes the list, not the event** (the event carries receipts that must be kept
  longer).
- **Visitors have no SELECT privilege on participants at all** (RLS alone in MESAttendance), so
  Realtime refuses their subscription instead of sending nothing.
- **Digital lists for every event type**, with a warning on trips that LMU-funded trips still need
  the paper list (MESAttendance's rule).

## 2026-10-28 – Milestone 6 (hand-in and reimbursements)

- **Rules as versioned data** (`reimbursement_policies` + `reimbursement_rules`, version 1 = the
  SPEC table). The Treasurer publishes a whole new version with an "in force from" date; a claim
  uses the version in force on its **event's date** and stores it. Rates in basis points, money
  in integer cents, half-up rounding.
- **One formula, two implementations:** `lib/reimbursement.ts` (UI preview, unit tests) and
  `public.suggest_reimbursement()` (the stored suggestion – a client cannot inject its own
  number). A DB test compares both over every rule, role, amount, day count, pre-approval and
  budget combination.
- **Allowances** ("€16 / €8") are modelled as 100 % with a cap, per day on weekend trips; days
  default to 1. Further expenses without an approved pre-approval suggest €0; social ancillary
  costs suggest at most what is left of the trip budget (€0 without a budget). Finance confirms or
  overrides in every case.
- **Who claims:** the event's active OC and helpers. **Who sees receipts, claims, bank details:**
  Finance (incl. Treasurer) and the claimant only – not the OC, not executives, not admins. The
  event's people see counts (`event_claims_summary`).
- **Bank/PayPal details** live in their own table per claim and are deleted when the claim is paid
  or rejected (trigger). Checking a claim requires them.
- **Statuses** follow the spec; "checked" claims join the open batch of the current month (the
  next month's if that one was paid). Above the `early_payout_threshold_cents` setting (default
  €100) Finance can pay a checked claim at once ("Pay early").
- **Trip budgets** are set by Finance (incl. Treasurer) before the weekend trip starts; the
  Treasurer alone decides pre-approvals.
- ~~**Receipt photos** in a private `receipts` bucket~~ – removed in the 2026-10-28 review (A2):
  the paper Beleg is mandatory, so receipts are tracked as data only.
- **Event photos** are uploaded to the private `event-photos` bucket (15 MB), then a job copies
  them to the event's Drive folder and deletes them from Storage. Real Drive upload cannot be
  exercised locally (fake Drive client records the files).

## 2026-10-28 – Milestone 7 (dashboards, tests, packaging)

- **E2E runs against the production standalone build** (`build:local` + `start-standalone`), not
  the dev server, so CSP, headers and "no local sign-in in production" are tested as shipped.
  Sessions are real Supabase Auth sessions put into cookies. One step "time-travels" an event's
  start (service role) to open its attendance list.
- **Local sign-in is removed from production bundles at build time** (`NODE_ENV` guard around the
  login markup); the bundle scan enforces it.
- **Explicit environment wins over local defaults** in `scripts/start-standalone.mjs` (Playwright
  sets `APP_BASE_URL` for links in Chat messages).
- **Docker image** runs as a non-root user, copies `legal/` (texts are read at runtime) and takes
  the `NEXT_PUBLIC_*` values as build args.
- **Checklist** rules live in a pure function (`lib/checklist.ts`) so they are unit-tested;
  cancelled events only list open receipts.

## 2026-10-28 – After hand-over

- **`dev:local` removes `.next/standalone` before starting.** A production standalone build left
  in `.next` by `build:local` / the E2E run made the dev server reload every page in an endless
  loop; the E2E run rebuilds it anyway.

## 2026-10-28 – Review round (docs/REVIEW-2026-10-28.md)

Implemented autonomously after the code review and UI walkthrough; the user was not available.

- **A1 – Locked volunteer form.** `submit_volunteer_form()` inserts the response once and refuses
  a second submission (`23505`, "You already submitted this form"). FCFS ties use
  `volunteer_responses.submitted_at` for all of a person's choices; `volunteer_choices.chosen_at`
  was **dropped** rather than kept in sync (one source of truth). The earlier "time per choice"
  decision (milestone 2) is superseded: with one submission per person it cannot be gamed.
- **A1 – Escape hatch:** the Events team clears one person's response on the cycle page
  (`clear_volunteer_response(cycle, profile, reason)`), **only while the form is open** (after
  the deadline the person could not resubmit anyway, and clearing would only lose data). A reason
  is required; the activity log records who cleared whose answers, when the original was
  submitted, how many events and why (cycle entry, no event id, so only Events, executives and
  admins read it). The person then submits again and gets a new submission time.
- **A2 – No receipt photos.** The `receipts` bucket, its policies, `receipts.reference_path`, the
  photo parameter of `register_receipt()` and the download route are gone. The migration deletes
  any stored objects with `storage.allow_delete_query` (nothing was deployed; on a stack with
  photos, remove the files with the Storage API first). Hand-in photos are unchanged.
- **B1 – Activity log by entity.** Claim entries (`entity = 'reimbursements'`) are readable by
  Finance (incl. Treasurer) only – and, since C4, executives (read-only) – never by the event's
  OC, helpers, the Events team or admins. Other entries: Events, executives, admins; the event's OC and helpers only for
  entities they can read anyway (event, roster, description, reviews, attendance list). Idea
  entries are no longer shown to event staff (pitch and decision note are the proposer's and the
  teams').
- **B2 – Drop-out reasons in their own table** (`assignment_drop_reasons`, OC of the event and
  Events only), written by `drop_out()`. Chosen over column privileges on `assignments`, which
  would break `select *` and embedded selects everywhere. The log only notes that a reason was
  given; existing log entries were scrubbed.
- **B3 – Dates are Events-only;** location, price and capacity stay OC-editable: the OC books the
  venue and knows the ticket price and capacity, and none of them affects planning, the form or
  which reimbursement policy applies.
- **B4 – A stale running job (worker died) with `attempts >= max_attempts` is marked dead** with
  a "gave up" note instead of being claimed again; admins retry it from the Admin page.
- **B5 – Revalidation is declared per action** (`defineAction(schema, handler, { revalidate })`,
  named pages in `PAGES`), applied by `run()`; the generated wrappers only call `run()`. Only
  actions that change the navigation (open/close/submit the volunteer form, manual roles)
  revalidate every page; description autosave revalidates nothing. The client still refreshes
  the page it is on after an action (`useAction`).
- **B6 – CI files only** (`.github/workflows/ci.yml`): checks, DB tests with a types-drift
  check, build + bundle scan + E2E, Docker build and smoke test, all against a local Supabase in
  the runner. Nothing pushed; no remote configured.
- **B7 – `seed:demo` deletes everything in its own cycles** (also events added there by hand,
  with their claims) before deleting the cycles.
- **C1 – Home at `/`** (and the logo). Order: volunteer form banner, my events with one next step
  each (`nextStep()` in `lib/checklist.ts`), open slots, my claims that need payout details or the
  Beleg, then team queue cards. Executives get all three team cards (read-only views).
- **C2 – Cycles are named "December 2026 events" (planned in November)**; `planning_cycles.month`
  is the month the events take place in. The database refuses an event outside its cycle's
  Berlin calendar month (insert, date change, cycle change) and a month change of a cycle with
  events – for members and teams; like the other guards it does not apply to the service role
  (seed, tests, jobs), which keeps the existing test fixtures (random far-future months).
- **C3 – Navigation:** personal (Home, Calendar, My events, Ideas, Volunteer only while a form is
  open, with a badge until answered) and a separate "Team" group (Events, Comms, Finance, Admin).
  Phones get a "Menu" button that opens both groups instead of a sideways-scrolling bar.
- **C4 – Executives read Finance** (receipts, claims, batches, pre-approvals, trip budgets, claim
  log entries) **read-only; bank and PayPal details stay Finance's and the claimant's.** Supersedes
  "not executives" for claims in milestone 6. Team pages send signed-in members without the role
  to a **No access** page (redirect, 200) – the role pages' existence is no secret; pages of one
  record (a cycle, a batch, an event) still answer 404 so ids give no hints. `forbidden()` was not
  used because `authInterrupts` is canary-only in this Next.js version.
- **C5 – Breadcrumbs via `?from=`** (home, me, calendar, events, comms, finance, `cycle:<id>`),
  whitelisted so the parameter cannot become an open redirect; tabs keep it. The next-step banner
  is shown on every tab for the event's OC and helpers. Activity is described in plain language
  for everyone who may read it; the raw log is a collapsed "Raw log" for Events, executives and
  admins. The plain text never names who dropped out (only that someone did).
- **C6 – Receipts and hand-in photos open on the day of the event** (Berlin date) in the UI;
  before that the tab shows the status and why the forms are not there yet. Pre-approval requests
  for weekend trips stay available before the trip (they must come before the purchase). The
  database does not enforce the day (Finance may need to register late or odd cases).
- **C7 – Claim amounts are labelled** Receipt amount / Suggested / Approved / Paid (Paid is the
  approved amount once paid, else "–"); progress Registered → Beleg received → Checked → Paid, a
  rejected claim shows "Rejected" at the step it reached.
- **C8 – A description is late** when the cycle's deadline passed or the event started (in
  `description_overview()`, so the Comms page, Home and checklist agree). Progress per cycle
  counts submitted, approved and published as "in".
- **C9 – Cycle steps are derived, not stored** (`lib/cycle.ts` from status and counts): Ideas
  (planning, no events) → Schedule (planning with events) → Volunteer form → Allocation (form
  closed) → Roster confirmed (allocated, waiting for confirmation) → Descriptions (confirmed, until
  all are in).
- **C10 – Cause of "Unsaved changes" after loading:** with no description yet, the editor marked
  every prefilled field dirty on load but scheduled no save. Now a new description shows "Not
  saved yet – prefilled from the event" and the prefill is saved with the first edit.
- **C11 – Shared pieces** (`components/status.tsx`: status chips, `Stepper`; `ClaimItem`;
  `formatShortDate` / `formatDue`) and a Playwright check that every role's main pages do not
  scroll sideways at 375 px.

## 2026-10-29 – Review round (docs/REVIEW-2026-10-29.md)

Implemented autonomously after the second review; the user was not available.

- **A1 – The decision is stored on the event** (`understaffed_decision = 'run'`, by, at), written
  only by `decide_understaffed()`; a guard refuses the columns (and any status change by the OC)
  from clients. `refresh_staffing()` keeps a short event confirmed while it is set. It is cleared
  whenever the event loses its active OC – drop-out, removal, role change or the Events team
  swapping the OC on the roster board – so the new OC decides again. **"Run it anyway" needs an
  OC** (refused otherwise): someone has to own a running event. Staffing is now refreshed by a
  trigger on every roster change, which also covers the Events team's roster edits after
  confirmation (before, those did not update the status).
- **A2 – Who cancels:** the Events team any confirmed or under-staffed event that has not started
  (with an optional reason, ≤ 300 characters, posted to the space); the OC only an under-staffed
  one, through the decision (reason "Not enough people"). Status changes to and from
  `cancelled` go only through `cancel_event()` / `reopen_event()`, also for the Events team, so
  nobody can skip the message. One `chat.event_status` job per cancellation (idempotency key with
  the cancellation time), the space message @-mentions OC and helpers and says receipts stay
  valid. **Without a space, OC and helpers get direct messages – regardless of the
  `chat_notifications` setting**, because there is no other channel. Reopening (Events only, not
  after the start) returns to the status the staffing gives, clears the earlier decision (it
  was cleared on cancelling) and posts "back on"; a later job for an older state skips itself.
  Comms sees cancelled events whose description was published until someone marks them
  **Handled** (`note_cancellation()`); Comms decides about a correction outside the platform.
  Claims are untouched.
- **A3 – "Completed" by a plain SQL function on a pg_cron schedule** (every 15 minutes, no job
  needed: nothing goes outside the database). End = `ends_at`, else start + 1 day. Completed is
  final. Every hand-in path already accepted completed events (checked by grep and a DB test).
  **My events:** Today = starts on today's Berlin date or is still running (trips); Past events
  are labelled from the person's next step: "Hand-in open" while it is an action, else "Done"
  (cancelled: "Cancelled", unless Belege are still missing).
- **A4 – An event is handed in** when its attendance list is signed off, at least one photo is
  handed in and no Beleg is outstanding (the same rule as the OC's next step). Cancelled events
  do not count for the cycle (Finance chases their Belege). The Descriptions step counts only
  events still ahead, so a past cycle never asks for reminders. **Done** = every running event
  happened and is handed in (or none ran). Progress is computed for every cycle (confirmed ones
  skip the ideas/answers queries, so the cost stays flat over the years); done cycles are a
  collapsed "Past cycles" list and leave the Home queue and the Comms per-month progress. The
  cycle page lists the events not handed in with what is missing.
- **A5 – Latest form deadline: the first day of the cycle's month, 23:59 Berlin** ("not after
  the first day", matching the form's existing default of the 1st, 23:59). **Latest description
  deadline: the first event's start** (dropped and cancelled events do not count). The reverse is
  refused too: adding or moving an event (or bringing one back) before an existing deadline.
  Like the other guards these apply to members and teams, not to the service role; the seed now
  computes its deadlines (two days before a cycle's first event at the latest).
- **A6 – Late = deadline passed and the event still ahead; Missed = started without a published
  description** (also submitted or approved ones – publishing afterwards makes no sense). Missed
  rows leave the review, publish, late and due lists; the Comms page shows the last 60 days of
  them collapsed. Supersedes C8's "late once the event started".
- **A7 – The test tag:** cycles in test months (before 2020 or from 2040 on) and rows the test
  helpers create with `created_by = tests@mesa.invalid`. `scripts/clean-test-data.mjs` removes
  them with their dependants (claims and receipts first, jobs, log entries, fake Google rows),
  plus jobs and fake Chat rows of events the tests deleted themselves and payout batches left
  without claims; both suites run it before and after (vitest `globalSetup`, Playwright global
  setup/teardown) and `npm run clean:test-data` runs it by hand. Activity-log rows of events the
  tests deleted themselves stay (the log outlives events by design). **The monthly E2E's time
  travel takes the quiz out of its far-future cycle** (an event without a cycle is valid) instead
  of borrowing the current month's cycle, which may exist already (the month is unique, e.g. the
  demo's); the cycle hand-in E2E uses a past test month whose events really happened. The DB
  tests' shared world still puts near-dated events into far-future cycles through the service
  role; it never reaches the dev UI because it is removed after the run.
- **B1 – After payout only the method is left** ("Paid to your PayPal account"): the details are
  deleted when a claim is paid.
- **B2 – The team part is counts only** (receipts and outstanding Belege), never names or
  amounts; team members who are not on the event see the event's counts.
- **B3 – `plural(n, one, many?)` and `isAre(n)` in `lib/plural.ts`**, used everywhere; this also
  changes the ported bot warning "The intro has n sentence(s)" (the only message of the literal
  port that changed). A unit test fails when "(s)", "(e)" or an inline plural comes back.
- **B4 – Each next step names its section** (`anchor`); on its own tab the banner says "Go to it
  ↓" and scrolls there, elsewhere it links to tab + section.
- **B5 – The badge goes where the steps are shown** (hand-in "Your receipts"); a claim still
  waiting for its Beleg says what to do. The Finance table and Home keep their badges (no steps
  there).
- **B6 – Wording per viewer:** the OC, the Events team ("can decide in the OC's place") and
  everyone else; without an OC "the Events team decides", and only cancelling is offered.

## 2026-10-29 – Staging (docs/BRIEF-2026-10-29-staging.md)

Implemented autonomously; the user was not available. How to set it up and present: `docs/STAGING.md`.

- **Two variables, both must say staging.** `NEXT_PUBLIC_APP_ENV` (build) and `APP_ENV`
  (runtime); unset means production in builds and development in `next dev`. `next.config.ts`
  always defines `NEXT_PUBLIC_APP_ENV` (`env`), because Next.js inlines a `NEXT_PUBLIC_` variable
  only when it is set at build time – the bundle scan found the staging link in a production
  build while it was unset. Staging-only code is guarded by the literal
  `process.env.NEXT_PUBLIC_APP_ENV === "staging"`, so production builds drop it.
- **The project ref** is the subdomain of a hosted project (`https://<ref>.supabase.co`), otherwise
  host and port of the URL (self-hosted, the local stack `127.0.0.1:54421`), so the same gate works
  for every target. Look-alike hosts (`<ref>.supabase.co.evil.example`) are not the project.
- **Boot check** in `instrumentation.ts` (Node runtime only, `lib/staging/boot.ts`): a staging build
  or runtime exits with a list of problems if build and runtime disagree, a gate fails,
  `GOOGLE_MODE` is not `fake`, `GOOGLE_SERVICE_ACCOUNT_*` or `TELEGRAM_BOT_TOKEN` is set, or the
  access code is shorter than 16 characters. It checks the Supabase URL the build baked in.
  `googleMode()` returns fake whenever `APP_ENV=staging`, whatever else is set (Telegram does the
  same in `telegramMode()`).
- **Banner** in the root layout, a server component, on every page (login, public forms and
  legal pages included). **"Switch role" and "Demo outbox" sit in the banner**, not in the member
  header: the banner is on every page, and the member layout belongs to the logo round.
- **robots.txt disallows everything in every environment** (an internal tool, and the public
  attendance form links should not be indexed either); `X-Robots-Tag: noindex, nofollow` only on
  staging (proxy, and next.config headers for static files in staging builds).
- **Demo outbox** (`/admin/demo-outbox`): staging and development only (404 in production builds),
  for **any signed-in member** – presenters switch roles, and the fakes hold demo data only. It
  reads the `fake_*` tables with the service role, newest first, with filters; mentions become
  names, semester folders are left out.
- **Demo sign-in** (`/staging`): server-rendered with plain forms and two route handlers, so no
  client code exists that a production build could carry. The code is compared in constant time
  (SHA-256 of both, `timingSafeEqual`); failed attempts are limited to 5 per client and 30 overall
  per 15 minutes, in memory per server instance (enough with 16+ characters; on Vercel each
  instance counts its own). A correct code sets a browser-session cookie (httpOnly, SameSite=Lax,
  Secure on https) holding an HMAC of the code and the project ref, so changing the code locks
  everyone out again.
- **Demo members sign in with a password derived from the service-role key** (HMAC per address).
  The anon key is public and the Email provider must be on for password sign-in, so a known
  password would let anyone skip the access code. Ten personas (one per role, plus a newcomer)
  map to members of the cast.
- **Demo members are created by a database function** (`staging_upsert_demo_user`): Auth's admin
  API creates users with provider "email", which the Workspace-only signup trigger refuses. The
  function inserts them as Google sign-in would, service role only, and only for addresses whose
  local part ends in `.demo` – it cannot touch a real member's account.
- **The database must be marked as a demo database** (`private.config` `environment` = `staging`,
  or `development` – set by `supabase/seed.sql` locally). Creating demo members and wiping refuse
  otherwise, so even a staging app pointed at the production database by mistake cannot wipe it.
  It is set by hand on the staging project, never by a migration.
- **The wipe** (`staging_wipe`) truncates a list of workflow tables and keeps members, accepted
  rules, team roles of real accounts, settings, the first rules version and the publication
  channels; demo members' roles and acknowledgements go (the seed adds them again). A table in
  neither list makes the wipe refuse, and a DB test checks the plan, so a new table needs a
  decision. No `CASCADE`: a kept table referencing a wiped one fails loudly.
- **"Reset demo data"** is a server-rendered form posting to `/admin/demo-data/reset`, which runs the
  action through `run()` (admin role, every gate) – a client component would have put the card into
  production bundles. Confirmed by typing RESET (plus a same-origin check); logged as an
  `activity_log` entry `staging`/`reset` written after the wipe.
- **The seed is TypeScript in `lib/staging/`**, shared by the Admin button and the CLI. The CLI loads
  it with a small loader (`scripts/staging/ts-loader.mjs`: the `@/` alias, extensionless imports,
  TypeScript's `transpileModule`) – Node's own type stripping cannot handle constructor parameter
  properties, and Node 26 dropped `--experimental-transform-types`. It reuses the app's own code:
  the description template, Chat message texts, allocation, reimbursement rules, photo folder
  names, the bot-archive import and the Telegram message builder.
- **Deterministic:** a fixed random seed and fixed ids (events keep their URLs across resets); only
  dates move with today (Berlin). The current month's events are placed by days from today and kept
  inside the month; only when that would put a past event in the future (or the other way round)
  do they fall into the neighbour month.
- **Six cycles:** three done months (confirmed, handed in, claims paid), the current month
  (confirmed), next month allocated by `lib/allocation.ts` from the volunteer answers plus one
  manual OC/helper swap, the month after with the form open; ideas for the month after that.
- **`seed:staging` replaces only its own data** (tag `staging-seed.demo@<domain>`) and the small
  demo seed's, whose months it takes over; it refuses if a cycle it did not create occupies one of
  the months. Members stay across runs. `--remove` takes the demo out again.
- **What went out is recorded consistently:** Chat spaces, messages and DMs use the real message
  builders and the same message ids as the jobs; matching `done` jobs carry the jobs' idempotency
  keys, so the schedulers do not send reminders again; the seed's Telegram messages use ids
  90000–90999 in the fake channel; planned Telegram posts have their pending job, as the board
  creates it. The triggers' log rows from the seed are replaced by a timeline with plausible times
  and the people who acted.
- **Money:** suggestions from `suggestAmount()` with rules version 1; paid claims went out with
  their month's batch (paid on the 3rd of the next month), checked ones wait in this month's open
  batch, early payouts have no batch; payout details exist only for open claims; official example
  IBANs and `@example.com` PayPal addresses only.
- **The local stack:** the other suites expect the normal demo state (with the staging demo loaded,
  its Events and Comms members join every new Chat space and its events queue photo jobs). The DB
  test and the staging E2E record what was there and put it back.
- **The staging build goes to `.next-staging`** (`distDir` from `NEXT_DIST_DIR`), so it never replaces
  the production build the E2E and bundle scan use; Next.js added its type folders to `tsconfig.json`.
  Locally it runs on port 3200 with the gates for the local stack and a test access code
  (`scripts/staging/local-env.mjs`).
- **Hosting:** a separate Supabase project and a separate Vercel project (not a Vercel environment of
  the production project: the database, keys and domain must differ anyway). The VPS path builds the
  same image with `NEXT_PUBLIC_APP_ENV=staging` next to production (port 3001) and runs the seed from
  the Dockerfile's `tools` stage.

## 2026-10-29 – Drive photos, ESN Activities, month pages, inspiration, publishing (docs/BRIEF-2026-10-29-photos-esn-inspiration.md, docs/BRIEF-2026-10-29-publishing.md)

Implemented autonomously; the user was not available.

**A – Event photos in Google Drive**
- **The folder is a 1:1 table, `event_photo_folders`, not columns on `events`.** Only jobs and
  definer functions write it, so the event guard needed no new columns; it is read like the
  hand-in (the event's OC and helpers and the teams). It also holds the cached count
  (`photo_count`, `counted_at`, `count_error`) and the OC's tick (`marked_uploaded_*`).
- **`event_photos` is dropped**: it held one row per uploaded file, and the count now comes from
  Drive. The `event-photos` bucket, its policies, `add_event_photo()`, `lib/uploads.ts` and the
  upload job are gone (migration `20261029002000`). The privacy texts never mentioned hand-in
  photos, so they needed no change.
- **Folder path as the bot:** `<DRIVE_PHOTOS_FOLDER_ID>/<SoSe_26 | WiSe_26-27>/<yyyy-MM-dd Title>`
  (Berlin date of the start, slashes in titles become "-"). The name is fixed once created: a
  later title change does not rename it. The bot's `semesterFolderName_` gave "WiSe_-1-00" for
  January 2000; years wrap here. Existing folders of the same name are reused.
- **When:** `private.schedule_photo_jobs()` runs every 5 minutes (pg_cron) and enqueues, per
  running event: the folder from the morning of the event's day (the hand-in opens then);
  "📸 … starts now" within 12 hours of the start; "📤 … upload here" at **10:00 Berlin the day
  after the event ended** (multi-day trips: after the end, not mid-trip), for two days; and the
  count hourly for two weeks. Reminders only with a Chat space, each once per event (idempotency
  key and a fixed message id). The upload reminder asks for the event report (B) until it is in.
- **"Check again" goes through the jobs queue** like all Drive work (coalescing
  `drive.count_photos:<event>`); the page refreshes for up to a minute until the new count
  arrives. **Photos count as handed in** with at least one file (subfolders included, three
  levels) or the tick "Photos are uploaded" by the OC or the Events team, for when Drive cannot
  be read.
- **Drive scope is the full `drive` scope** (was `drive.file`): counting files that members
  uploaded needs it. The service account (or `GOOGLE_DRIVE_SUBJECT`) must be a member of the
  shared photo drive; members open the folders through their own access to that shared drive, so
  there is no per-file sharing.
- Locally the fake Drive has folders and files (`fake_drive_folders`, `fake_drive_files`);
  `npm run fake:drive -- <event id> [n]` "uploads" files to try the count.

**B – ESN Activities**
- **The event report is its own table** (`event_reports`), written by the OC or the Events team
  after the start and read by the event's people and the teams. The form is prefilled from the
  attendance list (headcount minus German nationality answers = international, German = local,
  from the anonymous counts) and the roster (active OC and helpers = organizers).
- **The builder is the bot's `esnFormData_`** with its ratings per type, funding from the price,
  the goal (hook and two intro sentences), the description HTML from the *published* (approved)
  fields and type/objectives from the current fields. Missing: published description, type,
  street/postal code, report, TBA price. **A TBA price is listed but does not block "ready"**
  (the fee can be typed into the ESN form). End date = the Berlin date of `ends_at`.
- **Personal access tokens** (`mesa_esn_` + 43 base64url characters, 256 bits): shown once,
  stored as SHA-256, valid 30/90/180/365 days (default 180), at most 5 active per person,
  revocable; creation and revocation are logged (label and prefix only). A token works only while
  its owner is in the Comms team (checked on every call). The API resolves it with the service
  role (`esn_token_owner`), returns event data only (no names, emails or claims) and links as the
  token's owner (`esn_api_link`).
- **CORS** allows `https://activities.esn.org` only; requests carrying another `Origin` get 403
  (Tampermonkey's requests carry none). **Rate limits** are kept in the server process (one app
  server on the VPS): 60 calls a minute per token, 20 failed attempts per 10 minutes per address.
- **The script** asks for the token on first use and keeps it in Tampermonkey's storage; right
  after creating a token the page offers the script with the token filled in (inserted in the
  browser, never sent back). The script file ships next to the server like `legal/`.
- **Who sees the status:** Comms, Events and executives (`esn_uploads`); only Comms pastes the
  link or takes it back. The first link posts "📢 Comms has uploaded … on ESN Activities" to the
  space, once per event. The cycle's Hand-in step and the OC's next step include the report.

**C – One month at a time**
- **The default month is the first one with work for that page's team**: Comms – something to
  review, publish or upload, or a late description; Events – a cycle that is not done and not
  just waiting for its events to happen. The viewer's last choice is remembered in
  `localStorage` (per page, try/catch) and wins when the URL names no month and the month is still
  offered. Comms offers months from six months back; the Events list offers every cycle.
- **Comms stages** (current = where the event is): To write → In review → Approved → Published →
  Event happened → Report → ESN Activities uploaded. A missed event (started without a published
  description) moves on to Report/ESN with its description stages left open and a grey mark.
  **"Needs Comms"** = in review, approved, ESN ready, or a late description (chasing). Filters are
  links (`?show=`), so they work without JavaScript.
- **"Remind OC"** is a new action (`remind_oc`, Comms or Events): a Chat message in the event's
  space mentioning the OC (a direct message without a space), at most once per event, topic and
  Berlin day; logged. Publishing from the Comms row shows "Publishing…" until the job ran.
- **Events page:** the cycle page stays the detail view (schedule, form, roster); merging would
  put three large boards on one page, and the month view links there in one click. The old
  cross-month "Coming up", "Short of people" and "Past cycles" lists are gone (staffing is on each
  event row; past cycles are in the month list, marked "done").
- **Phones:** the stage track shows the current stage and "n of 7".

**D – Get inspired**
- **History has `events.source = 'bot_archive'`** (and `archive_ref` = the bot's Event ID,
  unique): completed, no cycle, no roster, `helpers_needed` 0, and left out of the Comms
  overview, the photo scheduler and the calendar, so it never touches workflows, staffing or
  reimbursements.
- **What members see** comes from `inspiration_events()` (definer, accepted members only): the
  published title, hook, intro, venue and price, the date and type, the headcount (signed-off
  list, else the report's international + local) and the Drive folder link. Never names,
  rosters, claims or notes.
- **"Big turnout" = 30 people or more.** Seasons are meteorological (December–February …).
- **"Propose this again"**: the title without "#2" or years, the pitch from the hook and first
  intro sentence plus "Ran before: …", helpers (2 for history), the type as a suggestion
  (`event_ideas.type_suggestion`, preselected when Events accepts the idea), and a **fresh
  date**: the same day of the year, at least two weeks ahead, moved to the same weekday.
- **The import reads an export, no Google API:** one CSV per semester tab (File → Download →
  Comma-separated values, once per tab) or one JSON file (`{ "<tab>": [[header…], [row…]] }`),
  columns found by their header names (the bot's `DB_COLUMNS`). Rows still ahead are skipped; a
  second run updates (by Event ID). The description fields are read back from the rendered text
  (hook, intro, program, bring, closing); the report and the ESN link come from "ESN form data"
  and "ESN Activities link". It writes with the service role: the local stack, or the project in
  `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.

**E – Publishing channels and the schedule** (docs/BRIEF-2026-10-29-publishing.md)
- **Channels are data** (`publication_channels`): chat (auto), telegram (auto), instagram and
  pretix (manual), esn (manual, through B). Chat and ESN Activities follow their own flows and have
  no lane on the board (`schedulable = false`). Admins switch channels on and off.
- **The status per event and channel is derived**, not stored (`publication_status()`): Chat from
  the description (approved = planned, published), ESN from `esn_uploads`, the others from the
  posts (published before planned (the earliest) before skipped). Staff and teams read it.
- **Posts** (`publication_posts` + ordered `publication_post_events`) are written only through
  Comms' definer functions; every change bumps `version`. A planned Telegram post has one job
  `telegram.publish_post:<post>:<version>` with `run_after` = its time; an older version's job
  skips itself. A change to a published Telegram post (edit, publish again) runs at once and edits
  the same messages. Published posts cannot be deleted (they are the record); a post without
  events is removed.
- **Telegram as in the bot:** bold title + the rendered description (HTML), or for a bundle a
  heading and a short block per event (title, date, price, and the pretix link once a pretix post
  is published). Pictures: one photo post when the text fits 1,024 characters, else the photo
  (caption: the title) followed by the text; a layout change deletes and reposts. **Refused**
  (the reason on the card, no retry): an unapproved description, a TBA price, more than 4,096
  characters, an unusable picture.
- **No HEIC conversion.** The bot used Drive's thumbnail rendition (Apps Script); here that would
  need a native image library (sharp/libheif) in the image. Drive pictures must be JPG/PNG/WebP up
  to 10 MB (refused with a clear message otherwise); image URLs are passed to Telegram as they are.
- **Telegram client:** the Bot API with `TELEGRAM_BOT_TOKEN` (+ `TELEGRAM_CHAT_ID`, optional
  `TELEGRAM_TOPIC_ID`); without a token, on staging or with `TELEGRAM_MODE=fake` the
  `fake_telegram_messages` table. No real Telegram call was made.
- **The first publication of an event on a channel** (Telegram by the job, a manual channel by
  "Mark published") posts "📢 Comms has published *Event* on <channel>" to its space, once.
- **Board layout:** lanes are rows and the month's days are columns; the board scrolls sideways
  inside its frame (the page does not), which works at 375 px. A dropped post gets 10:00 Berlin;
  "Plan…" and "Move to…" set day and time. Realtime (`postgres_changes` on both tables) refreshes
  the board for everyone on it; presence shows who else is there.
- **Migration order:** the staging session added `20261029005000` meanwhile, so the publishing
  migration is `20261029005100` (after it).

**The event's address (user request during the round)**
- **Four fields on the event**, as ESN Activities asks: `address_country` (ISO code, default
  `DE`), `address_street`, `address_postal_code`, `address_city`; `location` stays the venue's
  name ("Shamrock"). The OC (or the Events team) enters them under **Edit details**; the form
  starts on Germany and München.
- **The location finder is offline** (no external API, as everywhere in this round): postal code
  formats for 14 countries; for Germany every Munich code (80331–81929 → München) and the
  towns around Munich and of the usual trips fill in the city; another valid code keeps the city
  as typed ("Not in the list – check the city"). A known code with a different city is refused
  ("80802 is München, not Augsburg"; München = Munich = Muenchen). A full German postal code
  list (or a geocoding service) can replace `lib/address.ts`'s tables later without changing
  the form.
- **The street needs a house number**; a German postal code has five digits. The action checks
  like the form and the database keeps the shapes (constraints). The address is required as soon
  as a venue is entered; while the place is open, details (price, capacity) can still be saved.
- **Where it goes:** the description's venue is prefilled as "Venue (Street 4, 81671 München)",
  and the ESN form data takes the entered address (with its country) before anything parsed from
  the venue text, so "street address / postal code" leaves the missing list once it is entered.

## 2026-10-30 – Round of user requests (deadlines, navigation, schedule, Comms, addresses, payouts)

Requested in one message (plus payout details on the profile while the round ran). Where the
user did not choose, the recommended option was taken and is noted here.

**Description deadline**
- **Set only once the roster is confirmed**, to a time still ahead, and at the latest when the
  month's first event starts (as before). **Locked once it has passed** – changing or removing it
  is refused by the database (`guard_cycle_deadlines`).
- **At the deadline, events whose description was never submitted are cancelled** (recommended
  option "not submitted": a slow Comms review never cancels an event; a description sent back
  with changes requested was submitted and is only marked late).
  `private.cancel_overdue_descriptions()` runs every minute (pg_cron) and cancels like a manual
  cancellation (the Chat space is told; Comms sees it if something was published) with the
  reason "Description not submitted by the deadline" and `cancelled_by = 'description deadline'`.
  Events that started are left alone.
- The demo seed submits a description for every event still ahead in a cycle whose deadline has
  passed, so `seed:demo` never leads to cancellations.

**Cycle pages and navigation**
- **One page per step**, under a shared header (`cycles/[id]/layout.tsx`): schedule and ideas,
  volunteer form (`/form`), allocation and roster (`/roster`), descriptions and the deadline
  (`/descriptions`), hand-in (`/hand-in`). The **stepper is the breadcrumb**: every step links to
  its page, the page shown is outlined, and "Next: …" leads to the current step's page. The
  Events dashboard's stepper links the same way.
- **The month selector is on every team page and the calendar**: the cycle header (switching
  months keeps the page, e.g. roster → roster), Events, Comms (both tabs), ESN Activities,
  Calendar. Options may carry their own link (`MonthChoice.href`).
- **Comms pages are tabs** ("Events by stage", "Publishing schedule", keeping the month);
  executives get a link to ESN Activities there.

**Schedule and roster**
- **The roster has no "Move to…" menu**; drag and drop only (dnd-kit's keyboard sensor still
  moves chips without a mouse). Event cards are sorted by date with the date on top.
- **The month schedule is a drag-and-drop calendar**: drag an event to another day (start and end
  times are kept, `moveToDay`), or an idea from the tray onto a day to accept it (its suggested
  type, 19:00, its helpers). Started, completed and cancelled events do not move. The list below
  uses one grid, so dates, titles, type and status line up.
- **Calendar page**: month grid by default, `?view=list` for the aligned list; one month at a
  time with the month selector.
- **Get inspired** loads 12 events at a time and more as the end of the list comes into view
  (IntersectionObserver, with a "Load more" button as fallback); a new search starts again.

**ESN Activities is the executive board's** (recommended option: executives only). Marking
uploads, taking a link back and personal access tokens need the executive role (database and
actions); a token works while its owner is an executive. The page moved to
`/team/esn-activities` (the old address redirects) and lists the month's past events with their
status and actions; "ESN Activities" is in the team navigation for executives. ESN work no
longer counts as "Needs Comms". The Chat message says "The executive board has uploaded …".

**Publishing**
- **Three required channels** (recommended option): Telegram, Instagram, pretix
  (`publication_channels.required`). The Chat space post stays automatic with the description;
  ESN Activities follows the event. The board has an **"All channels" lane**: dropping an event
  there plans it on every required channel it is not on yet, on that day (`plan_everywhere`); a
  lane plans one channel. The tray lists upcoming events not on all channels, each with
  TG / IG / pretix coverage (✓, ⏰ date, –) counted over all months; the Comms rows show
  "n/3 channels planned".
- **When the event is vs. when it is advertised**: a "📅 Events" row shows each event on its
  date; each post lists its events with "📅 date · n d before" (red when after the event).
  Clicking an event highlights its date column and all its posts.
- **Telegram posts need a confirmation**: the card's "Preview & confirm" shows the picture and
  the text as it will be posted; "Confirm for <time>" queues the job, "Confirm and publish now"
  posts at once. Any change (events, time, picture, heading) takes the confirmation back
  (`post_changed(post, confirm)`), so nothing unseen goes out; the job skips unconfirmed posts.
- **Pictures are uploaded**, not linked: the private bucket `post-pictures` (JPG, PNG, WebP,
  10 MB; Comms only), `picture = 'upload:<post id>/<file>'`. The job reads the file only when it
  sends it and removes it once the post is out (re-publishing then edits the caption); replaced
  or deleted posts remove their upload. Drive links and URLs still work for older posts.

**Description step**: the ESN details have their own card **below the preview** – activity
type, objectives, **goal** (required, 20–600 characters, with a suggestion from hook and intro)
and the **accessibility and sustainability ratings** (default: the type's). They feed the ESN
form data (what is entered wins). Changing only these keeps the description's status (no new
review).

**Addresses**
- **Location name, street and house number, postal code, city, country** as separate fields,
  with a search box that suggests places and addresses and fills all fields in, as delivery
  forms do. The lookup is **Photon** (OpenStreetMap; recommended option: free, no key,
  autocomplete allowed), called **from our server** (`/api/address`, members only), so members'
  browsers never talk to it. `PHOTON_URL` points to photon.komoot.io or a self-hosted instance.
- **Verification**: picking a suggestion marks the address verified; "Check address" looks typed
  addresses up; **saving checks again** and refuses an address the lookup does not know. When the
  lookup cannot answer (down, `ADDRESS_LOOKUP=off`), the form's own checks decide.
- `ADDRESS_LOOKUP=fake` (tests, E2E, staging, local builds) uses a built-in list of Munich places
  and the Munich-area postal codes; `dev:local` uses Photon.
- **The description's venue uses the same fields** (location name, address, search) instead of one
  text box. They write the post's venue line ("Shamrock (Trautenwolfstraße 6, 80802 München)");
  for the OC and the Events team a complete address is saved on the event too (verified; Comms
  only changes the post's line). Suggestions ask Photon for German names ("München").

**Payout details on the profile** (user request during the round)
- **Saved once** from the profile menu (click the initials, top right → "Payout details"):
  IBAN with account holder, or PayPal (`profile_payout_details`, readable by the member only).
- **Saving copies them** onto the member's claims that are not paid or rejected; a new claim
  without its own details gets them (trigger). Finance keeps seeing the claim's copy only.
- **Deleting** removes them from the profile and from claims Finance has not checked yet;
  checked claims keep theirs until they are paid (then they are deleted, as before).
- **Shown where reimbursements are**: "My reimbursements" names the account (masked) or warns that
  none is saved; the receipt form says where it will be paid; the avatar has a dot and the menu
  says "missing" while nothing is saved. Not written to the activity log (the Events team reads it).

## 2026-10-30 – Internal events, office hours, cash boxes, finance ledger, leaderboard, iCal

- **Three new roles from Google groups:** `hr` (`GROUP_HR`), `vice_president`
  (`GROUP_VICE_PRESIDENT`) and `newbie` (`GROUP_NEWBIES`), synced like every role. None of them is
  "team" (`is_team()` and `isTeam()` leave them out): HR and the VP see what members see plus what
  they plan; newbies are members. Planning internal events is `is_internal_planner()` = HR or VP;
  executives read the planner.
- **Internal events are their own table, not `events`.** Internal events, Stammtisch, Tuesday
  Talks, executive board meetings and office hours are not ESN activities: no cycle, volunteer
  form, description, Chat space, attendance, publishing or ESN Activities. Putting them in
  `events` would have leaked into every one of those queries. `internal_events.kind` decides what
  a date has (`lib/internal.ts`): sign-ups (internal), OC + helpers (Stammtisch, office hour), a
  presentation link (Tuesday Talk, board meeting), a cash box (Stammtisch, office hour). The kind
  never changes after creation (trigger).
- **Executive board meetings are visible to executives and the planners only**, in RLS
  (`can_read_internal_event()`), so also their people, the calendar, Home and the iCal feed.
- **Defaults per kind** (`internal_kind_settings`: title, time, length, helpers, text) are edited
  by the planners; the office hour text is the kind's text, so every office hour shows the same
  description.
- **Planning a whole semester** (user request): the planner opens on the semester (WiSe
  October–March, SoSe April–September, as the photo folders), six month calendars with drag and
  drop (a kind from the palette onto a day at its default time; a date to another day keeping its
  times), the OC/helper roster of all coming Stammtisch and office hours of the semester (members
  dragged onto slots, a duty count per member), and "Repeat" over the semester: weekday, every week
  or the 1st–4th / last of each month, a preview of the dates with already planned ones unticked
  and holidays to untick. Repeated dates share a `series_id`; "Delete this and later" removes the
  rest of a series. A month view stays for detail work.
- **Sign-ups:** members sign themselves up to internal events through `sign_up_internal()`
  (upcoming, scheduled, within the capacity, row-locked) and withdraw before the start; OC and
  helpers are assigned by the planners only (the brief: "HR and VP manage scheduling and
  assignment").
- **One cash box model for office hours and events** (`cash_reports`, one per office hour /
  Stammtisch or per ESN event that uses the box): counts per euro note and coin before and after
  (validated in the database, totals computed there), ESNcards sold (internal = members,
  external) counted atomically from several phones (`bump_esncards()`), a note on what was sold,
  and the OC's sign-off (`close_cash_report()`, needs both counts) that freezes it. Finance marks
  it checked, reopens it, or books its takings (after − before) into the ledger once
  (`book_cash_report()`; a booked box cannot be reopened until the entry is removed). The staff of
  the event/office hour count it; Events (event boxes), the planners (office hour boxes), Finance
  and executives read it; nobody writes the table directly.
- **ESNcard prices** are Finance's setting (`set_esncard_prices()`, stored in `app_settings`) and
  copied onto a box when it starts, so the "expected cash" and the difference stay right when the
  price changes later. The expectation assumes every card was paid in cash.
- **The ledger** (`finance_entries`, `finance_categories`): Finance books other income and spending
  with categories (seeded: event revenue, ESNcard sales, cash box takings, membership fees,
  sponsoring; event costs, merchandise, ESNcards, office, travel, bank fees, other), optionally per
  event, with how it was paid (MESA bank account by default), the Beleg reference and whether the
  paper Beleg is filed. Categories are never deleted, only hidden. Finance edits and deletes
  entries (stamped `updated_by`); there is no activity-log trigger on purpose – the log is
  readable by the event's staff, and ledger amounts are Finance's.
- **Finance overview per semester** (`lib/finance.ts`): balance = income − spending −
  reimbursements paid − reimbursements checked (due). Claims not yet checked and cash boxes not
  booked are shown next to the balance, not in it (they would count twice once booked or
  checked). Per event: ledger income and spending, claims, the balance and unbooked cash.
- **Leaderboard on Home:** OC and helper slots of ESN events that took place this semester
  (confirmed or completed, or under-staffed and run; not cancelled, not ahead), top 3 places with
  ties, once for active members and once for newbies (user: newbies are the newbies group, not a
  date). Computed by `leaderboard()` (definer, members only) because rosters of other events are
  not always readable by every member.
- **Calendar subscription (iCal):** one personal feed per member at
  `/api/calendar/<token>.ics` (public path; the token is the authentication, like the ESN
  Activities tokens): shown once, stored as SHA-256, replaced or turned off by its owner, refused
  when the owner lost access (left the Workspace or the rules changed). It holds what the owner
  may see – scheduled ESN events (cancelled ones as `STATUS:CANCELLED`) and internal events, board
  meetings only for the executive board – from half a year back, with their role ("You are the
  OC."). Google Calendar, Apple Calendar/Outlook (webcal://) and a download link are offered. A
  public feed for non-members was not built: P1 events are internal.
- **The planner, office hours and finance pages are server-rendered with small client islands**,
  as the other pages; the drag and drop reuses dnd-kit with the pointer and keyboard sensors.

## 2026-10-31 – Usability review fixes (docs/USABILITY_REVIEW_2026-10-30.md)

Status per finding at the end of the review document. Decisions taken where the review left a
choice:

- **Feedback and confirmations are one mechanism** (`components/Feedback.tsx`, mounted in the
  root layout): a `role="status"` message region and a styled `<dialog>` confirm that names the
  thing, the date and the consequence. `useAction().run(…, done)` shows a message after an action;
  `ActionButton` says "Done." unless given its own. No `window.confirm()` is left in the app.
- **The post's venue and price stay separate from the event's** (#3, #4): Comms may word the
  post's line differently (round 2026-10-30). The editor labels the price "Price shown in the
  post" and warns when post and event differ, with one click to take the event's value.
- **Example programme text is refused** (#2) like a missing field, on submit and on approval.
- **Next steps count only the member's own missing paper receipts** (#5). The team part stays
  counts only (B2 above): naming who is missing one needs a new definer function and revisiting
  B2 – not done.
- **Cycle pages have tabs; the stepper is status only** (#18). This replaces "the stepper is the
  breadcrumb" (round 2026-10-30) on cycle pages; the Events dashboard's stepper keeps its links.
- **Changes on a confirmed roster wait 10 s for Undo** in the browser before they are saved and
  announced (#20); leaving the page meanwhile warns. Before confirmation they save at once.
- **"Paper receipt"** in the English UI (#27); "Beleg" once as the explanation (hand-in, Finance).
- **One icon set** (lucide, already a dependency) for steps and checklists (`StepIcon`).
- **Unknown addresses render inside the member area** (`app/(app)/[...missing]`), so the
  navigation stays (#29).
- **The GDPR data processing notice on the public form stays fully visible** (#32): Art. 21(4)
  wants the right to object shown clearly and separately; only the participation terms fold.

## 2026-10-31 – Leaderboard page with office hours

- **Own page `/leaderboard`** (in the main navigation); Home keeps a teaser with each category's
  leader in the viewer's group and a link. The page shows one semester at a time (earlier ones
  browsable with ←/→, never a future one), totals, the viewer's places, and per category a podium
  for the top three and a bar per member after that – everyone on the board, not only the top 3.
- **Office hours as a third category:** OC or helper of an office hour that took place in the
  semester and was not cancelled. `leaderboard()` returns `office_hour_count` (return type
  changed: dropped and created again, migration `20261031000100`).
- **Colours:** one per category (OC indigo `#4549B8`, helped cyan `#0091C8`, office hours orange
  `#E06A12`), checked for colour-vision deficiency and contrast on white; names and numbers stay
  in the gray text colours, ties share a step on the podium.

## 2026-10-31 – Publishing calendar, pretix checklist, cash boxes as objects

- **pretix is a checklist, not a channel on the schedule.** Comms ticks "pretix page is up" per
  event (link optional). A tick is still a published pretix post of the event, so
  `publication_status`, the Chat space notice and the sign-up link in Telegram bundles keep
  working; untick removes it. `publication_channels.pretix.schedulable = false`; planned pretix
  posts were deleted (migration `20261031000200`, `set_pretix_ready()`). This replaces "Three
  required channels" (2026-10-30) for pretix; Telegram and Instagram stay required.
- **No "All channels" lane any more.** The board is a month calendar like the cycle schedule and
  the internal planner (whole month at once, no sideways scrolling), the month's events listed on
  the left like the roster's volunteers. Each event has a chip per channel (TG, IG): drag a chip
  onto a day to plan that post, onto a post of the same channel to bundle. Events show on their
  date (📅) so the lead time is visible. A post opens in a dialog for preview, confirm, publish,
  skip and the rest. `plan_everywhere()` stays in the database but the board no longer offers it.
- **Phone twins of drop targets get their own ids** (`mday`, `mpost`): a hidden twin with the
  same id has a zero-size rect and swallows the drop. A post under the pointer wins over its day.
- **Cash boxes are physical objects** (`cash_boxes`, migration `20261031000300`): name, notes and
  coins in it, the default box of office hours and of events. Two to start: "Office hour cash
  box" and "Events cash box". Finance adds boxes, removes empty ones (history stays), picks the
  defaults, and puts money in, takes it out or recounts (`adjust_cash_box()`, every change in
  `cash_box_changes`). Members read the boxes (to pick one); the history is Finance and
  executives only.
- **An office hour or event counts one box** (`cash_reports.cash_box_id`, not null; the default
  when the staff don't pick one). Its content is filled in as the suggested opening count, and
  the OC's sign-off sets the box to the closing count. Finance then takes the takings out
  ("Take money out") when they go to the bank.

## 2026-11-01 – One demo dataset, a fuller staging demo

- **The local stack and staging use the same demo data** (
pm run seed:staging). The small
  local demo seed (seed:demo, scripts/seed-demo*.mjs) is gone: two datasets drifted apart and
  both needed care with every round. The local sign-in lists the demo personas (signing in with
  their derived password, lib/staging/password.ts) next to the supabase/seed.sql test
  accounts, which the automated tests keep using. Tests that count team members ignore demo
  members (….demo@).
- **Pointing local development at the hosted staging project was not done:** the DB tests reset
  and rewrite data, unreviewed migrations would reach a shared database, and the local sign-in
  needs a Supabase on this machine.
- **The demo covers the internal side** (lib/staging/internal.ts): office hours, Stammtisch,
  Tuesday Talks, board meetings and internal events with staff, open slots, cancellations and a
  full sign-up list; cash boxes with history and reports in every state; the ledger; saved
  payout details, calendar links and ESN tokens. Personas HR and Vice President; newbies.
- **Unsubmitted descriptions only in next month.** pg_cron cancels the current month's coming
  events whose description was never submitted (its deadline has passed); the seed had a draft
  there, which staging cancelled within a minute. A DB test checks no seeded event qualifies.
## 2026-11-01 – Event categories and formats

- **Two things, not one:** a *category* says what kind of event it is (16 seeded: Language &
  Meet-ups, Movies & Watch parties, Social impact, Rally & Scavenger hunt, Karaoke & Music,
  Festivals & Traditions, Dance & Yoga, Food & Drinks, Sports, Hiking & Outdoors, Trips &
  Excursions, Creative workshops, Museums & Culture, City tours & Visits, Games & Quiz, Party &
  Nightlife); a *format* is a recurring event (Language Café, Partnachklamm hike, Bouldering)
  whose runs belong together. `events.type` stays as it is – it decides the reimbursement rules
  – so "Hike to the Partnachklamm" is a day trip *and* Hiking.
- **One category per event and idea**, not tags: filters, badges and counts stay simple; the
  search covers the rest. A format brings its category (trigger); a category given with it wins.
- **The Events team keeps both** on `/team/events/formats` (executives read): categories with
  emoji, ESN activity type and keywords, never deleted, only hidden (like the ledger's); formats
  with type, helpers and usual place, merge one into another, take a run out. Only the Events
  team changes an event's category or format (trigger; the OC keeps place and price).
- **Suggestions, never silent sorting:** `suggestCategory()` (lib/formats.ts) takes the first
  category in `sort` order whose keyword matches the title (else the hook, else the intro) –
  the seed is ordered specific → general so "Singing Workshop" is music, "Cycling Tour" sports,
  "Bar Rallye" a rally, "Hiking Trip" a hike. Keywords of up to 4 letters match whole words
  ("tour" is not "Tournament"). The idea and schedule forms prefill the suggestion until someone
  picks; past events are sorted on the formats page, where the rows are suggested and saved in
  bulk (`sort_past_events()`, one transaction). Checked against all 177 titles of the bot's
  registry from SoSe 25 to WiSe 26/27 (tests/fixtures/registry-titles.json – titles and hooks
  only): every one gets a category.
- **Runs of one event meet by a looser name** for the sorting suggestions (`formatKey()`):
  without semester tags, numbers, "ESN MESA" and filler words – "Hike to Leutaschklamm" =
  "Hiking Trip to Leutaschklamm", "Day Trip Salzburg" = "Trip to Salzburg", "Football World Cup
  Watch Party: MEX - RSA" = "…: ESP - CPV". The bot's template search keeps its literal grouping
  for events without a format; with a format, runs group by it.
- **Where it shows:** the idea form ("Is this a new run of …?", category), Get inspired (category
  filter, runs of a format as one result with their average turnout), the month schedule
  (category on each event, format and category when accepting, ideas of one format together with
  "planned already" and "N more ideas"), the description editor ("Start from the last Language
  Café" first; a new description gets the category's ESN activity type and objectives).
- **The bot's _Registry tab can be imported** (`npm run import:bot-archive -- _Registry.csv`):
  its published descriptions are taken as they are (no parsing of the rendered text), drafts,
  removed rows and the Training sheet skipped, the same Event IDs as the semester tabs. Titles
  with "weekend" become weekend trips. The import does not sort – that is the formats page.
- **Existing events are sorted up front** (user request: Get inspired showed none with a
  category): `npm run sort:events` (lib/formatsApply.ts) does what "Save all" does with the rows
  as suggested – a category where none is set, a format for each name that ran more than once,
  ideas after their event or title; a dry run unless `--apply`, `--remote` only behind the staging
  gates. The demo seed runs the same for the planned events and the history. Staging was sorted
  with it on 2026-11-02; the page stays for checking and for what no keyword matches.
- **Staging reset:** "Reset demo data" wipes formats and keeps categories.

## 2026-11-02 – The cycle timeline and a new Home

Requested: make the organisation's timeline (in the month before the events' month: ideas by
the 7th, helper form opens on the 10th, sign-up until the 15th, descriptions by the 20th)
part of the app and visible; ideas for later months (next year) must stay possible. And a new
Home without the leaderboard. Where the user did not choose, the recommended option was taken.

**Timeline**
- **One definition, two places:** `lib/timeline.ts` (pages) and `public.cycle_timeline(month)`
  (guards, jobs) compute the same instants (a DB test compares them). Days of the month before;
  deadlines at 23:59 Berlin, the form opens at 09:00. The days are the admin setting
  `app_settings.cycle_timeline` (Admin → Settings), checked in the action and the database
  (whole days 1–28, in order). An Events-only milestone, **roster confirmed**, is two days after
  the form closes (the 17th): the OCs then have three days to write.
- **Ideas close per month, never in general:** a member's idea (new, or moved by them) must be
  dated in a month whose ideas deadline is still ahead (`guard_idea_date`); every later month is
  open – ideas for next year welcome. The Events team is not bound (they add events anyway).
  The idea form starts its date at the first open day and says which month's schedule the idea
  goes into; "Propose this again" picks a date in an open month (`freshDate(…, earliestDay)`,
  replacing "two weeks ahead").
- **The form opens by itself** on the 10th (`open_due_forms()`, pg_cron every minute) for a cycle
  still planning that has events on the schedule, closing on the 15th. An empty schedule stays
  planning and shows as late; Events can still open earlier or with another deadline. Cycles are
  **not** created automatically (the demo seed inserts them and would collide); the Events page
  and Home's Events queue warn when the coming month has no cycle.
- **The description deadline defaults to the 20th** when the roster is confirmed and none is set
  (trigger before `guard_cycle_deadlines`, which checks it like a hand-set one: ahead, not after
  the first event). As the deadline cancels events without a submitted description (round
  2026-10-30), the 20th is binding from then on; Events can still change it before it passes.
- **A reminder the day before** the description deadline (`remind_due_descriptions()`, every 15
  minutes): the same `chat.remind_oc` job as the "Remind OC" button, once per event and
  deadline, skipped when someone reminded that day already. Ideas and the form get no Chat
  reminder – there is no members' space; Home, the navigation badge and the Ideas page show them.
- **Off-standard dates are allowed but visible:** the form and description deadline fields start
  with the standard date and say when a value differs.
- **Late steps:** the cycle stepper shows each step's date; the current step turns red once its
  date passed (ideas/schedule: the form's opening day; allocation/roster: the 17th) and the next
  action says "Overdue since …".
- **The calendar** marks the four dates of next month's cycle on their days (not in the
  "Internal" view).

**Home**
- **The leaderboard left Home** (it keeps its page and navigation entry). The internal calendar
  card's month grid and the member's own events in it repeated the Calendar and "My events": it
  became **Coming up in MESA**, only internal events, meetings and office hours of the next four
  weeks.
- **Waiting for you** (only when something waits): unanswered volunteer forms and claims that
  need payout details or the paper receipt – formerly a banner per form and a claims card.
  An event's next step stays on the event under My events, never twice.
- **Planning timeline** of the cycle members work towards (next month's events until their
  descriptions are due, then the month after): the four dates with "in 5 days", and per date the
  member's own state (ideas proposed for that month, answered or not, their descriptions as OC).
  A deadline set on the cycle wins over the standard day.
- **My events** with a date leaf per event; open slots with their date; team queues unchanged
  (the Events queue warns about a missing cycle and shows a late cycle in red).

## 2026-11-02 – The meeting point

Where people meet is not always where the event happens: a hike meets at München Hauptbahnhof
and takes place at the Tegernsee. Until now an event had one place (`events.location` + the
address), so OCs put the meeting point into the venue and the description's venue check
complained that the post's venue was not the event's location.

- **Two places, the location stays the event's.** `location` and `address_*` remain where the
  event happens – that is what ESN Activities asks for (its export is unchanged) and what the
  calendar entry's LOCATION says. The meeting point is optional and separate: `meeting_point`
  (name), `meeting_country/street/postal_code/city` (an optional address with the same shapes and
  checks as the event's, verified with the same lookup) and `meeting_time`. No meeting point =
  people meet at the location; nothing changes for those events.
- **The meeting time is a time of day** (`time`, Berlin, on the event's day), not an instant: it
  follows the event when the Events team moves the date, and needs no check against `starts_at`
  in the database (which would break on every date move). A meeting time after the start is only
  a warning in the description. The database requires a place (name or street) for a time or an
  address (`events_meeting_needs_place_check`), whole minutes only.
- **Who changes it:** the OC changes the place, so the meeting point too – `guard_event_update()`
  lists only the Events team's columns, so no guard change was needed; RLS is unchanged (the OC
  and the Events team update the event). The activity log names "meeting point" / "meeting
  time".
- **Where it is entered:** the event's "Edit details" (checkbox "People meet somewhere else
  first", then the same place search as the location plus a time); the description's Basics (the
  same fields, saved on the event like the venue); the schedule's add and edit forms (the name
  only – address and time on the event page; clearing the name there clears the whole meeting
  point, as "they meet at the location"). A format has a **usual meeting point**
  (`event_formats.meeting_point`); a new event of the format starts with it (schedule form and
  `accept_idea()`).
- **The post has its own line** under the venue: `🤝 Meeting point: München Hauptbahnhof
  (Bayerstraße 10a, 80335 München) at 08:15`, only when there is a meeting point – the house
  template is otherwise unchanged. Description fields `meeting` and `meetingTime` (older drafts
  load with them empty); a new description starts with the event's meeting point.
- **The mismatch check compares like with like** (`placeMismatch`, lib/meeting.ts): the venue
  line with the location, the meeting line with the meeting point. A post whose venue line names
  the meeting point (written before there was a meeting line) is not flagged: it is not wrong,
  only less precise. The meeting line has its own warning and "Use the fields in the post".
- **Shown where helpers and participants need it:** the event page (Details and the header:
  "Meet 08:15 at München Hauptbahnhof"), the helper's info on Home next to "Starts 18:00 ·
  <location>", the Chat post, and the calendar feed (first line of the entry's description:
  "Meeting point: … at 08:15"). The month calendar and its lists keep showing the location.
- The fake address lookup (tests, staging) knows München Hauptbahnhof and Bahnhof Tegernsee; the
  demo seed gives the Tegernsee and Kampenwand trips a meeting point in Munich.

## 2026-11-02 – Posts for events weeks ahead

Comms advertises big events (parties, day and weekend trips) a month or more before they happen.
The publishing schedule worked one month at a time, which got in the way. What blocked it:

- **The list held one month.** The board's list showed the selected month's events (plus events
  already on that month's posts), so a December trip could not be dragged onto a November day.
- **Events in their volunteer form were missing.** The list came from `description_overview()`,
  which has only confirmed, understaffed and completed events, while `private.check_post_event`
  already accepts `scheduled` ones – so next month's events (form open from the 10th to the 15th)
  and anything later never showed, not even in their own month.
- **"Plan…" was held to the month** (the date field's min/max were the month's first and last
  day) and the calendar only takes drops on its own days. Moving a post to another month already
  worked ("Change day" had no limit).
- **The default month** counted work only in the month an event takes place.
- **Database:** nothing about `scheduled_for` – no "before the event", no "not in the past"; only
  the board warns "planned after the event". **Descriptions:** a post can be planned with no
  approved description (a warning); only the Telegram job refuses to send one (unapproved or TBA),
  at its time, and then does not retry.

Decisions:

- **The board's month is the month the posts go out.** Below the month's own events the list
  holds the upcoming events of the next three months (`AHEAD_MONTHS`), grouped by month ("Coming
  up: December 2026 (9, 3 big)"), the next month open, the others folded. Three months covers the
  big parties and trips; more would make the list long without helping (an event further out
  shows up on the board three months before its month). Within a later month the **big events
  come first** (type special, day trip, weekend trip, with a "big" badge), then by date. Their
  chips go onto this month's days like any other. Later months are shown only while the board's
  month is not over (an old month's board stays as it was). "Only the ones still to do" and the
  "N upcoming still to plan" line cover all of them.
- **The list takes the events Comms may post about** – the same statuses as
  `check_post_event` (`scheduled`, `confirmed`, `understaffed`, `completed`, from the platform),
  read from `events` directly. **Drafts stay out** (the cycle is not fixed yet; kept rule).
- **A post may sit on any day up to its event.** "Plan…" offers today … the event's day and
  suggests three days before the event, on this month's board when possible (a January trip on
  the November board: 30 November); a day in another month says "That day is on the December
  2026 board". The calendar still shows one month; a post planned elsewhere shows in the
  event's chips (⏰ date) and on that month's board.
- **No new database guard**, so no migration: the rules stay where they were. "After the event"
  remains a warning (not a refusal), planning without a description remains allowed – for an
  event weeks ahead the description is written by the 20th of the month before.
- **Telegram tells it straight away:** a planned Telegram post whose description is not
  approved yet (or whose price is TBA) shows the job's own reason in its preview and **no
  Confirm button** – it can stay planned and is confirmed once the description is approved. The
  job keeps refusing as before (approval can be taken back later). The warning "description not
  approved yet" names when it is due ("due Sun 20 Dec") when the event's cycle has a deadline.
- **"To plan" counts ahead:** the current month is marked "to plan" when an upcoming event of the
  next three months is on no channel yet (its posts can go out now); the board still opens on the
  first month with work.
- **Comms page, "Events by stage":** the "N/M channels planned" link opens the board of the
  month the event's first post goes out in (for an event ahead with none yet, the first board
  from now on that lists it – `boardMonthFor()`) and highlights the event (`?event=`). The tab itself still lists events by the month they
  happen in.
- **Home, the Comms queue:** a new figure "Upcoming events still to plan" – upcoming events of
  this month and the three ahead (what the board lists) missing a required schedule channel (Telegram, Instagram; skipped posts do not
  count) – leading to the board (`lib/publishingLoad.ts`, `stillToPlan()`).

## 2026-11-03 – Telegram preview first, pictures, publish vs. advertise, Comms stages, hand-in to-do list

- **The preview is what a Telegram post opens on.** Clicking a Telegram post shows the messages as
  the channel will get them, every time (not only while unconfirmed), with "Confirm for …" and
  "Confirm and publish now" (or "Publish again") right under them. The separate "Preview &
  confirm" and "Picture & heading" links are gone.
- **Pictures are added in the preview.** Choosing a file uploads it and saves it at once (no extra
  Save); it shows on its message in the preview, where Telegram puts it. "Replace the picture" /
  "Remove the picture" sit in the same panel, as does the heading of a post of several events. Each change takes the confirmation back, as before. After publishing the
  upload is deleted (kept rule), so the preview of a published post says the picture is gone.
- **A post of several events is one message per event.** Each event gets the same message as a
  post of that event alone (title, full description), in the post's order – the short blocks of a
  bundle are gone. The heading, when set, becomes its own first message ("📅 This week at ESN
  MESA"). Each message may carry a picture (see below; photo with caption when it fits 1,024
  characters, else photo then text – the bot's rule per message).
- **Sign-up link:** an event whose pretix page is ticked with a link gets "🔗 Sign up: …" under
  its message – now for single-event posts too (before only bundles listed it).
- **Re-publishing** edits each message in place when the post still has the same messages (same
  count and layouts); otherwise the old messages are deleted and the post is sent anew. The
  stored state is `{ chatId, picture, messages: [{ layout, photoMessageId?, textMessageId? }],
  messageId }`; posts published before this round (one layout at the top) are read as one
  message, so they are still edited in place. The 4,096-character check runs per message and
  names the event when the post has several.
- **Hand-in status (OC's hand-in tab) as a to-do list.** The four items (attendance list, photos,
  event report, receipts) are listed top to bottom instead of four columns of circle icons that
  looked like radio buttons. Each row: a green check when done, an amber "To do" tag or a grey
  "Later" tag, the item and its detail, and for open items a link to where it is done ("Sign
  off →", "Write it →" …); the header says "2 of 4 done".
- **"Publish" and "advertise" are two words now.** *Publish* is the event description in the
  event's Chat space; *advertise* is the posts on Telegram and Instagram. The Comms board is the
  **Advertisement schedule** (tab, page title); on it a post is "posted" ("Mark posted", "✓
  posted", "Confirm and post now", "Post again"), and the channel chips say "posted" (pretix:
  "set up") – only the Chat space says "published". Database values stay as they were
  (`publication_posts.status = 'published'`).
- **Approving publishes.** There is no separate Publish step: "Approve and publish" in the review
  bar approves the description and requests the Chat publication at once
  (`private.request_description_publish()` from `review_description()`, migration
  `20261103000100`). Without a Chat space yet it goes out when the space is created (trigger on
  `events.chat_space_name`). A re-approval after edits updates the message already posted, as
  before. Approved descriptions never sent before this round are sent by the migration (upcoming
  events with a space). `publish_description()` stays as the same request by hand (no button).
- **The Comms stage track** (Events by stage) is now To write → In review → Approved · in the
  Chat space → pretix page → Advertised → Event happened → Report. "Published" (merged into
  Approved) and "ESN Activities uploaded" are gone: ESN Activities is the executive board's work
  and keeps its own page. **pretix is a stage of its own before the advertising** – a chore for
  every event, and the posts link to its page; the board warns "pretix page not set up yet" on a
  post of an event without it (a warning, not a refusal). *Advertised* = posted (or skipped on
  purpose) on every required advertising channel (Telegram, Instagram). Filters: To write, In
  review, pretix to set up, To advertise, Waiting for the event, Report missing, Done; "Needs
  Comms" = review, pretix, advertise, late. Row actions: Review, Tick pretix / Advertise (to the
  board, event highlighted), Remind OC. The header counts "x of y upcoming advertised" instead of
  ESN uploads.
- **Home's Comms queue:** "Approved – ready to publish" is gone; "pretix pages to set up" and
  "Upcoming events still to advertise" (this month and the three ahead) lead to the board.
- **A picture per event's message.** In a post of several events every event's message has its
  own "Add a picture" button (`publication_post_events.picture`, `set_post_event_picture()`,
  migration `20261103000200`); the heading message keeps the post's picture. A post of one event
  keeps one picture: the event's (setting it clears the post's own).
- **Default pictures (Pictures tab, next to the schedule).** Comms chooses once a picture per
  format (event series, e.g. Language Café) and per event type; an event's message without its own
  picture takes its format's, else its type's, and the preview marks it "Default picture". They
  live in the private bucket `advertising-pictures` (`library:<path>`) and are kept – unlike post
  uploads, which go once the post is out. Comms sets them (`set_default_picture()`); Events and
  executives see them. A demo reset on staging removes them with the formats.
- **A clearer picture button:** an outline button with an image icon ("Add a picture" / "Replace
  the picture") opens the file picker; choosing a file uploads and saves at once.
- **Event colours on the board:** every event gets a colour dot (by date, ten colours), shown on
  its list entry, on its date in the calendar and on every post that advertises it (a bundle
  shows one dot per event). Pointing at an event (list or calendar) highlights its posts, as a
  click did before. The legend explains it.

## 2026-11-03 (2) – Home, My events and Reimbursements apart

- **Home is "what needs me now".** One "Waiting for you" list holds everything the member has to
  do, each thing once: an event happening now (with the attendance button), an event's next step
  when it is overdue, due within a week or has no date (hand-ins, decisions), an open volunteer
  form, missing payout details (only without saved profile details), paper receipts whose event
  step does not already say so, and open slots as one offer. Later deadlines wait on My events.
  Empty, it says "Nothing waiting for you ✓". Below: the member's next three events not already
  waiting, and Coming up in MESA; team queues for team members. The planning timeline left Home
  (the cycle dates are on the Calendar; the open form and due descriptions are waiting items).
- **My events is everything about the member's own events,** by what is to do: Today, To do
  (coming up, the step is theirs), Coming up (waiting on others or all set), To finish (past, the
  hand-in is theirs), Done (folded). Home and My events load the events the same way
  (`lib/myEventsLoad.ts`) and show the same card (`components/MyEventCard.tsx`). Status badges
  only for under-staffed, cancelled and dropped – the next step says the rest.
- **My events holds only the events** – no reimbursements summary, no volunteer form card; the
  form has Volunteer (and Home while it is open).
- **Navigation order:** the member’s own things first – Home, My events, Reimbursements, Volunteer
  (while a form is open) – then the pages to browse: Ideas, Calendar, Leaderboard.
- **Attendance of Tuesday Talks and internal events** (migration `20261103000300`): members cannot
  check in from home. HR or the Vice President opens "Show the check-in code" (`/checkin-screen/[id]`,
  for the laptop or projector): a QR code and four digits that change every 20 seconds, derived
  from a server key (`private.checkin_secret`, HMAC of the meeting and the 20-second window) – nothing
  per meeting is stored or shown to members. Scanning opens `/checkin/[id]?t=…` (the login comes
  back there); the token is accepted for three minutes (time to sign in), the typed digits for 40
  seconds and five wrong tries per member and meeting. Checking in is open from 30 minutes before
  to 30 minutes after the meeting (two hours without an end) and until HR closes the list. HR adds
  anyone ("phone died") and takes check-ins back at any time, also after closing; a taken-back
  check-in is kept with who and when, and that member cannot check in again. A member reads only
  their own check-ins; HR, the VP and the executive board read all. Written only through the
  functions (`check_in_internal`, `mark_internal_attendance`, `close_internal_attendance`).
- **Activity** (`/team/internal/activity`, linked from Internal planning; HR, VP, executive board):
  per member and semester OC and helper of ESN events (as on the leaderboard), office hours staffed,
  Tuesday Talks and other internal meetings attended – what took place and was not cancelled
  (`member_activity()`); every member with a profile is listed, sortable, searchable, as CSV.
- **Office hours are duties, not a page.** HR assigns them, so an office hour only matters to the
  people on duty: a member’s duties (OC or helper at an office hour or Stammtisch, six weeks back
  to ten ahead) are cards in My events and rows on Home, with the step from the time and the
  office hour’s cash box (count before opening; count and sign off at the end; the OC signs off an
  open box afterwards under To finish). The overview page and its navigation item are gone –
  all office hours are on the Calendar, who is on duty in Internal planning, the boxes under
  Finance; `/office-hours` redirects to the Calendar’s internal events, the office hour’s own
  page stays (back link: My events). Coming up in MESA leaves the member’s own duties out.
- **Calendar subscription** is a button in the Calendar’s top row that opens a small panel, instead
  of a card under the month.
- **Folded until needed:** forms used now and then no longer fill their page every visit –
  Ideas' propose form (unfolded while the member has no ideas, from a #propose link or "Propose
  this again"), the ledger's "Book income or spending", the Treasurer's rules editor, and
  Internal planning's "Repeat over …" and "Defaults per kind" (`components/Fold.tsx`).
- **Reimbursements have their own page** (`/me/reimbursements`) and their own item in the main
  navigation (My events is active on `/me` only): claims follow the money, not
  the events, and outlive them by weeks. The payout details moved onto it (`/me/payout`
  redirects); a claim shows the per-claim form only while it has no details at all. Paid and
  rejected claims are folded into one line. The profile menu keeps only Sign out.
- **A claim in three lines:** what it was for, the amount that counts (expected → approved →
  paid, with the receipt amount when it differs), and one status line ("Paper receipt received
  3 Nov – Finance checks it next") with four progress dots.
- **The hand-in tab is its to-do list.** The status card and the sections below it were the
  same steps twice, with both big forms always open. Now each step is one row (✓ / To do / Later,
  or “OC” for a helper looking at the OC’s steps) that unfolds to where it is done; done steps stay
  folded (photos keep “Open folder” in the row), the viewer’s first open step starts unfolded, and
  a link into a step (#register-receipt, #your-receipts, #event-report …) unfolds it. Folds keep
  the member’s choice across the refresh after saving. Receipts: the member’s claims first, the
  form behind “Register a receipt” (open while there are none), the Beleg rule as one line.
- **The planning timeline keeps its steps in order.** A form opened or closed before the ideas
  day used to leave "Ideas due" as the next step after ticked later steps. Now a later passed
  step passes the earlier ones, and what the cycle did wins over the standard dates.

## 2026-11-03 (3) – A fairer allocation

- **Why:** the allocation filled each event on its own. Marking everything "top choice" won
  everywhere, ties went to whoever clicked first when the form opened, nobody had a limit, and
  overlapping events were only reported. A keen member could get five events while others who
  signed up got none.
- **Five levels** instead of three: top choice, keen, happy to, could do, if needed (stored as
  1–5, 1 = best; old answers mapped 2 → 3, 3 → 5).
- **Limits per volunteer:** "How many of these events can you do?" (1–5 or no limit, required
  once an event is picked) and "How many of them as OC, at most?" (preselected 1). Stored on
  `volunteer_responses` (`max_events`, `max_oc`, null = no limit; answers from before have none).
  Both questions are always shown, not only after the first pick, so nobody misses them.
- **Proposer events:** when the idea's proposer OCs it (`events.proposed_by`), the form shows
  "OC: <name> (proposed the idea)" instead of the OC question; the proposer sees "You are the OC"
  and no questions for it, and a "Your idea" badge marks their ideas (also those they do not OC).
  `submit_volunteer_form()` refuses OC answers for such events and the proposer as helper.
- **The algorithm** (`lib/allocation.ts`): 0. proposers; 1. OCs, the event with the fewest
  candidates first, preferring people without an OC role; 2. helpers in rounds (round n: nobody
  gets more than n events, an OC already has one), the event with the fewest candidates per open
  slot first. Hard rules: limits, no overlapping events (a proposer's two overlapping ideas: the
  later one is reported and needs an OC from the Events team). Score: half the rank (1–5 points
  / 3), half the rank relative to the person's own answers (points / their mean, at most 2 –
  padding the form with "if needed" does not make a top choice unbeatable); +0.5 if they signed
  up last month and got nothing; −0.1 per event in the three months before (at most 5); +0.3 for
  experience as OC, and as helper while the team has nobody experienced.
- **Ties by lottery, not submission time:** a hash of the cycle id and the person – the same
  roster on every re-run, no reason to race the form at 09:00. The submission time is still
  stored and shown.
- **History** comes from `allocation_history(cycle)` (Events and executives only).
- **The run's summary** adds top choices met, volunteers without an event and proposer clashes;
  the roster board shows each person's maximum and flags anyone over it.
- **Explained under the form** in seven short points (`HowItWorks` in `VolunteerForm.tsx`) –
  keep it in step with `lib/allocation.ts`.

## 2026-11-04 – Partners on ideas, several OCs per event

- **Several OCs:** ideas and events have "OCs needed" (`ocs_needed`, 1–10, default 1) next to
  helpers needed. The one-OC-per-event index is gone. Staffing counts OCs like helpers: no OC →
  under-staffed; fewer OCs or helpers than needed → under-staffed unless the OC decided to run it
  (`refresh_staffing`, `confirm_allocation`, `reopen_event`); `open_slots()` offers an OC slot
  while OCs are below `ocs_needed`.
- **Partners on ideas** (`idea_partners`): the proposer names up to five members, each as co-OC
  or helper – in the propose form or later on their open idea. **They confirm first** (asked by
  the user): "Asked to join" on Ideas and a row in Home's "Waiting for you"; yes / no / step back
  until the month is allocated. Changing partners keeps the answers of the unchanged ones; a new
  role asks again. Only the proposer (or Events) names partners, only the partner answers
  (`set_idea_partners`, `respond_idea_partner`, definer functions; RLS: teams, the proposer and
  the partner read them). The two read policies use definer helpers (`is_idea_proposer`,
  `is_idea_partner`): policies that query each other's tables recurse.
- **Accepting an idea** sets the event's OCs needed to at least the proposer (if they OC) plus
  the co-OCs not declined.
- **Fixed people:** `event_fixed_people(cycle)` – the proposer who OCs the event and the partners
  who said yes. The allocation places them first (`fixed` on `AllocationEvent`, replacing
  `defaultOcId`; source `proposer`), the form shows them ("OC: Léa (proposed the idea)", "With
  …", "Helping already: …") and asks them nothing for that event; `submit_volunteer_form()`
  refuses OC answers once they fill the OC slots and any answer from them.
- **Roster board:** "OCs 1/2" and "Short of OCs". Making someone OC on a full OC team moves the
  OC who has been on it longest to helper – with one OC, the previous OC, as before.
- **Chat:** mentions, reminders and direct messages go to every OC; the space description lists
  all OC names. The attendance list names every OC who may sign off.


## 2026-11-04 – Calendar redesign (month grid, day list, phones)

- **One set of entries, two layouts.** The page builds one list of entries (ESN events, internal
  events, next month's cycle deadlines) and shows it as a month grid (`MonthGrid.tsx`) or a day
  list (`DayList.tsx`, `?view=list`). On phones (below `md`) both views are the day list under a
  mini month (`MiniMonth.tsx`); the Month/List switch is hidden there. Grouping, folding, week
  labels and venues are pure (`lib/calendarView.ts`).
- **One colour per category** (`lib/calendarStyle.ts`): a left bar in the grid and the list, a dot
  in the mini month. Deadlines are red with a clock (they were dashed amber, like a Stammtisch).
- **Grid:** visible month title (the month select styled as a heading, `MonthSelector title`),
  a Today button, today as a filled day number; past days grey without fading their text; the
  neighbouring months' dates in the first and last weeks; titles wrap to two lines; the viewer's
  part and open slots are icons (with the text for screen readers and on hover) instead of badges;
  more than three events → two and "+N more", which opens the list at that day.
- **List:** days are headings (sticky), weeks are labelled, time in its own column; the type only
  when it adds something ("Standard" and labels the title repeats are dropped); "You" and "Needs"
  are separate columns ("You: OC / helper / signed up" alike for ESN and internal events);
  "Completed" is dropped (past rows are grey), cancelled rows are struck through; the venue (up to
  the first comma) instead of the full address, which shows on hover; deadlines are rows on their
  day.
- **Today first:** in the current month the days before today fold into "Show 1–3 Nov · 6 earlier
  events"; today always has a heading ("Nothing planned today" when empty). `#day-YYYY-MM-DD`
  links (Today, "+N more", mini-month taps) open the fold when needed (`reveal.ts`).
- **"Mine" filter** (`?show=mine`): only what the member is OC, helper or signed up for.
- **Office hours are ESN events** (asked by the user): the "ESN events" filter shows them, the
  "Internal" one doesn't, and old `/office-hours` links open "ESN events". They keep their own
  grey colour, next to ESN events in the legend. (They are still stored as an internal kind.)
  Home's "Coming up in MESA" leaves them out too (a member's own office-hour duties stay in My
  events and "Waiting for you").
- **Phones:** Subscribe moves under the list (left-aligned so its panel fits the screen).

## 2026-11-07 – "No photos taken": photos are not a must for the hand-in

- **Why:** photos counted only with a file in the Drive folder or the OC's tick "Photos are
  uploaded", and the OC was reminded until then. When nobody took pictures there is nothing to
  upload, so the step could never be done honestly.
- **"Nobody took photos?"** under the photo folder on the hand-in tab, for the OC, the helpers
  and the Events team, once the event has started. A reason is optional (up to 300 characters).
  It closes the photo step like photos would (`private.photos_in()` / `photosIn()`), so the
  checklist, the next step, the cycle's hand-in and the automatic hand-in reminders all treat it
  as done. Stored on `event_photo_folders` (`no_photos_at`, `no_photos_by`, `no_photos_reason`)
  through `declare_no_photos(event, declared, reason)`; logged with the reason.
- **Shown as said:** the hand-in row reads "No photos taken"; the box names who said it, when, and
  why, for everyone who sees the hand-in. "We did take photos – undo" takes it back (same people).
  The "Photos are uploaded" tick is hidden while it is set, and the option is not offered once the
  folder holds files (photos found later count as photos).

## 2026-11-07 – More teams in every event's Chat space

- **Invited roles:** Events, Comms, Finance (incl. the Treasurer, as everywhere), the executive
  board (`executive`, the whole board group – there is no separate President role) and the Vice
  President, from `role_members` (`CHAT_SPACE_ROLES` in `lib/roles.ts`, `chat_space_roster()`).
  HR, newbies and IT are not invited. Joining or leaving one of these roles re-syncs every
  upcoming space; the migration re-synced the upcoming spaces that already existed.

## 2026-11-09 – Comms: category pictures, advertising a month ahead, aligned tracks

- **Default pictures per category** (hike, pub, city tour …) on the Pictures tab, besides format
  and type. An event's message without its own picture takes its **format's, else its category's,
  else its type's** (`defaultPictureOf()` in `lib/publishingLoad.ts`; `advertising_pictures.category_id`,
  `set_default_picture(format, type, picture, category)`). The tab lists category, format, type.
- **Picture cards** keep the name to two lines (full name on hover) and the note to one, so the
  pictures in a row line up however long a format's name is.
- **Drafts may be advertised once they are at most six weeks away** (`DRAFT_AHEAD_DAYS`,
  `advertisable()`, `private.check_post_event`). Why: a cycle's events stay drafts until its
  volunteer form opens (around the 10th of the month before), so an event early next month could
  not be advertised a month ahead. They show on the board with a "draft" badge and the warning
  "still a draft – the date may change"; they are not counted as "to plan" (Home, the board's
  "still to plan" line, the month's "to plan" mark). Drafts further out stay off the board.
- **Cancelled events are never posted to Telegram**: the job refuses a post with a cancelled or
  dropped event (it did not check the event's status before), and the board warns
  "cancelled – skip this post".
- **Long titles on the board**: event and post chips in the calendar show two lines (the full
  title on hover); the list's cards wrap the title next to its badges.
- **Comms page stage track**: one column per stage, the same in every row – a bar plus a label
  with a fixed-width mark (✓ done, ● now, ○ to do) – instead of chips whose "✓ " prefix shifted
  every following stage. The channel chips sit in fixed columns too. "Approved · in the Chat
  space" is now "In the Chat space" (it fits its column).

## 2026-11-09 (2) – Comms content planning: the planning sheet in the app

Comms planned in a spreadsheet next to the app ("Planning WiSe26"): a task list (task, post /
story / reel / other, deadline, one or two people, status, caption and Canva link), a calendar per
month by content type (event stories, trip promos "sales date" → "sales NOW", office hours, big
events, posts, extras; a "This week 9–15" story every Sunday and the next month's calendar post at
the month's end), a post-ideas backlog and a list of reel ideas. What moved into the app:

- **Posts without an event**: a post may have no event when it has a title – the month's
  calendar, "This week", awareness, recaps, the survival guide. Not on Telegram (its messages are
  made from event descriptions). An event post may have a title too ("Sales NOW"); removing its
  last event keeps a titled post. "+ Post without event" on the board.
- **What, who, how far** on every post (`publication_posts.title`, `format` post / story / reel,
  `assignees` up to three Comms members, `progress` to do → in progress → ready, `caption` up to
  Instagram's 2,200 characters with a Copy button, `design_link`), edited in the post's dialog
  ("Content") through `update_post_content()`. It does not bump the post's version or take
  Telegram's confirmation back – none of it goes into a Telegram message. `comms_team()` lists who
  can be assigned. Chips on the calendar show the format (STORY / REEL), the progress and the
  people's initials; "Mine" on the board fades everyone else's posts.
- **Regular posts in one go** ("Regular posts" on the board, `regularPosts()`): a "This week"
  story every Sunday for the coming Monday–Sunday and the next month's calendar post two days
  before the month ends, on one channel (Instagram by default), from today on; ones already
  planned (same channel, day and title) are left alone.
- **Content list** tab (`/team/comms/content`): the sheet's task list – every post of the month
  with when, what, where (channel and format), who, status (changed in place), caption and design
  links; "Still to post", "Mine", "All"; overdue posts in red; "N without anyone yet". A row opens
  the post on the board (`?post=`).
- **Kept out (for now)**: the post-ideas and reel-ideas backlogs (inspiration links; fine in a
  shared sheet or an Instagram collection until undated posts exist), and tasks that are not posts
  (new logo, stickers, website text). A fixed promo series (save the date → sales now → reminder) was
  tried and dropped as too rigid; instead "Plan…" plans several posts of an event at once.

## 2026-11-09 (3) – Events vs. posts on the board, several posts per event, event cards

- **Events are labels, posts are cards.** On the calendar an event is a line of text (its dot,
  📅 time, title) with a mark per required channel (green ✓ posted, blue planned, red – still
  missing while it is ahead); posts are bordered cards with a shadow. A dashed line separates
  them in a day. "Events" and "Posts" in the header hide either.
- **Lead time on every post card**: "−3d", "−2w", "day of", red "+1d" after the event – counted
  to the post's next event (`leadOf()`); the full text on hover.
- **Clicking an event shows its campaign**: other posts fade, the days from its first post to the
  event are shaded, the event's day is outlined.
- **The first days of next month** finish the last week, greyed, with their events (not drop
  targets: posts there belong to next month's board).
- **"By event" view** next to the calendar: one row per event (past ones only with posts on the
  view), days from the month's first to the last listed event (at most 120); each post a marker
  on its day – square post / reel, round story, light planned, solid posted, dashed unconfirmed
  Telegram, pink Instagram, blue Telegram – a line from the first post to the event's 📅, "no
  posts" in red for upcoming events without any, a row for posts without an event. Drop a channel
  chip on a day column to plan, drag a marker to move the post; clicking an event fades the rest.
  The page loads the posts of the month and the months the list looks ahead for it.
- **Several posts per event at once**: "Plan…" holds rows (channel, format, day, time, optional
  title); "+ Another post" adds one a week later while that is before the event;
  `planEventPosts` plans them together. Adding the event to an existing post moved below.
- **Event cards in the list**: the event's colour as a stripe on the left (the same colour as
  its dot and posts), the title larger, "📅 date, time · in N days" (amber within a week), the
  description status as a coloured pill, the channel chips under "Channels · drag onto a day"
  (red dashed while a required one is missing, green once posted), pretix and Plan… in a footer.

## 2026-11-09 (4) – pretix pages apart from the advertising

- **Why:** setting up an event's pretix page is a chore Comms does once per event, not
  advertising – it sat on the schedule as a tick in every event's card.
- **"pretix pages" tab** (`/team/comms/pretix`, after "Events by stage"): the upcoming events the
  schedule lists (this month and the months ahead, drafts from six weeks on), "To set up" first,
  **due before the event's first post** (the posts link to it): red when that day has come or
  passed, amber within three days, "No post planned yet" otherwise. Each row: date, title, big /
  draft, how soon, the description's status (its title links to the description); a link field
  and **Mark set up**; once set up "✓ Set up by <name>, <day>", open, Undo, and a warning when the
  link is missing (the Telegram posts then have no "Sign up"). "Done" and "All" filters; a link
  naming an event (`?event=`) highlights it and shows it even when it is further ahead.
- **Elsewhere:** the schedule's event cards show only "pretix page ✓" or "pretix page not set
  up →" linking there; "Events by stage" says **Set up pretix** (to the tab, not the board);
  Home's "pretix pages to set up" leads to the tab.
- **Storage unchanged** (a published "pretix" post with the link, by and when), so the Telegram
  sign-up link, the stages, Home and the board's warnings read it as before.

## 2026-11-09 (5) – the advertisement schedule is one board (prototype)

- **Why:** the schedule had three ways to look at the same posts (the event list on the left, the
  month calendar, the "By event" rows). Comms plan per event, so the per-event rows are the one
  view; the calendar's job (seeing busy days) moved into a row of its own.
- **One board** (`/team/comms/schedule`, `Board.tsx`): a row per event, the days left to right,
  each post a marker on its day (square post / reel ringed, round story, light planned, solid
  posted, dashed unconfirmed Telegram, pink Instagram, blue Telegram, an amber dot for warnings,
  "+n" when a day holds more than fits), the event's day tinted with 📅, a line from its first
  post to it (to the edge, "→ 17 Jan", when the event is beyond the window). Weekends shaded,
  week lines, the month names on top. A **"Without an event"** row stays at the bottom; big events
  after the window (up to AHEAD_MONTHS) follow under "Later – big events advertised weeks ahead".
  The month calendar, the event list on the left, the channel chips and the view switch are gone.
- **Posts per day** row under the dates (1 light, 2 darker, 3 amber, 4+ red; the list on hover),
  counting what goes out on the chosen channel whatever the other filters; **Today** as a pill,
  the day circled and a line through every row.
- **Row labels** carry what the event cards showed: colour dot, category emoji, title, big /
  draft, 📅 date (amber within a week), a description dot, a mark per channel (✓ posted, ⏰
  planned, – missing; red with a ring when a required channel is missing for an upcoming
  non-draft event) and pretix (🎟✓ / 🎟– linking to the pretix pages). Phones show the title,
  date and a red "!" for "still needs posts". Clicking a label focuses the event (the other rows
  fade) and opens its **panel** – beside the board on wide screens, a sheet from the bottom on
  phones – with the date, description (link), each channel, pretix, every post of the event
  (also outside the window; click to open) and the campaign planner (several posts on several
  days, or "add it to a post").
- **Planning on the board:** click, tap or right-click a day on a row – or arrow keys (Shift for a
  week) and Enter on the focused board – for a popover at that cell (a bottom sheet on phones):
  the day (changeable) and its lead time, the posts already there (to open), then one or more
  posts (channel, format, time, optional title; "+ Another post" picks the next channel not used
  yet, a required missing one first). When the day already has a planned post with events on the
  chosen channel, a radio offers **"Add to the Telegram post at 10:00 (…)"** – `addToPost` – in
  place of a new post. On "Without an event" a title is required and Telegram is not offered.
  New posts of an event go through `planEventPosts`, bundles through `addToPost`.
- **Moving:** drag a planned marker sideways; the day comes from the drag distance (no drop
  targets), the column it would land on is shaded and the overlay says "→ Wed 25 Nov (+2 d)".
  Clicking a marker opens the post dialog as before (Telegram preview / confirm, content,
  warnings, lead times per event).
- **Not built: bundling by dragging a marker onto another row's marker.** It would have to merge
  two posts (which caption, assignees, pictures, Telegram confirmation win?) or delete one; the
  popover's "Add to the … post" does the same thing explicitly and works on phones and by
  keyboard.
- **Filters** above the board: search (titles), channel, status (planned / not confirmed / posted
  / skipped), category (the ones on the board), Needs posts (with its count), Big events, Mine,
  Past events (by default a past event only shows while it has posts in view), Clear. Post filters
  hide markers, event filters hide rows; the focused event always stays. On phones the filters
  fold behind one button.
- **The window** replaces the months: from this week's Monday for eight weeks, ← → by four weeks,
  "This week", "Jump to…" a month (`?from=YYYY-MM-DD`, snapped to a Monday; `?month=YYYY-MM` still
  works – this month opens on this week, another on the week of its 1st). A link with `?post=` or
  `?event=` (content list, Comms page) moves the window to show the post, or the event from its
  first post (or three weeks before it), unless `?from` says otherwise. The page loads events and
  posts from three months back (the coverage marks look at every post) and hands the board the
  window's posts plus every post of a listed event.
- **Regular posts** asks for the month now (this month and the next two), since the window is no
  longer a month.
- Realtime refresh and presence, drafts, warnings and the Telegram dialog are unchanged. No
  migration. Prototype: no unit or e2e tests were added or updated (the e2e specs of the old
  calendar, chips and tray will fail until rewritten).

## 2026-11-09 (6) – The board: no event colours, clearer event labels, posted together

- **No event colours.** They were needed to match calendar chips to their events; on the board a
  post sits on its event's row, so the dots and coloured campaign lines are gone (a grey line
  from the first post to the event stays).
- **Event labels** (left column, 17rem): a date tile (month, day, weekday; amber within a week,
  grey once past), the title with big / draft, then category emoji and "in N d"; at the bottom
  right one row of marks – 📝 description (✓ approved, … in review, – missing), each channel,
  🎟 pretix. A red edge on the left while an upcoming event still misses a required channel;
  the focused event's edge is purple.
- **Posted together**: a post of several events gets a line in its channel's colour through its
  markers on their rows (dots on each row, "+n" when some of its events have no row in view), a
  small number on each marker (how many events), and hovering or focusing one marker lights up
  all of them.
- **Rough edges fixed**: markers 14 px in a 24×20 px target; the event panel slides over the
  board on wide screens instead of taking a column; the filters (not the search) are remembered
  on the device (saved when changed).

## 2026-11-09 (7) – Board polish: header, marks, "Without an event" first

- **Header**: month names are blocks whose name sticks next to the event column, so they stay
  readable when the board scrolls sideways (they slid under it); "Today" is written in today's
  own day cell instead of a pill that was cut off at the board's left edge.
- **The "Later – big events" divider** has its own background above the today line (the line
  showed through it).
- **An event's marks** follow "in N d" on its second line, in the order the work is done –
  description, pretix, Telegram, Instagram – as small icons: green done, light green planned (a
  channel), red still missing, grey no longer relevant; the words in the tooltip and for screen
  readers. The pretix mark is no longer a link (it sat inside the row's button); the event's
  panel has pretix.
- **"Without an event"** is the first row.

## 2026-11-09 (8) – Demo data for the Comms pages

- **The seed shows the content planning**: titles, post / story / reel, who makes a post, how far
  it is, captions and Canva links on its posts; posts without an event (the month's "This week"
  stories and next month's calendar with the same titles "Regular posts" gives, last month's
  recap); next month's trip (Prague) with a whole campaign (save the date, sales open, sales
  now, Telegram, last chance); an Instagram story bundling two of next month's events; pretix
  ticked for three upcoming events, the rest left for the pretix tab. Planned posts never land
  before now (they would show overdue).
- **Re-runs**: the demo Comms team's posts without an event are removed with the rest (they are
  not found through events), and so are blacklist entries of demo members – one added by hand on
  staging stopped the seed ("Aisha Bello is on the blacklist").

## 2026-11-10 – "Big" is the Events team's mark; board marks, post popups, mock pictures

- **"Big" is no longer the event's type.** It was derived from the type (special, day trip,
  weekend trip), and the type starts as the proposer's suggestion on the idea – so in effect the
  OC decided what Comms advertises weeks ahead. Now `events.big` is a mark of its own
  (migration `20261110000100_big_events`): the Events team switches it on the month's schedule
  ("Big" / "Mark big" on each row, also after the schedule is fixed; `setEventBig`), a trigger
  lets nobody else change it. **Default**: a new event is big when it is a special event or a
  weekend trip – a day trip is not, unless the Events team says so (existing events were set the
  same way). When the type is changed and nobody decided about "big" (it still is what the old
  type gave), it follows the new type; a mark set by hand stays. The board's early rows, the
  "Big events" filter, the labels on the board, the event panel and the pretix tab read the mark.
- **Events by stage: no pretix chip.** pretix has its own stage in the track, so it is gone from
  the chips at the foot of a row and from "Not yet on"; "n/m channels planned" counts the
  advertising channels only.
- **Board, an event's marks**: they sit at the right edge of the label, so each icon is in the
  same column in every row (they used to follow "in 3 d" / "tomorrow" / "past" and so jumped
  from row to row). **Colours**: done is filled green, planned a blue outline on white, missing
  red, not needed grey – fill and hue both differ (planned was a lighter green, hard to tell
  from done). The legend names all four; the event panel uses the same icons for description,
  pretix and each channel.
- **Planning a post (the popover on a day, the campaign planner in the event panel)**: the
  channel and the format are buttons (each channel with its icon and colour; post / story / reel
  with the shape it has on the board) instead of two unlabelled dropdowns, every field has a
  label, Telegram says what it posts ("a message made from the event's description"), and the
  day and the button are in a foot that stays in view. Several posts are numbered cards.
- **A post's dialog** (`PostDialog.tsx`) was one narrow column: the content form, a preview that
  scrolled inside the scrolling dialog, and the actions as text links at the very end. Now: a
  header (channel, title or events, when, state), two columns – left what it advertises (order,
  remove), title, format, who makes it, how far it is; right the thing that goes out (the
  Telegram messages as bubbles with their pictures, or the Instagram caption and design link) –
  and a foot that stays in view: Change day / Skip / Delete on the left, the next step as the
  one filled button on the right (Confirm, Mark posted). Format, who and progress save at once;
  the texts with "Save changes". Telegram posts no longer show a caption and a format they do
  not use. One column on phones.
- **Mock default pictures in the demo data** (`lib/staging/pictures.ts`): the Pictures tab and
  the Telegram previews had nothing to show on staging. The seed draws a labelled placeholder
  (a coloured card with the name in pixel letters; a PNG written by hand, no image library, so
  it also runs from "Reset demo data") for every event type, every category and every second
  format – the formats left out show the empty slot and the fallback to the category's picture.
  Slots that already have a picture are left alone; the mock ones go with `--remove`.
- **pretix tab: the event a link named stays in view.** Ticked under "To set up", an event left
  the list at once – no "Set up by", no link to open, no Undo – and a link to an event already
  set up (from the board's panel) showed a list without it. The event named by `?event=` is now
  listed first whatever the filter.
- **Tests brought up to date**: `tests/e2e/schedule.spec.ts` still described the calendar and
  tray the board replaced on 2026-11-09 (5); it now drives the board (a day on a row, the event
  panel, a bundle from the popover, the post dialog) and the Events team's mark. The Telegram
  expectations in `tests/db/publishing.test.ts`, `tests/db/advertising.test.ts` and
  `monthly-cycle.spec.ts` follow description layout B (2026-11-08: titles in capitals, "are you
  ready"). Tests whose posts must go out as text set the event types' default pictures aside
  and put them back (`setAsideTypePictures()`), since the demo data now has mock ones.

## 2026-11-11 – Finance: PayPal links, imports, the queue, budget and tax

Finance asked for one place to run the organisation's money: what came in on PayPal and pretix
and what it was for, the plan for the semester, and everything the tax return needs.

- **PayPal links with a reference** (`payment_links`, Finance → PayPal links). A link is
  `paypal.me/<name>/<amount>EUR` with a QR code and a reference `MESA-XXXXX` (five characters
  without 0/O/1/I). PayPal.me cannot carry a note, so every QR card, sign and full-screen view asks
  the payer to write the reference into the PayPal note. Links belong to an event, an office hour
  (ESNcard member/external at the current prices, "drinks"), or nothing (merch). "Create ESNcard
  links" makes them for every office hour of a period; presets are unique per event, so the
  button can be pressed again. The office hour's and the event's cash page show their links to
  the staff on duty.
- **PayPal import** (Finance → Import, with a step-by-step guide). The activity download (CSV,
  English or German, comma/semicolon, day- or month-first dates) is read in the browser, shown as
  a preview, and sent in chunks of 250; transactions already imported are skipped by their
  transaction code. Only completed euro payments are imported (pending ones come completed in a
  later download). Matching runs in batches of 120 (`lib/payments/runMatch.ts`) so a year of
  history never hits a request timeout: PayPal's own lines (withdrawals, bank top-ups, holds) are
  ignored; a reference books the payment to the link's event and category; a pretix order code of
  a linked event books it as ticket revenue; anything else waits in **To label**, with a
  suggestion when one exists (a link of the same amount from a week before to three days after its
  event, or the category of the payer's earlier payments). Nothing is booked on amount alone.
- **Booking** goes through `book_payment()`: the gross amount as income or spending (category,
  event or internal event) and the PayPal fee as its own "Bank and payment fees" line, both tied to
  the payment. A trigger keeps amount, direction and date of those lines; they leave the ledger
  only by unbooking the payment. Direct updates of a payment may only touch its suggestion.
- **pretix**: Comms must paste the pretix link when ticking a page off now (the button stays
  disabled without it); its event slug (`https://pretix.eu/<organizer>/<slug>/`) goes on
  `events.pretix_slug`, unique. Orders come from the "Order data" CSV (organizer-wide with the
  event column, or one event chosen on upload) or the REST API (`PRETIX_ORGANIZER`,
  `PRETIX_API_TOKEN`). Orders paid with PayPal are booked through the PayPal import; orders paid
  otherwise are booked per event and provider with one click. Finance links pretix events that no
  event claims yet.
- **Budget** (Finance → Budget): plan lines per semester and category, optionally per event;
  claims count as event costs. With the bank balance Finance notes from each statement, the PayPal
  balance of the last import and the cash boxes, the page shows what is available now and what
  is expected at the semester's end.
- **Reports & tax** (Finance → Reports & tax), one calendar year: the EÜR split into the four
  spheres of a non-profit (ideeller Bereich, Vermögensverwaltung, Zweckbetrieb, wirtschaftlicher
  Geschäftsbetrieb – each category has one, editable; claims count as Zweckbetrieb), the
  commercial income against the § 64 (3) AO limit (€ 50,000 from 2025), a checklist before closing
  the year, and CSV downloads (journal, EÜR, PayPal, events) with semicolons and decimal commas.
  The page says it sorts numbers and is no tax advice; the sphere defaults are a starting point
  for the tax adviser.
- **Finance pages redesigned**: an Overview first (what waits, income/spending/result, money
  available, income and spending per month, the running result, largest categories, budget),
  then To label, Import, PayPal links, Ledger (now with filters: direction, category, source,
  receipt missing, search; a calendar year from the reports), Budget, Claims (moved to
  `/team/finance/claims`), Cash boxes, Reports & tax. Charts are plain SVG sized to their box,
  with a legend, hover tooltips and a table view; income blue, spending orange (validated pair).
- The demo data has links, one PayPal import (booked, ignored, a suggestion, two to label), a
  plan and a bank balance; "Reset demo data" wipes the new tables.


## 2026-11-11 (2) – The OC makes the QR codes; the cash box one step at a time

- **QR codes on the spot** (`create_payment_link_here()`, `components/finance/PaymentLinksPanel.tsx`).
  Finance no longer has to prepare every link: the OC and helpers (and Events / the internal
  planners, and Finance) make them on the event's cash page or the office hour's page – they pick
  what they sell (office hours: ESNcard member, ESNcard, drinks and snacks, something else;
  events: drinks and snacks, ticket, something else), give it a name and set the amount (empty:
  the payer enters it). The reference is made in the database; the category follows from what is
  sold (cash box takings, event revenue, ESNcard sales, other income), so the import books it
  without Finance. ESNcards stay one link per card and office hour, at the current price unless
  the OC gives another; making it again updates the amount. The people on duty switch links off
  and on; deleting stays with Finance. Finance only sets the PayPal.me name once.
- **The cash box in steps** (`components/CashBox.tsx`). It showed the start and the end count,
  the cards and the sign-off all at once. Now one screen per step: 1 count the box at the start
  and confirm (only that form); 2 running – the ESNcard counters, the cash that should be in the
  box now, the PayPal QR codes and the note, with "End and count the box"; 3 count the box at the
  end (with "Back – still selling"); 4 the summary (start, end, takings, cards, difference) with
  the OC's sign-off; then the signed-off summary with Finance's actions. Counts can be corrected
  from the running and the summary screen until the sign-off. No database change: the step
  follows from the counts saved.
- **MESA's PayPal account is the default**: the migration sets the PayPal.me name to `mesamunich`
  (account name "ESN MESA e.V.") unless Finance set one already; the demo data uses it too.
  Finance can type it as `@mesamunich`, `paypal.me/mesamunich` or the whole link.

## 2026-12-13 – Appreciation foundation

The database and privacy layer of `docs/appreciation/01-appreciation-features-spec.md` (Sugar
Board, participant feedback, Semester Quilt / Constellation, Wrapped, show mode) and the public
site's views (`docs/website/02-public-website-design.md`). Migrations `20261213000100`–`000600`;
rollback `supabase/rollback/20261213_appreciation.down.sql`. UI comes separately.

- **Feature flag `appreciation`** (`app_settings`, default off; `lib/features.ts`,
  `FEATURE_APPRECIATION=true|false` overrides it per deployment). Anyone may ask
  `public.feature_enabled('appreciation')` (only that key). Off: no notes, Quilt or organiser
  names on the site, no public show mode, the feedback RPCs refuse; members' functions still
  answer (the UI hides them). The staging seed switches it on.
- **Everything through functions.** `sugar_notes`, `sugar_reactions`, `sugar_reports`,
  `sugar_seen`, `event_feedback`, `feedback_throttle` have RLS on, no policies and no grants
  (RLS matrix: nobody, every operation). The three stats views are `security_invoker` and for
  the service role only. Each RPC builds its answer with `private.sugar_view()` (notes) or
  `private.contributors()` (people), the only places that decide what is shown.
- **Anonymous means anonymous.** The author of an anonymous note is in no response except
  Board/HR's admin queue of a *reported* note (`sugar_admin_queue`, `revealed_author_*`). The
  author sees only `is_mine` and may delete it for 24 h. Public + anonymous notes wait for the
  recipient (`pending`); private notes are never pending.
- **Teams are roles.** A team board is an `app_role`: executive = Board, events, comms,
  finance (Treasurer counts as Finance), hr, admin = IT team, vice_president. Newbie and
  treasurer are no recipients. A team note is private to all current holders of the role.
- **Rate limits** count the author's notes of the last 24 h (10) and per recipient (3); a
  deleted note frees its slot. Errors `MS429` / `MS430` carry a friendly message.
- **Drawings** are stored only in one canonical SVG form (`lib/sugar/svg.ts` rebuilds every
  drawing from path data and the five palette colours; `private.is_canonical_svg()` enforces
  the same grammar as a check constraint, so a member calling the RPC directly cannot store
  markup). ≤ 300 paths, ≤ 100 KB.
- **Public names need the visibility step.** A name appears on a public surface (the site,
  public show mode) only if the setting is Public
  *and* `onboarding_completed_at` is set: nobody is named publicly before they have seen the
  choice. Inside the app, "Members only" and "Public" are named, "Not at all" is an unnamed
  dot on the Quilt and absent from the Constellation. Changes apply at once (nothing cached).
- **Screens.** A note shows on screens / the site only if *every* recipient's screens setting
  allows the audience; an author who is not Public there becomes "A member", an author who chose
  "Not at all" keeps their notes off screens entirely.
- **Participant thank-yous** become one note per chosen OC member (all active OCs if none
  chosen) sharing a `batch_id`; screens show the batch once, "→ OC". Public ones wait for an
  OC's (or Board/HR's) approval, which decides the whole batch. Participants are never
  anonymous; they sign with a chosen name or "A participant".
- **Feedback writes go through the server.** `feedback_event_names`, `feedback_claim` and
  `feedback_submit` are service-role only and called by `/api/feedback`, which adds a daily
  HMAC of the IP (`FEEDBACK_IP_SECRET`, else the service key) – an anon caller could otherwise
  forge the IP bucket of the rate limits. `feedback_open_events` / `feedback_recent_events`
  are anon-callable (no names but OC first names). A rating's link to the check-in goes after the
  semester (`feedback_anonymise()`, daily cron); averages show from 3 verified responses.
- **Names-picking exposure (accepted).** An unrecognised browser may pick its name from an
  event of the last 7 days: typing ≥ 2 letters of a first name returns up to 10 "First L."
  labels. Someone at the venue could so learn first names and initials of fellow attendees.
  Bounded by 30 lookups per hour per IP and per browser key, no last names, no ids before
  the claim; claiming a row another browser holds only gives an *unverified* rating.
- **The public-event rule** (`private.is_site_event()`): a platform event (not internal, not an
  office hour, not archive history), not `public_hidden` (Events team's escape hatch; OCs cannot
  set it), confirmed / understaffed / completed / cancelled, with an approved or published
  description. Organisers on the site are OC first names under the naming rule above.
- **Slugs.** `events.slug` = title + Berlin date ("pub-quiz-2026-12-04", "-2" on a clash), set
  by a trigger, renewed on a title/date change only until the description is approved, so links
  stay. Only the Events team changes it. The new column made the local variable `slug` of `set_pretix_ready()`
  ambiguous; the migration re-creates that function with the variable renamed (no other change).
  `events.slug` defaults to `''` ("make one") so inserts need not give one.
- **Category families** (`event_categories.family`): party = Party & Nightlife; trip = Trips &
  Excursions, Hiking & Outdoors; culture = Museums & Culture, City tours & Visits, Festivals &
  Traditions, Creative workshops, Movies & Watch parties, Karaoke & Music; sport = Sports, Dance &
  Yoga; social = everything else (Language & Meet-ups, Social impact, Rally & Scavenger hunt, Food
  & Drinks, Games & Quiz, new categories). Colours in `lib/appreciation/colors.ts`.
- **Semesters** "2026-1" = summer (1 Apr – 30 Sep), "2026-2" = winter (1 Oct – 31 Mar), Berlin
  dates; week 1 is the Monday-based week holding the first day. SQL and `lib/appreciation/semester.ts`
  agree (unit tests). Wrapped opens two weeks before the end.
- **Site views** `site_events`, `site_notes`, `site_semester_stats`, `site_quilt` are not
  `security_invoker`; they belong to `appreciation_site` (no login, nothing but EXECUTE on four
  private row functions). Postgres checks EXECUTE on functions a view calls against the *caller*,
  so anon/authenticated also hold EXECUTE on those four functions – harmless: they cannot name
  them (no USAGE on `private`) and they return exactly what the views show.
  `cover_image_url` is always null (the picture buckets are private).
- **Known gap:** members can read each other's visibility columns through the existing
  `profiles` select policy (levels only, no content). Acceptable; a column grant would break
  the generic profile reads.

## 2026-12-13 – Public website

- **Part of the same deploy, chosen by Host.** `PUBLIC_SITE_HOSTS` lists the website's hostnames;
  `proxy.ts` asks the pure `routeRequest()` (`lib/site/hostRouting.ts`, unit-tested) first. On a
  public host only an allowlist of paths is rewritten to `/site/<page>`; everything else is a 404
  (no `/login`, no `/api`, no internal page), other methods than GET/HEAD a 405, and no Supabase
  session is touched. `/site/…` on the app host is a `noindex` preview (off in production unless
  `PUBLIC_SITE_PREVIEW=on`). Docs: `docs/website/DEPLOY.md`.
- **Two root layouts.** The internal app moved unchanged into the route group `app/(internal)/`;
  the website has its own root layout in `app/(public)/` that reads no request data, so its
  pages are static with ISR (600–900 s). New top-level app routes belong in `app/(internal)/`.
- **Own CSP for the website.** A nonce CSP makes every page dynamic, so the static pages get a
  policy with `script-src 'self' 'unsafe-inline'` and otherwise strict directives
  (`connect-src 'self'`, `frame-ancestors 'none'`, `form-action 'self'`, no third parties). Safe
  enough because nothing user-written is rendered as HTML (drawings are `data:` images) and the
  host has no cookies; reasoning in DEPLOY.md.
- **One data door.** Public pages read only through `lib/public-data/` (anon key, no cookies,
  fetch cached with tag `public-site`), only the `site_*` views, and return `[]` / `null` on
  errors. An ESLint `no-restricted-imports` block keeps `@supabase/ssr`, `next/headers`, the
  app's `lib/`, actions and components out of the website's folders.
- **Filters without JavaScript, still static.** `/events?family=…&free=1` is mapped by the proxy
  to 12 prebuilt pages (`/site/events-filter/<key>`, `noindex`, canonical `/events`).
- **OG images:** one stable default (`/site/og.png`, a route, because generated file names get a
  hash and a child's `openGraph` replaces the parent's file images) and one per event
  (`opengraph-image.tsx`, in the event's segment). next/og needs WOFF, so Lato's `.woff` files
  are traced into the build. Organiser names are on the page, never in metadata.
- **Visual identity:** ESN colours as given (orange `#F47B20`; the app's `globals.css` has
  `#F47920` – left as it is), one colour per section, white text only on Dark Blue or bold
  ≥ 19 px on magenta (black on magenta otherwise: 4.94 : 1 vs 4.25 : 1), Lato self-hosted with a
  one-line swap to Kelson Sans, the star once per page as a half cut by the viewport, turning on
  scroll (CSS scroll timeline, off with reduced motion).
- **Photo-led.** Every page leads with a photo: full-bleed hero (desaturated photo multiplied
  onto Dark Blue – the VIM overlay as CSS), photo banners on the inner pages, photo-first event
  cards (4:5) and event pages (4:5 / 16:9), the "Life at ESN MESA" bento gallery. Slots live in
  `content/site/photos.ts` (alt text required by the type and a test, consent note, credit, focal
  point); files go into `public/site/photos/`. Missing photos are flat ESN colour fields of the
  right shape (labelled "photo · file" in dev only). Event covers without a photo show the
  category colour with the **whole** star on a white disc: a mark, not the decorative cut star,
  so the "once per page" rule applies to the latter only. next/image serves AVIF/WebP with blur
  placeholders; only the LCP photo is preloaded; the optimiser accepts only the site's photo,
  partner and logo paths and the Supabase storage's public objects.
- **Content:** copy from the current site (`docs/website/content-inventory.md`), English as it
  is, Impressum / Datenschutz / Satzung verbatim in German; nothing invented – gaps are visible
  placeholders and `TODO(content)`. Mailboxes are written as `name[at]esnmesa.org`.
- **No analytics, no embeds** at launch (maps are links; the cookieless option is in DEPLOY.md).

## 2026-12-13 – Participant feedback (M2) and event covers

The participant side of the appreciation spec (milestone M2) and cover photos for the public
website. Migration `20261213002000_appreciation_feedback_covers` (additive; its header lists the
down steps).

- **Attendee key**: made at the first self check-in with `crypto.randomUUID()`, kept in
  localStorage *and* the first-party cookie `mesa_attendee_key` (SameSite=Lax, 400 days, Secure
  on https) and written again at every check-in, so the 400 days run from the last one. A key
  found in only one place is copied to the other. The kiosk never sends one; "Not you? Remove
  saved details" also forgets it (shared device). It is not tied to the "Save my details"
  consent – the spec asks for it on every check-in. Whether § 25(2) No. 2 TDDDG covers that is
  open point 15 for the board (alternative: keep the key only after "Save my details").
- **Notice versions**: the key line is a separate file (`legal/form-attendee-key.en.md`) shown
  only when the browser gets a key. `notice_version` moved to `2026-12-13`; sign-ins without the
  line (flag off, kiosk) keep recording `notice_version_without_key` (`2026-10-23`), so every
  row names exactly the text it was shown (`noticeVersion()` in `lib/legal.ts`).
- **Success screen**: with the flag on the heading is "You're checked in!" and the old "Thank
  you!" moves into the sentence below (the public-form e2e still finds it).
- **`/feedback` rendering**: the server reads the key from the cookie and loads the events
  (rated ones included, so "all caught up" can be told apart from "unrecognised"); a key only in
  localStorage is copied back to the cookie and the page re-rendered – the key goes in a URL
  (`GET /api/feedback?key=`) only when cookies are off. No key is made by just opening the page;
  only picking an event in the unrecognised flow makes one.
- **Unrecognised flow**: after `claim` → `linked` / `already_yours` the card saves without a
  participant id (the key's row); `unverified` sends the picked row with every save and says the
  rating is counted separately. The honeypot travels with every save from that flow.
- **Thanks**: "Whole OC" = an empty `thanksTo` (one note per OC, one batch); the form stays one
  send per card (a second send would make more notes – the database caps it at 3).
- **Event page**: a **Feedback** tab (OC and executives, flag on) rather than a section on the
  overview; the tab gets the dot when participant notes wait. Notes come from the new
  `sugar_event_pending(event)`: `sugar_pending_for_me()` leaves Board/HR out and
  `sugar_admin_queue()` the OC; the new RPC returns exactly what the viewer may approve
  (`private.sugar_can_approve`). Approve / decline use the existing sugar actions; the
  ActionButton's refresh updates the page (sugar.ts is unchanged).
- **Home hint** (owned by the Home agent): `loadParticipantNotesWaiting(supabase, eventIds)` in
  `lib/feedback/notes.ts` → `[{ eventId, eventTitle, waiting }]`, link to
  `/events/<id>/feedback#waiting`.
- **Covers**: a public bucket, objects `<event id>/<uuid>.<ext>` (a new name per upload, so
  caches never show an old photo). Storage policies and `set_event_cover()` use
  `public.may_edit_event_cover(name)` (active OC of the folder's event, Events, Comms). The
  column only changes through the function (trigger `events_guard_cover`), which checks the
  file exists and returns the replaced path for the action to remove. Not behind the
  `appreciation` flag – it belongs to the public website.
- **Cover URL**: the database does not know its own public address, so `site_events` returns
  the path `/storage/v1/object/public/event-covers/<path>`, and `safeImageUrl()` in
  `lib/public-data` resolves that one prefix against `NEXT_PUBLIC_SUPABASE_URL` – the absolute
  shape `next.config.ts` already allows (`remotePatterns`); no config change needed.
- **Face scale**: lucide faces (Frown, Annoyed, Meh, Smile, Laugh) labelled Not great → Amazing,
  a radiogroup with one tab stop; arrows wrap and choose, Home/End jump (`lib/feedback/faces.ts`).

## 2026-12-14 – Sugar notes (appreciation M1)

The members' UI for the Sugar Board (`docs/appreciation/01-appreciation-features-spec.md`, M1),
on the foundation's RPCs. No migrations. Everything is behind the `appreciation` flag: off, the
pages 404 (`/leaderboard` goes to `/`) and no nav item, card, pill or button is rendered.

- **Compose as a dialog on desktop: intercepting route.** `app/(internal)/(app)/@modal` with
  `(.)sugar/new` and `default.tsx`; `/sugar/new` stays a full page (phones, reloads, links).
  Next 16.4's strict route matching refuses a catch-all in the slot (it would have to match the
  pages outside the member layout too), so the slot has none and keeps its last page after a
  client-side link elsewhere – `ComposeModal` therefore renders only while the address is
  `/sugar/new`. The dialog is a native `<dialog>` (focus trap, Esc), full screen below 1024 px.
- **Mobile tab bar:** Home, My events, Calendar, Sugar, Menu – Sugar takes Ideas' place (Ideas is
  in Menu). Together sits behind a "Sugar | Together" switch on the sugar pages (phones) and is a
  normal nav item on desktop. The floating "Thank someone" is not shown on the boards, which have
  their own sticky button.
- **Ranking removed whatever the flag:** the nav item, `components/Leaderboard.tsx`,
  `lib/leaderboard.ts` and its unit test are deleted; `/leaderboard` redirects to `/together`
  (flag on) or `/`. The database function, its DB test and the data are untouched.
- **Reaction icons:** Heart, PartyPopper (clap – lucide has no clapping hands), Laugh, Sparkles.
  Cards show the heart and the reactions someone used; the rest are behind a "+".
- **Drawings:** the pad builds stroked quadratic-midpoint paths (perfect-freehand streamlining,
  `fill="none"`), so its output is canonical before it is sent. Boards rebuild a drawing as
  inline SVG paths only when `isCanonicalSugarSvg` accepts the stored string (then the strokes
  redraw with `stroke-dashoffset` when the card scrolls into view); anything else is an `<img>`
  of a `data:` URL.
- **Polish without libraries:** paper cards (4 tints, a fixed tilt of ±0.4–1.5° by position, a
  faint grain, a lift on hover), reaction pop and count tick, the send moment (a note flies to
  "Sugar", a burst in ESN colours), Latest sugar crossfade, skeletons and the empty-board
  illustration are CSS in `app/globals.css` plus small client components; only
  `perfect-freehand` (≈2 kB) was added. With `prefers-reduced-motion` everything that moves is
  off; the static tilt stays.
- **To do capped at 3** with "See all" in place (all rows stay in the page, hidden by CSS), only
  with the flag on.
- **Onboarding gate:** the member layout redirects to `/welcome?next=…` while
  `onboarding_completed_at` is null; `/welcome` is outside that layout, so it cannot loop, and
  `/login`, `/confidentiality`, `/api` are never gated. The layout reads the path from an
  `x-pathname` request header that `proxy.ts` now sets. `tests/e2e/global-setup.ts` marks the
  seeded test members as onboarded so the other specs are not redirected.
- **Member board header:** name and initials only – the viewer cannot read other members' roles
  (`role_members` is not exposed), so no team list there.
- **Help texts** are the spec's, with straight apostrophes.
- **Notifications:** in-app only (badge on Sugar, the Home pill); no email or chat message.

## 2026-12-14 – The attendee key: opt-in

**Decision:** the attendee key (participant feedback, M2) is stored on the participant's device only with their consent: an optional, unticked checkbox "Recognise me on the feedback page" at a self check-in, and "Remember this browser" on `/feedback`. It is not bundled with "Save my details", which has a different purpose. It stays ticked at later check-ins only where a key is already stored (an earlier yes); unticking or "Not you?" deletes it.

**Why:** § 25(1) TDDDG requires consent for storing anything on the end user's device unless § 25(2) No. 2 applies: the storage must be *strictly necessary* for a service the user *explicitly asked for*. At check-in the requested service is the sign-in, which works without the key; feedback is a later, separate service the participant has not asked for at that moment. Supervisory authorities read "strictly necessary" narrowly (DSK Orientierungshilfe Telemedien), so a silent key at check-in would not be covered. The key is pseudonymous personal data linked to a named sign-in, so its GDPR basis is the same consent (Art. 6(1)(a)); ratings, comments and notes stay on legitimate interest.

**Without consent:** `/feedback` still works for one visit: an unrecognised browser gets a key held in memory only (`visitKey()`), nothing is written to the device, and the participant picks the event and their name. Known limit: that visit's key is linked to the sign-in by `feedback_claim`, so changing the rating from the same browser on a later visit counts as unverified.

**Retention:** device – up to 400 days after the last opted-in check-in, or until withdrawn; server – `feedback_anonymise()` now also deletes the key from the sign-ins of earlier semesters' events once feedback is closed (migration `20261213004000_attendee_key_retention`). Past semesters' "about N different people" then counts sign-ins; acceptable, the public site shows the current semester.

**Texts:** `legal/form-attendee-key.en.md`, privacy section 3a (EN/DE) and `legal/DATA_PROTECTION.md` 2.2a / open point 15 updated. The notice version stays `2026-12-13` (not released yet).

## 2026-12-14 – Appreciation: Together (Quilt, Constellation, show mode, Wrapped)

M3/M4 of `docs/appreciation/01-appreciation-features-spec.md`, behind the `appreciation` flag
(every page 404s while it is off). Migration `20261213003000_appreciation_together_ui`.

- **Quilt columns have a fixed width** (64 px on phones, 76 px from `sm`) and scroll
  sideways: a semester has 26–27 weeks, which does not fit as flexible columns. The view
  starts at the current week; on phones it snaps per month.
- **Country flags are text codes** ("IT", with the name for screen readers): the app has no
  flag images or emoji convention, and emoji flags render as letters on Windows anyway.
- **`together_details()`** adds what `together_data()` lacks for the detail panel and the
  sky (end time, returning people, country codes) – members only, no names.
- **The Constellation stays SVG**, also above 80 stars: lines and stardust are one path per
  event, the camera moves a single transform from a ref in `requestAnimationFrame` (no React
  render per frame), names scale with a CSS variable. Canvas was not needed for 60 fps.
  Layout: d3-force with a seeded random source and seeded start positions, cached by
  ids + edges, so the same semester always looks the same.
- **Show mode keeps its last good data in memory**, not in a service worker: the app's CSP
  (`script-src` with `'strict-dynamic'`) does not allow registering one, and a reload needs
  the network anyway. Refreshed data starts with the next loop.
- **Public show links** are `/show?audience=public&…&exp=…&sig=…`, HMAC-SHA256 over the
  canonical settings and the expiry (24 hours), checked before any data is read; the data
  then comes with the anon key only (`show_data('public')`), even for a signed-in member.
  Repeated or extra parameters fail. Secret: `SHOW_LINK_SECRET`, else derived from the
  service role key, else (development only) a fixed key. Rotating it ends all links.
- **Members-only shows** need a session (login redirect) – they are not shareable links.
- **Wrapped image** is rendered by `next/og` on the server from `wrapped_me()` (own data
  only, `private, no-store`), with Lato from `@fontsource/lato` (woff). The share dialog says
  "Names are shown as each member has chosen right now."; nothing is stored or posted.
- **Notifications** run from one pg_cron job every 15 minutes
  (`send_appreciation_notifications()`), idempotent through the jobs' keys (no new
  tables): `chat.thank_nudge:<member>:<day>` (10:00–20:00 Berlin, the day after an event,
  one per member and day, never twice per event), `chat.sugar_digest:<member>:<day>`
  (Sundays from 18:00, counts only – never note text), `chat.wrapped_ready:<member>:<semester>`
  (from two weeks before the semester ends), `chat.participant_notes:<event>:<day>` (only
  when new participant notes came in since the last message). Members Chat cannot reach
  (403/404, Chat not configured) are recorded as `unreachable`, not retried.
- **Locally the cron job was unscheduled** after applying the migration
  (`select cron.unschedule('appreciation-notifications')`), so the shared database does not
  enqueue DMs for other branches' tests; deployments keep it.

## 2026-12-14 – Public website: light look, calendar, descriptions; Together leaves the app

From the user's feedback on the running site.

- **Together is a page of the public website only.** Order: numbers, Constellation, notes,
  Semester Quilt. The app keeps Sugar; `/together` is a 404 there and `/leaderboard` leads
  Home. `together_data()` and `together_details()` are not used any more and stay in the
  database.
- **Show mode is for executives**: "Present Together" on the Sugar page opens `/show/setup`
  (404 for others). Slides follow the page's order. Public links work as before.
- **Sugar is given on the Sugar page**; no floating or header button. Home's To do has a
  quiet reminder when the member has not sent sugar for 14 days or the list is empty
  (`lib/sugar/reminder.ts`, `sugar_last_sent()`, migration `20261213005000`).
- **Light and happy look** (`lib/site/bright.ts`, `components/site/GlowField.tsx`). A dark
  night look and star motifs on every page were tried and rejected: the star map belongs to
  the Constellation only. A slot without its photo shows the category colour with an icon.
- **The calendar's job is the overview.** Events rarely have a photo early on, so it has none:
  time and title as bars in the category colour (a trip spans its days, the past is pale) and
  an agenda of the next six events beside it. On phones days carry coloured marks and a tap
  lists the day. Layout: `lib/site/month.ts` (pure).
- **Event pages are laid out from the description's fields**, not from the Chat text:
  `site_events.details` (migration `20261213006000`) holds only the approved parts that the
  published text shows too – no ESN Activities classification, no drafts.
- **Ticket buttons open the pretix page** Comms or Events saved with the event. The website
  shows https links only, so `setPretixReady` turns `http:` into `https:`. Pages are renewed
  every 10 minutes.

## 2026-12-14 – Finance: bank statements, actual money and planned balance, calmer pages

- **Bank import** (Finance → Payments → Import → Bank account, `lib/payments/bank.ts`). Until now
  only PayPal and pretix could be imported; the bank balance was typed by hand. The CSV export of
  Sparkasse online banking is read in the browser (UTF-8 or Windows-1252, columns found by name, so
  other versions of the export mostly work), shown as a preview and sent in chunks. Pending
  bookings and other currencies are left out. The export has no ID per booking: one is made from
  day, amount, a hash of the name and a running number, so overlapping exports import nothing twice.
  IBANs are neither sent nor stored, also not those in the purpose – the app deletes the bank
  details of claims after the payout, and a statement must not bring them back. The file has no
  balance; Finance may type the one online banking shows, else the app counts on from the last one.
  Tested with files made after a published sample, not with a current export of MESA's account.
- **Matching bank payments** (`lib/payments/match.ts`): transfers from PayPal and the payouts of
  claims (one transfer per person and month, recognised by name and sum) are set aside – paid
  claims are spending already. `payments.reimbursement_id` keeps the claim. Cash paid in and lines
  the ledger has already are only suggested to be set aside (`payments.suggested_ignore`). Amounts
  of PayPal links are compared for PayPal payments only. The same rules now also keep PayPal
  payouts of claims from being booked as spending a second time.
- **Actual money − already promised = planned balance** (`lib/financeMoney.ts`, pure;
  `lib/financeBalance.ts` loads it; Overview and Planning → Planned balance). Actual: the latest
  known balance of each account, what was imported after it, and the cash boxes. Promised: open
  claims; what is left of events' plans (trip budgets and approved pre-approvals are used up by
  claims, the event's budget by MESA's own payments and by claims beyond the trip budget) until 30
  days after the event; budget lines marked "set aside" (`budget_lines.set_aside`); payments made
  but not on a statement yet. Expected income is never counted. Semester budget lines without the
  mark are a plan, not a promise.
- **Pages by task.** Five groups instead of nine tabs: Overview, Payments (To label, Import, PayPal QR
  codes), Reimbursements (Claims, Rules), Planning (Planned balance, Semester budget), Books (Ledger,
  Cash boxes, Reports & tax). Payments to label: those with a suggestion first ("Accept all"), one
  line and one main button each, "set aside" inside the form; no category is preselected. Claims:
  to check, ready to pay, waiting for the paper receipt; finished ones folded. A payout is marked
  paid on its own page only, next to the bank details. Trip budgets moved to Planned balance. The
  ledger shows bookings, events or categories, one at a time. Forms and settings used now and then
  are folded.
- Sums read every row (`lib/supabase/allRows.ts`); the API stops at 1000 rows a request, so larger
  ledgers were added up short before.
- The demo data has a bank import and no "Stammtisch float" box any more: only the office hour box
  and the events box, as on a fresh database.

## 2026-12-19 – Simpler Finance, budget approval, rooms, duties, roles, backups

Asked for by the board: Finance as a to-do list, Finance approving every event's budget, HR
booking university rooms, members taking office hours and Stammtisch themselves, one shared
dashboard for the executive board, the pretix page as the public text, and backups that stay
readable without the app. Branch `feat/org-simplification`; migrations `20261219000100`–`001100`.

- **Roles.** *Executive board* = every position (Events, Comms, Finance, Treasurer, HR, Vice
  President) plus the `executive` group: `has_role('executive')` is true for all of them, and
  `is_team()` now includes HR and the VP. *Board* is a new role (`GROUP_BOARD`) that reads every
  team's data – what `executive` used to read: claims and receipts, cash box history, payout
  batches, Comms' posts, volunteers' answers, the activity log, names on closed attendance lists,
  participant feedback (`public.is_board()`, migration `20261219001100`, which swaps the check in
  15 policies and 6 functions in place). The executive board shares only what spans the
  positions: the Team dashboard, ESN Activities, board meetings, internal check-ins, attendance
  reports and the blacklist. Why: before, giving someone a position silently gave them, or
  withheld, other teams' data depending on the group they were in.
- **Finance is a to-do list.** The ledger, bank / PayPal / pretix imports, categories, budget
  lines, planned balance and reports are gone (tables dropped in `20261219000300`; the WIP of the
  imports is in `git stash`). Finance keeps reimbursements (claims, payouts, rules), the cash boxes
  (counting, checking; "book" became "checked") and the new budget review. The money is kept in
  the bank and the treasurer's own books; the app no longer tries to be them.
- **Budgets.** The OC (or Events) proposes price, expected participants, expected income, cost
  lines and a reason (`event_budgets`, `save_event_budget`); Finance or the Board approves,
  declines with remarks, or marks it "discussing", which posts to the event's Chat space
  (`review_event_budget`, job `chat.budget_review`). Approving sets the event's price. Changing
  the money of an approved budget sends it back to Finance. **Comms cannot approve a description
  until the budget is approved** (`review_description`), so nothing is advertised with an
  unapproved price; the checklist and next step say so.
- **Description in stages.** Basics → Intro → Program → Extras → ESN → Hand-off, with error counts
  per stage and "All on one page" (the default for Comms reviewing). Same fields, same checks.
- **Room booking** belongs to the description's location: "It is in a university room" opens
  requests (several per event: from–to, people, size, requirements). HR sees them on the planner's
  **Room bookings** tab, books (room, address, note) or declines with a reason. Booking writes the
  room into the event's location and into a description that is not approved yet (`venue`). The
  OC can withdraw a request; HR may correct a booked one; a cancelled one is final.
- **Duties.** Members take office hours and Stammtisch themselves on **Volunteer → Duties**
  (`take_duty`, `drop_duty` until 48 h before; after that HR finds someone). A newbie is never OC
  – enforced by a trigger, so not even HR can add one. The how-to guide is a link HR sets (a Google
  Doc): it changes rarely, and a document is easier to keep up than a page in the app.
- **Membership check.** A newbie becomes a member after, per semester, 5 events helped and 1
  office hour or Stammtisch duty (`private.membership_rule()`, `lib/duties.ts`
  `MEMBERSHIP_RULE`). Newbies see their progress on Home and Volunteer; the Team dashboard lists
  everyone's, with a "Newbies not on track" filter.
- **Team dashboard** (`/team/shared`, the executive board): Members (activity and membership,
  from HR's old activity page), Reliability (moved from `/team/reliability`; the old addresses
  redirect), Attendance (counts per answer for the semester's closed lists, CSV for funding
  applications – never names; `attendance_overview`).
- **Attendance answers are required** (university, programme, nationality, ESNcard; "Prefer not
  to say" removed). They are needed for funding; still only counted per event, never stored with
  a name. Legal basis: legitimate interest (Art. 6(1)(f)) in the funding the events depend on;
  notice version 2026-12-19. **The board should confirm the wording before it goes live.**
- **The website shows the pretix text.** An event page reads the text of its pretix page
  (public widget endpoint, cached 10 minutes, 4 s timeout) and falls back to the approved
  description when pretix is unreachable or the event has no pretix page. Only pages of the
  configured pretix host (and organiser, when set) are read.
- **Backups.** Nightly to Google Drive: JSON + CSV of every table (restorable,
  `npm run backup:restore`) and Google Sheets / a Google Doc to read (see README "Backups"). 30
  daily + 12 monthly folders. No bank details, tokens, calendar links or jobs. Why both: the JSON
  brings the app back; the Sheets let the team work on without it.
- **Next.js 16.4.3 → 16.5.3** (and `eslint-config-next`): 16.0.0–16.4.4 has published advisories
  (cache disclosure with `use cache`, image optimiser SVG bypass, response injection when
  self-hosted, among others), and the build refused to run on it. Node.js stays at the current 26.x.

## 2026-12-19 (part 2) – Comms without the posting schedule, a softer monthly cycle, a simpler Together page, smaller demo data

Asked for after the first part: "remove the Comms stuff" but keep the Chat spaces, ESN Activities
and an overview of each event's description and advertising; keep Sugar notes and feedback but
drop the flaky parts; soften the monthly cycle; keep the cash box; simplify the demo data.
Migrations `20261219001200`–`001500`.

- **Comms: a to-do list, not a posting schedule.** The advertisement schedule (posts per day and
  channel, Telegram auto-posting, the content list, the picture library) was the most fragile
  part of the app and tied it to the Telegram API. It is gone. What Comms keeps:
  - **Events by stage**: per event the description's status, the pretix page, the event and its
    report – and, new, the event's advertising to-dos in its row ("nothing planned yet" and
    "+ Plan" when there are none). So every event planned by Events shows its description status
    and what advertising is planned, in one list.
  - **Advertising to-dos** (`comms_todos`): what and where ("Instagram story"), who, when, a note,
    a tick. Comms writes it; the person a task is for ticks it off; Events and the Board read it.
    The platform posts nothing itself – if the list is not used, nothing breaks.
  - **pretix pages**: the link is now a field on the event (`events.pretix_url`), set by Comms; the
    website reads the ticket link and the page text from it. Existing links were carried over.
  - Approved descriptions still go to the event's Chat space by themselves; Chat spaces are still
    created for events; ESN Activities is unchanged.
  Alternative considered: keep the board but simplify it. Rejected: a second calendar of posts
  duplicates what the to-do list says, and the posting automation is what failed.
- **Monthly cycle: deadlines are soft.** The steps stay. A missed description deadline no longer
  cancels events by itself (`cancel_overdue_descriptions` and its cron job are gone): the OC keeps
  getting reminders, the event shows as late, and the Events team decides. A passed deadline may be
  moved, and an event may be moved before the deadline (its description is then due a day before
  it). Why: an automatic cancel at midnight is the kind of rule that surprises people when someone
  is ill or the team is late as a whole.
- **Together: numbers and notes.** The Constellation, the Semester Quilt and show mode (the
  projector slideshow, its signed links) are removed, with `show_data`, `together_data`,
  `together_details` and `site_quilt`. Sugar notes, reactions, feedback and Semester Wrapped stay.
  The visibility step asks one thing: whether notes to or from you may appear on the website (the
  Quilt/Constellation settings stay in `profiles`, unused). Reaction counts no longer show an old
  number after a reload (the action refreshes the board, the card takes over fresh counts).
- **Demo data: small and stable.** 23 members (was 43; the 19 retired ones are removed from a
  database seeded before, by their fixed ids), four months (was fifteen), one or two examples of
  each state, plus budgets, room requests, pretix links and to-dos. With no automatic cancelling,
  the date-dependent demo checks no longer break.
- **Cash box**: kept as it is (coin counting included), as asked.


## 2026-12-19 (part 3) – pretix wins after the hand-off; calmer Home and website

- **The real shop.** ESN MESA's tickets are on ESN Germany's pretix,
  `https://tickets.esn-germany.de/esnmesamunich/` (the national website's
  events page embeds it). `pretix.eu/esnmesa` exists but is empty. The app
  reads only that shop by default (`PRETIX_URL` / `PRETIX_ORGANIZER` override).
- **pretix wins, read-only.** Once Comms links an event's pretix page, the
  website shows pretix's text, start, place, prices and "sold out" / booking
  note; the ESN Activities upload gets pretix's text and link. Read from two
  public pages (the widget's `product_list`, the event page's schema.org data),
  no token, cached 10 minutes, the app's values as fallback.
  **Nothing is written back into the app's data.** A date in the app drives
  the calendar, Chat messages, reminders, rooms and the roster; pretix's data
  does not map one to one (several prices, "Room TBD" places); and the app must
  stay right on its own if pretix changes or goes. Instead the Comms pretix tab
  lists where pretix and the app disagree (date, price, text, unreadable link)
  and a person decides what to fix. Rejected: pushing text to pretix through
  its API (a write token, more to break, hand edits on pretix overwritten).
- **Description: the template question once.** A new description starts with
  "How do you want to start?" (a previous event's text, or empty) and nothing
  else; after the choice the editor follows and the picker is gone.
- **Home, calmer.** No summary sentence (it repeated the sections), no rotating
  latest-sugar card (the pill and the Sugar page have the notes); the member's
  things on the left (To do, My events, Help wanted as one-line rows), the
  team figures and a shorter Coming up (4) on the right.
- **Website on desktop.** Smaller header and headlines from 1024 px, less side
  padding, a lower hero picture; the event page's hero is compact so the
  description and the facts box start on the first screen. Phones unchanged.
- **Tests build into `.next-e2e`** (`NEXT_DIST_DIR`) when the dev server runs,
  so the two never share a build folder.

## 2026-12-19 (part 3, later) – one event-page layout, on one screen

- **Home:** the "My events" cards are gone; one "Next: …" line under the greeting links to My events (every step on one's events is in To do). The team section is one card, "Waiting in your teams", listing only teams with something waiting; hidden when nothing waits.
- **Event page, desktop:** two columns from the top – title, hook, date and the description on the left; the facts, ticket button, calendar and share (and on past events the feedback ask) in a right column that stays in view. Built for 1366×768: the essentials need no scrolling. Phones unchanged.
- **No placeholder pictures:** without a real cover (covers only come from a past event's photos) the event page shows none, and event cards show a slim strip in the category colour with date and category.
- **The pretix text laid out like the fields:** `detailsFromText` (lib/site/description.ts) reads the template's shape from the pretix text – fact lines and greeting dropped, "Are you ready for …?" as the hook, capitalised headings ("WHAT SHOULD I BRING?", "WHAT DOES THE EVENT LOOK LIKE?", other headings as the notes box), "We can't wait to …" as the closing, signature dropped. So a pretix-linked event looks like one written in the app. Text without that shape stays plain paragraphs.
- **Events page:** month calendar and "Coming up" fit 1440×900 (filters in the month row, lower day rows).

## 2026-12-19 (part 4) – Website redesign: pictures lead, each event once, flat ESN colours

From the user's review of the public site ("should revolve around pictures; the calendar part is repetitive and weirdly laid out"). Content unchanged.

- **Flat ESN colours, no glows** (VIM: bold flat colour fields, one colour per section). `GlowField` is now `ToneField`: white by default, `fill` for a band in the tone's pale shade, `card` for a pale box. Empty photo slots are flat colour fields without the camera icon or the light gradient.
- **Photo banners.** Inner pages with a photo (`PageHero` with `photo`) show it full-bleed; the headline sits on a white panel overlapping its lower edge. Pages without a photo (events, FAQ, legal) keep a plain headline on white. Home: the hero photo full-bleed in real colours, the headline in white on a flat Dark Blue panel.
- **/events is one calendar, each event once** (second pass, the first – cards, then a month grid, then past cards – still looked odd): a left column that stays in view while scrolling holds the month's name with previous / next, a small month that only navigates (a dot per event in its category colour; tapping a day scrolls to it; no titles in the grid, they never fit in a cell) and the category filters. On the right the chosen month's agenda, day by day: a large date, then a row per event with its picture (cover, or a flat tile in the category colour with the time), title, time and place, price and tickets. Days of the current month already over are folded away at the top ("Earlier in December"). The agendas are rendered on the server for every month (`MonthAgenda`), `MonthCalendar` shows one. Phones: the left column on top, the date as a line above each day's events.
- **Event cards (home) all have the same picture area:** the cover photo, or a flat poster in the category colour with the date set large – a typographic poster, not a placeholder picture.
- **Instagram on the homepage** (user: "our main advertisement platform"): a line with the handle under the hero's buttons, and a magenta panel ("Follow @esnmesa") right under the photo gallery. No embed – the site loads nothing from third parties.
- **Header mark: the pretzel with "ESN MESA"** (`components/site/SiteBrand.tsx`, the app's wordmark variant B) instead of the section logo PNG, whose small lettering looked off at header size. The official ESN section logo stays on every page, unchanged: white on Dark Blue in the footer, and in colour on white beside "What is ESN?" on the homepage. The hero's half pretzel is gone (the pretzel twice on the first screen). **To confirm with ESN Germany:** whether a section may lead its website with its own mark when the official logo is in the footer – the VIM's rule is to use the section logo unchanged; it does not say where on a page.
- **No "See events" button in the header** (nor at the foot of the phone menu): it repeated the Events link, which is the menu's first item. The calls to action stay where they belong – the hero's "See upcoming events" and the event pages' ticket buttons.
- **Partners have their own page, `/partners`** (allowlisted in `lib/site/hostRouting.ts`, in the sitemap): local and national partners with their deals, the links to ESN Germany and ESNcard.org, and "Become a partner!" for companies (`#become-a-partner`). `/esncard` is about the card only and ends with a band naming the local partners and linking to `/partners`. Menu, homepage strip, About and the FAQ link there.
- **Photos and partner logos from the previous website.** The current site's eight front-page photos and header image (ESN Germany's Directus, `/assets/<id>`) are in `public/site/photos/` (hero, get-involved, together, about, munich, life-1 … 4), the eight local partners' logos as WebP in `public/site/partners/`. Consent noted as "shown on the previous website; PR to confirm reuse". The gallery shows only photos whose file exists. The home hero on wide screens: a flat Dark Blue field with the headline on the left, the photo on the right three fifths, so no face is behind text.
- **Event covers: Events and Comms only** (migration `20261219001600_covers_events_comms`): the cover follows the ESN visual identity, which is not every OC's job. `may_edit_event_cover()` drops the OC; storage policies renamed; the event page shows the cover panel to Events and Comms only.
- **Get involved:** the reasons are an open numbered list (green rule above each), no grey boxes.
- The design still depends on real photos in `public/site/photos/` (see its README); without them the slots are flat colour fields of the right shape.

## 2026-12-20 – Duties in Help wanted, Volunteer in two tabs, expenses outside an event

- **Help wanted on Home shows office hours and Stammtisch** beside the ESN event slots: up to 3
  event slots and up to 2 duties the viewer can take (the rules of `dutyActions`, so a newbie is
  never shown "Needs an OC"), by date. Separate limits, so events never push the duties off. Their
  button leads to Volunteer → Office hours & Stammtisch.
- **Volunteer in two tabs** (`volunteer/layout.tsx`, tabs styled like the team tabs): ESN events
  (`/volunteer`, the month's form) and Office hours & Stammtisch (`/volunteer/duties`). On one page
  the duties sat below a long form and were missed. A dot marks a form not answered yet and duties
  the viewer can take. The newbie's membership progress counts both, so it is above the tabs. Old
  `/volunteer#duties` links land on the duties tab. `PAGES.volunteer` revalidates the layout.
- **Expenses outside an event** (migration `20261220000100_claims_without_event`): pens for the
  office, a cable for the projector. Any member registers one on Expenses ("Expense not for an
  event"): what for (required), amount, date, shop. It has no event, so no OC/helper role, policy or
  rule: kind and category `general`, the suggestion is the receipt's amount, and Finance approves
  the amount when checking. Constraints keep the two kinds apart (an event's claim has role, policy
  and rule; a general one none of them). Beleg, check, payout, the profile's payout details and
  withdrawing work unchanged. No pre-approval: Finance can reject what MESA did not need.
- **Pricing is a stage of the description** (Basics → Intro → Programme → Details → ESN
  Activities → **Pricing** → Comms hand-off; migration `20261220000200_event_pricing`). It is the
  event's budget, moved from the overview so the price is typed in one place: "This event is free",
  or a normal price and an ESNcard price (`event_budgets.esncard_price_cents`, optional, not above
  the normal price); the participants; the expected return (starts from participants × the
  ESNcard price, or the normal price, and can be changed); why this price; costs as optional detail
  for Finance. Sending needs a price: 0 is free, null is "not set" (it used to show "free" while
  approving it made the event's price TBA).
- **The post's price comes from the pricing, never typed** (migration
  `20261220000300_description_esncard_price`: description field `esncardPrice`): "💸 € 9.50 ·
  ESNcard € 7.50", or "💸 FREE", then one optional note in brackets, free or not ("drinks
  included"). Two typed price fields could drift from what Finance approved. Saving the pricing
  writes the post's prices while the post is a draft or being fixed; once it is with Comms a note
  shows the difference with "Use the pricing in the post" (which needs a new review), so a price
  change does not silently undo one. Template step `pricing` (price, ESNcard price, note), still
  part of the reviewed text. The overview's panel
  ("Pricing") shows the summary and Finance's review and links to the stage
  (`/events/<id>/description?stage=<stage>` opens any stage).
- **Participants are typed once**, in Basics before the place: the event's capacity. The room
  request starts from it and the pricing uses it (the budget's `expected_participants` is the
  capacity when saved).
- **Where: "At a venue" or "In a university room (HR books it)"** in Basics, instead of a checkbox
  below the address. A venue with a complete address folds into one line with "Change". A
  university room shows the room requests and the post's venue line only – HR's booking fills in
  room and address.
- **"How do you want to start?" is answered once.** "Start with an empty description" now saves
  the prefilled description at once. Before, only typing in the post saved it, so after setting
  participants, a room or the pricing (saved elsewhere) the question came back.
- **A calmer description page:** the deadline banner is gone – the deadline is in the event's
  next-step bar, now as a pill with an icon (red within a day or past, amber within two). The
  post's status, the save state, who else is editing and the category/format sit at the top of the
  preview card instead of two bars above the stages.
- **Fewer bars on the description page:** Comms' "Changes requested" is one line in the stage bar
  (the comment shortened, "Details" opens the hand-off), and the full request with what changed
  since is at the top of the Comms hand-off. Below a stage only "Next: …" is left – the stage bar
  shows where you are and goes back. The "← My events" link above the event header is gone; the
  menu does it.
- **The venue folds as soon as the place is known:** when a place is picked from the search, and
  for an event with only a location text (older events, the demo data) – then the line says the
  street address is missing, which ESN Activities needs. (A stage bar pinned to the top while
  scrolling was tried and dropped: it looked odd.)
- **The event report's participants come from the attendance list** (migration
  `20261220000400_report_participants_from_attendance`): international = the signed-off headcount
  minus German nationality answers, local = those. The OC no longer types them and cannot
  overwrite them; the report needs a signed-off list; a list signed off again updates the report.
  Organisers / volunteers are the OC and helpers on the roster (migration
  `20261220000500_report_organizers_from_roster`), counted the same way. The form shows neither
  number (they are on the Attendance tab and the team) and asks only goals, what went well, what
  could be better and accessibility. "The goals were reached" shows the goal written in the
  description's ESN Activities stage above the tick.
- **A tidier event overview:** the wide left column is the work – checklist, team (with who was
  missing and the "started" note), recent activity; the narrow right column is reference –
  details, pricing, cover, university rooms, Chat space, published on. Details no longer repeats
  start, end, place and meeting point (the header has them, now with the full address) nor the
  price (Pricing has it; members who cannot see Pricing still get the price there). University
  rooms show only once one is requested – new requests are made in the description's Basics.
- **"Who was missing?" is an optional Hand-in step** (marked "Optional", done once someone is
  reported), not an overview panel: it is filled in after the event, with the rest of the hand-in.
- **A simpler overview:** left the checklist and the team (with the Chat space at its foot, no
  panel of its own); right "Edit details" and the cancel actions in a plain card, pricing, cover,
  rooms, published on, and recent activity folded. Participants and price moved into the header.
- **Hand-in as one bar of steps** (`HandInSteps`): icon, short name and a mark per step (✓ done,
  amber dot to do; Attendance, Photos, Report, Who was missing, Receipts, ESN Activities); choosing
  one shows it below, the viewer's first open step first. It replaces the count with its bar, the
  progress card and each row's tag, which said the same three times. Links into a step
  (`#event-report`, `#your-receipts`, `#register-receipt`, `#esn-activities`) select it and unfold
  what is folded. The "Good to know" tips moved into the Photos and Receipts steps.
- **No checklist on the overview:** what is to do is the next step in the event's header (with its
  deadline) and the Hand-in bar; the checklist said it a third time. Pricing moved to the left under
  the team, so the columns stay even. `eventChecklist()` in `lib/checklist.ts` stays (tested,
  the next step is derived next to it).
- **No "Edit details" on the overview:** everything it edited has its place – venue, meeting point
  and participants in the description's Basics, the price in Pricing, the dates in the month's
  schedule (Events). The overview keeps only cancelling (Events) or asking to cancel (the OC).
  The address and meeting-point E2E tests now go through Basics.

### Event screen overhaul (header, tabs, overview, attendance)
- **Header and tabs are one card**: the tabs are the header's foot; the viewer's next step is a box at its right (below the facts on phones) instead of a full-width strip between header and tabs.
- **Tabs in the order of the event's life**: Overview · Description · Attendance · Cash · Hand-in · Feedback. Feedback shows only once the event has started.
- **Overview**: decisions (short-staffed, cancellation request, cancelled) full width on top; the team at the left with "Can't take place?" as a quiet line under it (no card of its own); pricing, rooms, cover, "Published on" and activity at the right. The pricing status is in the panel title only (no second badge); amounts are right-aligned so totals line up with the costs.
- **Attendance**: no step track (it repeated the times in the state card); no "Sign-ins open at" note in the QR card; before sign-ins open the empty summary and names are hidden, and the state sits beside the QR code. Once closed the QR card is gone, and a viewer who may not see the names gets one line in the summary instead of an empty panel.

### The post waits for Finance, not Comms' review
- Pricing stays a stage of the description: Finance looks at it after the description is written, so the OC fills both in one pass.
- Comms may approve the text before Finance has approved the pricing (it was refused until then, so Comms had to come back). The Chat post waits instead: `request_description_publish()` needs an approved budget, and Finance approving the budget requests the post by itself. Publishing by hand is refused without it, and the job checks again when it runs (the pricing may have gone back to Finance in between).
- In the editor: "Approve" (not "Approve and publish") while the pricing is open, status "Approved – waiting for Finance"; the OC's next step says "Comms approved – the post waits for Finance's OK on the pricing".
- Migration `20261220000600_publish_waits_for_finance.sql`.

### Slimmer top bar
- The header is 48px (was 56/64), the mark is smaller (pretzel 28px, 20px lettering) and has no "| Events" after it; nav links and the avatar are a step smaller. The same mark on the 404 and confidentiality pages. Sugar's compose screen follows the new height.

### Overview: compact team, even columns
- Team panel: small avatars, one line per person ("Name · Helper"), the helper count in the title (green when full; no progress bar), "Drop out" as a quiet link, the Chat space as one line at the foot. The "dropping out is no longer possible" note is gone.
- Two equal columns: Team, "Published on" and Recent activity at the left; Pricing, rooms, cover and "Can't take place?" at the right. One column when a viewer gets nothing for the right. (CSS columns were tried: with few panels they put Team and Pricing on the same side.)

### Overview status list, slimmer event header
- The overview's right column is a **Status** list instead of the Pricing, rooms and "Published on" panels: Before (Description, Pricing, University room if asked for), On the day (Attendance list, Cash box if used), After (Photos, Event report, Receipts). One line each: state icon, a few words of status ("€ 10.00 · approved", "not started · due Sat 2 Jan", "31 in the folder"), a link to where it is done; "n/m done" in the title. Built from `eventChecklist()`. Not in it: the Chat space, the pretix page and ESN Activities – they happen without the OC. The old overview `BudgetPanel` is deleted: Finance reviews in the Pricing stage and on the Finance budgets page.
- Team panel: the Chat space is only the "Open" link once it exists (or "Create Chat space now" for Events); no "not yet" explanation.
- "Can't take place?": a slim white box under the team (a quiet line before, an amber box briefly).
- Event header: lower (smaller title, tighter padding); the next step is a strip again between the facts and the tabs – the box at the right was reverted.

### Event header: the day in the tile, the times under the title
- Under the title only the times ("15:00–19:00", or "20:00" without an end); the date is in the tile beside, so it is not said twice. Screen readers get the full date (the tile is hidden from them).
- Events across days: the tile shows the span ("Jan / 20–22 / Wed–Fri", "Jan–Feb / 30–1" across a month) and the times carry the weekday ("Wed 07:00 – Fri 18:00"). An end before 06:00 belongs to the night before: a pub crawl 22:00–02:00 is one day. `eventDays()` / `eventTimeRange()` in lib/dates.ts, tested.
- The tile is centred on the header's text instead of sitting at the top.

### No next-step strip above the tabs
- The event header no longer shows "Your next step" on every tab: the overview's status list says what is done and left, and the orange dot on a tab still marks where the next step is. `NextStepBanner` is removed; Home and My events keep their next step.
- The description deadline, which only the strip showed on the description page, is a small "due …" next to the post's status while it is a draft or has changes requested.

### Home: every section's heading inside its card
- "Help wanted" and "Waiting in your teams" had their heading on the page background, the other sections inside the card. Now all are cards with the heading inside (title, note and link on the first row, a rule, then the rows), like To do, Coming up and the event pages' panels. "How MESA events work" uses the same heading size and corners.

### Home greeting on one row
- "Hi Chloé" and, in small type beside it, the day and the next event: "Sunday, 20 December · Next: <event> · Tue 22 Dec, 20:00" – one row instead of three. A long title is cut, the event's day and time stay; on phones today's date is left out. The Sugar pill sits on the same row, smaller. No "My events →" link there; it is in the menu and the bottom tabs.

## 2026-12-20 (later) – Product redesign: one design system, a community Home

Audit and plan: `docs/AUDIT-2026-12-20-redesign.md`. Routes, data, permissions and business logic unchanged.

- **Design tokens** (`app/globals.css`): primary #303783, secondary #484CA6, page #F4F5FA, ink #171B2C, muted #697080, border #E9EAF0, accent #F39A3C. The Tailwind `gray-*` scale is redefined as a cool grey tuned to the page, so every existing grey class follows; `shadow-sm` is the softer card shadow; `shadow-card` / `shadow-card-hover` tokens. **One focus ring**: `ring-ring` (the secondary blue) instead of the cyan (2.6:1 on white). Figtree stays (brand font, comparable to Inter). The public website has its own stylesheet and is untouched.
- **Primitives** (`components/ui`): buttons `rounded-lg`, semibold, pressed state, new `secondary` (tinted) variant; one badge style (soft tint + hairline ring); inputs `rounded-lg` with a soft focus halo; `PageHeader` 28–30 px; `EmptyState` with icon, title and action; new `StatCard`. `Panel` padding 20/24 px.
- **One tab style for page sections**: the underlined `TabBar` (event page, Finance, cycles) – Volunteer and Comms moved to it. Segmented controls (white pill on a grey track) only for view switches: Calendar's Show/View, Sugar's Public/Private.
- **Navigation**: the current page is a lighter pill with a hairline; badges in the accent orange with dark text, the same on the phone tab bar, whose current tab's icon sits on a tinted pill (not colour alone).
- **Home**: "Good morning/afternoon/evening, <name>! 👋" with the date and "Here's what's happening in your ESN community."; three figures (your to-dos; open volunteer slots = ESN slots + duties you can take; waiting in your teams – or your upcoming events for members without a team), real counts, each a link. "Your priorities" (was To do): icon, title, detail, deadline chip ("Due in 5 days", red/amber/blue), action button; the open volunteer form is featured (tinted band, filled button), the sugar invitation soft and "Optional". Help wanted: a date block in the category's colour, time, place, category, people needed, the whole row clickable. "Waiting in your teams": the team queues are data (`TeamQueue`) loaded once, a status chip with the total (red when something is late), each figure a link. "Coming up in MESA" is a week-grouped timeline with the **ESN events** of the next three weeks beside the internal events (it showed internal events only), each with its category dot and the viewer's part. Layout 2 : 1; phones one column with the figures as three small tiles and the priorities right after.
- Expenses' totals use `StatCard`; Sugar's hard-coded inks map to the tokens, its header and button match the others; Calendar's Subscribe is a normal outline button (no emoji).

## 2026-12-20 (later) – Description and hand-in pages in the new design

- **Description editor:** the stages are a stepper across the page ("Step 1 of 7 · 5 of 7 complete", a progress line, each stage with its number, a tick when complete or an amber count of what is left). Comms' request is its own notice with the whole comment (it was cut to one line in the stage bar) and "See the details" to the hand-off. "Next" sits in a footer card with "Saved as you type" (still only Next – round 2026-12-20). The preview looks like the Chat message it becomes (sender, bubble), the character count is a chip, and the validation tips are a "Suggestions" box instead of orange lines; a stage's errors are a red list in its card. "Where" uses the segmented control.
- **"How do you want to start?"** is a centred choice: the last run of the format (if any), "Start from a previous event" with a search field and rows, and "Start with an empty description" as a dashed option card.
- **Hand-in:** a progress header ("1 of 4 steps done", a bar) and the steps as tiles with the state in words (Done, To do, Optional, Later, The OC's); the chosen tile is outlined, not filled. Each step's action is a button (filled while it is the viewer's to do). The photo folder is a card (name, file count, "Open in Drive") instead of a full-width emoji button; tips sit in a grey box; "Register a receipt" has a plus that turns.
- **Phones:** the editor's grid has one `minmax(0,1fr)` column below xl, and the scrolling tab strips (`TabBar`, the stepper, the hand-in tiles) are positioned, so their screen-reader labels no longer widen the page – the event pages scrolled sideways on phones before (689 px at 375).

## 2026-12-20 (later) – Feedback on the app

- **Where:** a quiet "Feedback" button in the header, left of the avatar, on every page of the member app (icon only below xl, so the navigation keeps its room; the phone header shows the icon). Not a floating button: it would cover the phone tab bar and the pages' own sticky actions, and the header is where people look for "help/feedback".
- **What it sends:** an "Idea or wish" or "Something's not working", the message (up to 2,000 characters), the page the member is on (path and query – shown in the dialog before sending, so nothing goes unseen) and their positions at that moment (`app_feedback.roles`, so the report still says who they were after roles change). At most 20 a day per member (a stuck button, not a cap on ideas).
- **Who reads it:** IT (admin role) on the Admin page, first card: name, position, date, message, the page as a link, their address; "Mark as done" folds an item into "Handled". Home's Admin card counts "Feedback to read". Members can read only their own; nobody writes the table directly (`send_app_feedback()`, `check_app_feedback()`). Reset demo data wipes it.

## 2026-12-20 (later) – Weekend trips and special events on their own track

Decided with the product owner: the Events team decides per event whether a call is open to everyone or only to the people it invites; these events get a different budget and approval; every weekend trip and special event uses the track.

- **Not a second event system.** A big event is an ordinary event (event page, description, Comms review, Chat space, attendance, cash, hand-in, calendar, public site all unchanged). Only how it is made, staffed, given a deadline and budgeted differs.
- **Made outside the months:** "Big events" (`/team/events/big`, linked from a card on the Events team page) – "New big event" with no idea, no planning cycle, any date. It starts as a **draft** only the team sees → **On the calendar** (members see it; the call can open) → **Team complete** (asks for the Chat space; needs at least one OC). `set_big_event_stage()`.
- **Staffing by hand** (`/team/events/big/[id]`): a call per event, open to **every member** or **only the people invited** (the Events team's choice; changeable, closable, with an optional closing date and a message). Members answer on **Volunteer → Trips & big events** ("I'd like to help" as OC / helper / either, with a note); invitations are a to-do on Home, open calls are in Help wanted. The Events team picks ("Pick as OC / helper" makes the assignment) or says "Not this time" (final for that call), or adds anyone directly by searching the members. These events are **not in the monthly form** and their open slots are **not claimable** (`open_slots()` leaves out big events made on the track; specials an older month made keep the roster's ways).
- **Own description deadline:** `events.description_deadline`, set by the Events team (the OC cannot); the description status, overview, OC reminders and checklists use it before the month's.
- **Budget, two steps, two people:** a weekend trip's or special event's budget must list its costs; each cost can have a "pay by" date (deposits); the panel shows the break-even number of participants. Finance's approval is a **check** (`checked`); the **Treasurer or the Board** then approves – never the person who checked it (also the Treasurer's own first look is only the check). Changing the money of a checked or approved budget sends it back to Finance. Finance's page has "Waiting for the Treasurer"; Home's Finance card counts them. The Events team can write the budget before there is an OC.

## 2026-12-20 (later) – Finance: reimbursements in three steps

Review of the Finance screens. Problems found on Reimbursements: four cards by status in reverse order of the work (To check, Ready to pay, Waiting for paper receipt, Finished); taking the paper receipt and approving were two clicks in two cards; a claim could not be approved without bank details and sat stuck; the monthly payout batch was paid all at once behind a link; "Pay early" marked a claim paid **before** the transfer – the trigger then deleted the bank details Finance needed to send it; claims were rows, not people.

- **Three steps, one at a time:** `/team/finance/claims?step=check|pay|done`, a step bar with counts and sums; without `step` the page opens the step that has work.
- **Check, per member:** the member's open claims together, with the paper receipt state on each ("Receipt in" / "No paper receipt yet"). One click "Receipt in & approve" when the receipt comes in now (`check_reimbursement()` takes `not_submitted` too and records the receipt); "Receipt in" alone when it comes in before there is time to check; "Other…" for another amount or a rejection with a reason. Approving **no longer needs bank details** – paying does.
- **Pay, one transfer per person:** the total, the account holder and IBAN (or PayPal) and a reference, each with a copy button; "Mark paid" after sending, with a confirm naming the person and amount (`pay_claims()`: only `checked` claims with details; the details are deleted then). People without details show "No bank or PayPal details yet" with an email link; saving details later fills their approved claims too. Finance pays whenever it wants – there is no monthly batch and no early-payout threshold any more (the admin setting is gone; `pay_batch()`/`pay_early()` and the batch page stay for old links).
- **Paying is a run** (after feedback, same day): the transfers are a numbered queue, one open at a time with its details; "Mark paid" ticks it off and opens the next. A progress card says "n of m sent (last 7 days)", the sums sent and left, and when and by whom the last one went. A run left half-done is picked up next time: the people still to pay stay in the queue, those sent in the last 7 days are listed as "Sent" below it. People without bank details are a separate "Waiting for bank details" list, outside the queue.
- **Done:** paid claims by the month they were paid, then rejected ones with the reason; a search by name, event or shop; the newest 60.
- **Elsewhere:** pre-approvals stay on top while there are any. The Finance overview has four figure cards (budgets to review, claims to check, transfers to make with the sum, cash boxes) above the to-do list, which now also says "trip budgets for the Treasurer" and "people without bank details". Home's Finance card: "Claims to check", "Transfers to make", "Paper receipts to receive". The Reimbursements tab counts claims to check **or** pay. Members see "Approved – transfer coming"; the hand-in tip no longer promises a monthly payout.
- Migration `20261220000900_reimbursement_flow.sql`.

## 2026-12-20 (later) – Comms: no "In the Chat space" stage

- The Comms track is To write → In review → pretix page → Event happened → Report. "In the Chat space" only repeated that the review was done: an approved description goes to the event's Chat space by itself (once Finance approved the pricing). The row's "Goes to the Chat space…" note is gone with it; the description editor still says where its post stands.

## 2026-12-21 – The event's Playbook and its Drive workspace

Asked for: future organisers of an event should see what went wrong, what went well, what to do next time and which materials and prep work it takes – one easy place on the event, filled in partly by the app; plus a Drive folder per event as its workspace, with the description and the database's info in it as (read-only) documents, so material made for an event (a scavenger hunt's route, maps, riddles) can be reused.

- **One more tab, "Playbook"** (`/events/[id]/playbook`), last in the event's tabs, for everyone who can read the event (organisers and teams; the notes are written for the next team, not for participants). Written by the event's OC and helpers and the Events team (`save_event_playbook()`); one row per event in `event_playbooks`.
- **Before the event** the tab is a prep tool: the **last run's lessons** on top (verdict, "Do this next time", what went wrong and well, prep work, materials, team size, contacts, money, the run's facts), then this run's **prep list** (each step with a lead time – "2 weeks before" – turned into a date for this event and marked late / due / later) and **materials** checklist, ticked on the go (a tick saves at once). "Take over the lists" copies the last run's lists into this run, nothing ticked (`copied_from`). The Overview shows a callout "This event ran before – … left notes for you" with the recommendation, and the tab gets a dot.
- **After the start** it is the debrief: **"This run in numbers"** from what the app knows (`event_playbook_facts()`: signed-off headcount, team and drop-outs, rating from 3 verified responses, receipts' total, how many days before the description went out), then the questions – run it again? what went well, what went wrong, what should the next team do differently – **started from the hand-in report**, with the participants' own "What could be better?" comments to add one by one (OC and Board only, as on the Feedback tab: they never become visible to members unless the OC copies a point), materials suggested from the receipts, and "Good to know" (helpers it takes, contacts and bookings, money). The status list's "After" group has "Debrief for next time"; the tab has a dot until it is written.
- **Which runs belong together:** the event's format; without a format, the same name (`formatKey()`), as Get inspired does. The latest three earlier runs with a playbook are shown, the newest open.
- **The Drive workspace:** `<semester>/<yyyy-MM-dd Title>` in **its own shared drive** (`DRIVE_WORKSPACES_FOLDER_ID`) – apart from the photo drive and the backup drive, so each can be shared on its own terms: backups with IT and the board, workspaces with all members, photos as before. A shortcut **"Photos"** in each workspace points at the event's photo folder (made by the sync if the photo job has not yet; best effort – without the photo drive the workspace is still made). `drive.sync_workspace` makes it when an event becomes confirmed (a backfill queued the running and last semester's events), and writes two Google Docs into it: **"Event description"** (the approved post, else the draft) and **"Event info"** (details, team, playbook with this run's prep dates, facts, the hand-in report). Both are **read-only in Drive** (a content restriction the app lifts for its own write and sets again): changes are made in the app and exported again – on every playbook save (a minute later, coalescing), description state change, rename or new date, and with "Refresh". The team puts its own material next to them. The tab lists the folder's top level (stored in `event_workspaces.files`, so the page does not ask Drive).
- **Reusing material:** a new run shows the last run's material (its folder minus the app's Docs) and copies it with one click (`drive.copy_material`) into a subfolder "From the run on <date>"; the originals stay. Only the event's team or the Events team asks for a sync or a copy (`request_workspace_sync()`, `copy_workspace_material()`).
- **Fake Drive** (local and staging): the Docs' HTML is kept in `fake_drive_files.content` and opens at `/api/fake-drive/<id>` (signed in, may read the event; 404 with real Google). The demo seed leaves playbooks and material ("Route through the markets", "Werewolf rules cheat sheet.pdf" …) on the last run of every format that comes again.
- Migrations `20261221000100_event_playbooks.sql`, `20261221000200_event_workspaces.sql`.

## 2026-12-21 (later) – Fewer roles: no Vice President, Treasurer is Finance; IT reads every team page

- **No Vice President role:** the Vice President is on the Board (`GROUP_BOARD`). Internal events, meetings, office hours and room bookings are planned by **HR and the Board** (`is_internal_planner()`); the Board, not the Vice President, is invited to every event's Chat space and gets board meetings in its calendar feed. Sugar for the "Vice President" team went to the Board.
- **Treasurer and Finance team are one role, Finance.** What only the Treasurer did is Finance's: pre-approvals, the reimbursement rules, the final say on a big event's budget. The budget still takes two people – one Finance member checks, another (or the Board) approves; the one who checked cannot. Finance's page says "Waiting for approval" (`#for-approval`).
- **Admins (IT) read every team page** (Events, Comms, Finance, HR) as the Board does, without the Board's decisions: `public.reads_every_team()` (Board or admin) replaces `is_board()` wherever the Board only reads (12 policies, 5 functions), and `is_team()` counts admins, so they see every event. Bank details stay Finance's and the claimant's. The executive board's own pages (Team dashboard, ESN Activities) stay the executive board's.
- Postgres cannot drop enum values: `treasurer` and `vice_president` stay in `app_role`, unused; `role_members_retired_roles` keeps them out, and `AppRole` in TypeScript leaves them out. Existing rows moved: Treasurer → Finance, Vice President → Board (the next group sync keeps them only if they are in those groups). `GROUP_TREASURER` and `GROUP_VICE_PRESIDENT` are gone – add the Treasurer to the Finance group and the Vice President to the Board group.
- Migration `20261221000300_roles_slim.sql`.

## 2026-12-21 (later) – Finance decides alone; the approved budget is what the team may spend; internal events are events

Asked for: what the budget rules are and how they hang together, a better version, and "there is only one Finance person and they have the final say"; internal events (not board meetings or Tuesday Talks) should work like real events – repeated, with a Playbook, attendance, a price and a private pretix page. Branch `feat/finance-authority-internal-events`; migrations `20261221000400_finance_one_person`, `20261221000500_internal_events_as_events`.

**How the money rules were built (review).** Five tools that grew one by one: (1) the **reimbursement rules** – rate and cap per event type and expense kind, versioned, Finance's; (2) the **event budget** – the pricing stage of the description, approved by Finance or the Board, gating the Chat post; (3) for weekend trips and specials a **second step** – one person in Finance "checked", another (Finance or Board) approved, never the same; (4) a **trip budget** – a separate amount Finance set for a weekend trip's social activities; (5) **pre-approvals** – one request per attraction or museum before buying. Problems: with one Finance person step (3) could never finish (a big event's budget stayed "checked" and its post never went out); the Board could approve budgets in Finance's place; (4) had no page left to set it on since the Finance slim-down (2026-12-14), so every social-activities claim on a trip was flagged "no trip budget set" and suggested € 0; (4) and (5) asked Finance a second and third time about money the trip's budget already listed; and the pricing form's deposit dates (`due_on`) were dropped by the action's schema before they reached the database.

- **Finance alone, one step.** `review_event_budget()` and the action: Finance only (the Board and IT read along), approve / decline / discuss for every event. Status `checked` and `checked_at` / `checked_by` are gone; budgets left "checked" went back to "To review". "Waiting for approval", the Home and overview counters and the Treasurer texts are gone.
- **The approved budget is the plan the team spends from.** A cost line of the pricing may say the team pays it and claims it back (`costs[].covers`: `social_ancillary` – the team's social activities; `further_expenses` – attractions, museums; weekend trips show the choice). Once Finance approves the pricing, `private.budget_left(event, kind)` is that line minus the claims of the kind (what MESA pays back; claims Finance pre-approved on their own do not use it up). Social-activities claims are paid within it (the trip budget's role); an attraction within its line counts as approved beforehand (`register_receipt()`), so no separate request. Something not planned still goes through a pre-approval, decided by Finance. `trip_budgets` was moved into the budgets as such lines and dropped with `set_trip_budget()`. The hand-in page shows what is left (`event_budget_pots()`, readable by the event's people – helpers cannot read the budget). The rules' notes and flags say so.
- **Kept:** the reimbursement rules as data (rates and caps are a different question from "may we spend it"), Comms' review, the post waiting for the approved pricing.

**Internal events.** Before: a row in `internal_events` with a note, a capacity and sign-ups – no description, price, pretix, attendance list, cash, hand-in or Playbook, and "Repeat" only for weekly dates. Now an internal event is an ordinary event with `events.audience = 'members'`:

- On the **own track** of big events (`private.on_own_track()`): made outside the months (`create_internal_event()`), draft → on the calendar → team complete, a call to everyone or to the people invited, its own description deadline. Planned by **HR and the Board** (and the Events team): `private.plans_event()` gives them the Events team's say on these events only – details and dates (`guard_event_update`, `guard_event_sorting`, `guard_event_own_deadline`), cancelling and reopening, the call and staffing (RLS on `assignments`), the pricing.
- **Never public:** `public_hidden` is forced and `is_site_event()` checks the audience; not in the executive board's ESN Activities list, its Home queue or the hand-in's ESN step; not in the attendance overview for funding; its slots are the call's, not claimable (`open_slots()`). Comms' pretix list marks it "members only – make the pretix page hidden".
- **Everything else as any event:** description and Comms review, pricing for Finance, Chat space, attendance, cash box, hand-in, Playbook.
- **"Run it again"** (`repeat_event()`, also for trips and specials): a draft on a new date with the same name, kind, place, team size and format, in the same series, its pricing as a draft (deposit dates moved along). The last run's Playbook shows up by itself.
- **Where:** Internal planning → **Internal events** (`/team/internal/events`, one page per event reusing the big events' planning page, `components/track/`); the planner's add menu links there. Stammtisch, office hours, Tuesday Talks and board meetings stay in the planner. Old dates of kind "internal" stay readable; the planner makes no new ones (their sign-ups have no place on an event). The demo has a winter party with an open call and its pricing with Finance, a draft, and last year's team weekend to run again.

**The debrief is part of the hand-in (same day, later).** Asked for: the debrief was not among the hand-in's steps; move it there from the Playbook and merge it with the event report – "basically the same thing". Migration `20261221000600_debrief_in_report`.

- **One form, the hand-in's last step: "Report & debrief"** (after Receipts; only the board's ESN Activities upload comes after it). How it went – goal reached, what went well (public on ESN Activities), what went wrong or could be better (the debrief's "went wrong" and the report's "could be better" were one question), accessibility – then *for the next team*: run it again?, what to do differently, helpers it takes, contacts & bookings, money. Participants' comments can be added to "could be better" (OC and Board). The OC or the Events team writes it; on an internal event HR and the Board too.
- **Stored on `event_reports`** (new columns `verdict`, `recommendations`, `helpers_recommended`, `contacts`, `money_note`; `could_be_better` up to 2000). `event_playbooks` keeps the prep list and the materials. Debriefs written before moved into their reports (the team's own "went well", where it differed from the public one, went to the tips); the migration stops rather than drop a debrief with no report.
- **Read by the next team** through `event_debriefs()`: whoever reads an event reads its debrief, as with the playbook before; the counts and the accessibility note stay with the teams and the event's staff. The Playbook shows the last runs' lessons as before and, after the event, this run's debrief or a link to the hand-in step. Overview → Status: "Report & debrief" last under After (the separate "Debrief for next time" row and the Playbook tab's dot are gone). The Drive info Doc takes it from the report.

**The event's tabs by phase (same day).** Overview alone on the left, then three groups spread over the bar with a small caption: *Before* (Description, Playbook), *During* (Attendance, Cash), *After* (Hand-in, Feedback). `TabBar` takes an optional `group` per tab; the other tab bars are unchanged. On a phone the bar scrolls sideways as before.

**The description page gives the text the height (same day).** The stages are a vertical rail on the left on wide screens: the steps, "All on one page", then one box with the post's state (status, saved, due date, length with a bar) and its category and series as labelled rows, then the suggestions. The rail and the preview stay pinned while the form scrolls, and the preview fills the screen's height and scrolls inside itself. Narrower, the rail dissolves: the steps become one slim sticky row and the box sits above the form. The preview has no sender avatar any more, so the post gets the full width. In the event header the status badges moved onto the title line, and the phase captions (Before, During, After) sit in front of their tabs instead of above them, so every tab sits two rows higher.

**My events as rows (same day).** Each section (Today, To do, Coming up, To finish, Done) is one card of rows instead of a grid of cards, which left holes beside short cards and much white. A row has the date, time and role over the title with what else to know beneath (place, the helper's Chat space, open receipts), and the next step in a column of its own on the right: the same box for every kind of step, so the steps line up down the page. On phones the step sits under the title. Today's card has an orange edge, and a row happening now has an orange bar with the attendance button above its step.

**My events as a board (2026-12-22).** The rows still left a wide gap between the title and the step and needed scrolling to see everything. Now To do, Coming up and To finish are three lanes side by side (stacked on phones, where an empty lane is left out); Today runs across the top in orange and Done stays folded below. A card has the day as a word, the time and the role over the title, what else to know beneath, and the next step as a coloured strip along its foot. With a dozen events the whole picture fits one screen at 1440 px. Every card is one height (136 px): the title on one line, one detail line always there (open receipts, else where a helper goes first, else the place), and the step strip two lines high. The step says it in a few words there (`short` on NextStep and DutyStep: "With Comms", "Sign off attendance", "Hand in photos, report"); the full label, and what a missed deadline means, are in the tooltip and stay on Home and the event. While an event runs, "Happening now – open attendance" takes the strip's place instead of adding a button.

**No Drive workspace for history (2026-12-22).** Events imported from the bot's Sheet got a drive.sync_workspace queued by the workspace triggers when the import set them to completed, against the rule that history stays out of the workflows. `enqueue_workspace_sync` now skips events not made on the platform (migration 20261222000100).

**Finance has no stand-in (2026-12-22).** Asked whether the Board should approve budgets when Finance is away: no. Finance is the only group that approves, declines or discusses a budget; nothing changes in the rules of 2026-12-21.

**The Sugar board looks like the other pages (2026-12-22).** Its own header (a back button on a page in the navigation, a magenta button, no line under the title) and its pill-shaped Public / Private switch are gone: the page header of every page with the primary "Thank someone" button, the underlined TabBar for Public / Private, a back link only on another member's or a team's board. "Waiting for your OK" is a section heading over its notes in the board's columns instead of a white box mostly empty beside two notes, and "On your board" heads the rest. The notes themselves keep their colours and tilt – that is Sugar.

**No "Copy link for finance" on the attendance list (2026-12-22).** Finance sees the counts on its own pages since the budget lines (2026-12-21); nobody needs to send it the attendance page's address any more.

**Deploying: one branch, promoted by tag (2026-12-22).** `main` deploys to staging on every push once CI is green; a `v*` tag on a commit of `main` deploys that commit to production after an approval on the GitHub Environment `production`. No long-lived `production` branch (it drifts from `main`). Both are Vercel projects that never build from Git (`vercel.json`): `.github/workflows/deploy.yml` migrates the database with the Supabase CLI first, then builds with the project's own variables and uploads the build, so the app never runs ahead of its schema. Guards: production only from a tag on `main` and only against `PRODUCTION_SUPABASE_PROJECT_REF`, staging never against it. An environment without its Vercel project skips with a notice. Setup and every production variable: `docs/DEPLOY.md`.

**CI green again (2026-12-22).** It had failed on every push since 2026-12-20: `types/database.ts` carried the `site_access` table of the security-audit branch before that branch was merged (it is now, with its migration); the bundle scan matched the Academy's prose about the "Reset demo data" button (security-audit now matches only the quoted label); and the security test still expected IT to be locked out of a payout batch, while IT reads every team page as the Board does since b987301 – read-only, bank details "Finance only". The test now says so. Behind the bundle scan, Playwright had never run green on GitHub (no CI run has ever passed): the E2E setup now turns the `appreciation` switch on (off after the migrations; only local demos had it on), the Academy spot check makes its own open slot (a fresh database has none), the Comms month check looks at the month shown (no `?month=` when it is the default anyway), and the Sugar check loads the recipient's board instead of moving only the hash. The meeting check failed on CI because `save_description()` still dropped the meeting point – fixed by security-audit's migration 20261221100100, merged 2026-12-22. One real bug on the way: leaving the description editor through a link dropped what was typed in the last 800 ms; it now saves on leaving, on hiding the tab and on closing it.

## 2026-12-21 (security review) – The website behind a password until launch; rate limits on the proxy's address

Asked for: a security review before production, and the public website not public yet – protected by a password set on the Admin page, with a simple switch to open it later.

- **Admin → Public website** sets the password (10+ characters) and has the switch **Make the website public / Lock the website again** – the flag for launch day. One row in `public.site_access` (admins only by RLS; the proxy reads it with the service role, cached 10 s), only an scrypt hash, left out of backups. It starts locked *without* a password: nobody sees the site until IT sets one.
- **Every website response** – public host and `/site` preview – passes the lock in `proxy.ts`: a "Coming soon" page with a password field (401, no scripts, `noindex`, `no-store`), `robots.txt` disallowing everything; Next.js's files and the tab icons stay open. A correct password leaves a host-only HttpOnly cookie for 30 days, an HMAC over the current hash (`SITE_ACCESS_SECRET`, default the service-role key): a new password signs every browser out, the cookie cannot be forged. Fails closed when the setting cannot be read. Wrong passwords: 10 per client, 100 overall per 15 minutes. Details: docs/website/DEPLOY.md "Password".
- **Rate limits keyed on the client's real address** (`lib/clientIp.ts`): the feedback API, the ESN token failures and the staging access code took the *first* X-Forwarded-For entry, which the client writes itself – a new made-up address per request bypassed every limit. Now the entry the reverse proxy appended (`TRUSTED_PROXY_HOPS`, default 1, counted from the right).
- Not changed: the website's database views (`site_events`, `site_notes`, `site_semester_stats`) stay readable with the anon key by design; the password hides the website, not the data it shows.
- **The meeting point stays in the post:** `save_description()` never accepted `meeting`/`meetingTime`; since the OC sets the meeting point while writing (round 2026-12-20) the line vanished on every save. Migration `20261221100100_description_meeting_fields.sql`.
- **The live attendance list keeps fetching every 15 s while live:** Realtime can drop a sign-in made right after it confirmed the subscription; the OC's list no longer stays short until a reload.
- Tests: the website lock (unit, DB, E2E), the client address, the meeting fields; flaky ones fixed (Realtime in the DB test, the meeting spec leaving before the post saved, `runJobs` failing on other events' jobs in the shared queue, a parallel checkout's server reused – `E2E_PORT`); stale ones updated (IT reads Finance's batch page but no IBAN; the bundle check's staging needle vs. the Academy's workshop text).
- Migrations `20261221100000_site_access.sql`, `20261221100100_description_meeting_fields.sql`.

## 2026-12-22 – Error alerts to IT, members' area in the privacy notice

- **Error alerts** (`lib/alerts.ts`): a Google Chat incoming webhook (`ALERT_CHAT_WEBHOOK_URL`)
  instead of an error-tracking service – Google is already a processor, IT already lives in Chat,
  nothing new to sign a DPA for. Sent when a job gives up after its last attempt (the runner, on
  the same condition as `fail_job`) and when a page, server action or route throws (Next's
  `onRequestError` in `instrumentation.ts`). The same alert once per 10 minutes per server
  instance. Off without the variable and on staging. Admin → Background jobs: "Send test alert".
  Not covered: pg_cron functions failing inside the database, or the job runner not being called
  at all (pg_net) – the admin page's jobs list shows both.
- **Privacy notice:** section 4 is now the whole members' area (volunteering, rosters,
  reliability notes and block list, Chat and Drive, claims and bank details, Sugar Board and
  visibility, app feedback, calendar links), section 5 the address lookup (Photon) and the error alerts. Open points for the
  board in `legal/DATA_PROTECTION.md` §10, 17–20.
- **Visibility preset "Members only"** (migration `20261222000400`): "Public" puts a name on the
  public website, which needs consent, and consent needs an active choice. New members and those
  who have not been through the step start on "Members only"; Skip keeps it.
- **Retention job** `public.delete_expired_member_records()` (nightly, `20261222000500`): settled
  claims and their receipts at the end of the tenth calendar year, reliability notes and drop-out
  reasons after a year, block list entries a year after removal. Proposed periods – the board
  confirms. The PayPal / pretix / bank imports that an earlier draft of the notice described were
  removed on 2026-12-19 (finance slim-down), so there is nothing of theirs to expire.

## 2026-12-22 – Each month's own dates, the first step of planning it

- Some months deviate from the usual days (ideas 7th, form 10th–15th, descriptions 20th), so a
  month now starts with a **Dates** step (`/team/events/cycles/<id>/dates`): the four dates,
  prefilled with the usual days (Admin → Settings, now "Usual cycle dates"), a note on any date
  off the usual one, "Use the usual dates", and **Confirm dates**. "Start planning" opens it.
- Stored on the month (`planning_cycles.ideas_due_at`, `form_opens_at`, `form_due_at`,
  `descriptions_due_at`, `dates_set_at/by`, migration `20261222000300`). `public.cycle_timeline()`
  prefers them, so the idea deadline, the form opening by itself, its closing, the default
  description deadline and the reminder follow without further changes; `lib/timelineLoad.ts`
  carries them to every page in `TimelineDays.months`, so `cycleTimeline()` agrees.
- Changeable only while the month is planning (`set_cycle_dates`, Events only, in order, the form
  closed and descriptions due before the month starts). After that the form's closing and the
  description deadline stay on their own tabs, as before.
- Months past planning when this shipped count as confirmed; months still planning show the step.
  Without a confirmation the usual days apply – nothing waits on it, the step only shows as open
  (late after the ideas deadline).
- **Load test** `npm run load:attendance` (`scripts/load-attendance.mjs`): get_public_event +
  sign_in as the form calls them, arrivals spread over minutes, latency and errors per call.
  Sign-ins have no per-IP limit (only the feedback page has one), so the university Wi-Fi is not
  a risk by itself. Local: 2,000 sign-ins in 20 s, p95 12 ms, no errors – the shared answer
  counters do not queue. The staging run (the hosted plan's capacity) is in `docs/STAGING.md`.

- **No service account key on production (2026-12-23):** Vercel's OIDC token is exchanged at
  Google's STS (workload identity federation) and the IAM Credentials API signs the token request
  (`signJwt`), so domain-wide delegation works without a key that could leak. Vercel's own guide
  impersonates with `generateAccessToken`, which cannot act as a user – hence "Service Account
  Token Creator" for the Vercel principal. A JSON key still works (Docker/VPS). The check script
  signs through the admin's `gcloud` login.

## 2026-12-25 – Photo drive: public and internal events, semesters that sort

- **Path:** `<photo drive>/Public Events/<semester>/<yyyy-MM-dd Title>`, internal events
  (`audience = members`) under `Internal Events`. `DRIVE_PHOTOS_FOLDER_ID` is now the drive itself,
  no longer its `Public Events` folder – change the variable together with this release.
- **Semesters** `2026 SoSe` (April–September) and `2026 WiSe` (October–March, named after the year it
  starts in) instead of the bot's `SoSe_26` / `WiSe_26-27`: all the same length and in order of time.
  No category folders; Drive's search finds a type. Network Events and Training stay manual.
- **Folders already made stay where they are** (the stored folder id decides). The event workspaces use
  the new semester names too; a workspace already made is kept – only its own folder's name (date and
  title) is compared, so the new semester name does not make a second one.

## 2026-12-25 – Chat spaces: fewer people, one pinned status message

- **Who is in a space:** OC and helpers plus the roles `events`, `comms`, `hr`, `board`. Not the
  executive board (it is the whole group, 35 people) and not Finance – except the Finance member who
  asks to talk about the pricing: they join when the budget is "discussing" and leave when it is
  decided, because that conversation happens in the space. Migration `20261225000100`; existing
  spaces of coming events lose the extra people with the sync it queues.
- **One status message** (`lib/chatStatus.ts`, job `chat.status_card`, table `event_chat_status`):
  when, where, OC, helpers, stage, what is next, links to the event's pages. Posted and pinned when
  the space is made, then edited: triggers on the roster, description, pricing, list, photos, report,
  cash box and receipts queue the job, and every 15 minutes around the event for the stages that
  come with the clock. Unchanged content sends nothing (hash). Someone deleted it: a new one.
  "X took the open slot" is no longer posted; dropouts, reminders, cancellations and the @all posts are.
- **Text now, a card when switched on.** Google lets only the Chat app itself send and edit cards
  (as a user it is a Developer Preview), and the app must be in the space. That needs one more
  delegated scope (`chat.memberships.app`), so `GOOGLE_CHAT_CARDS=on` turns it on after the admin
  added it; without it the same content is text with links. A message keeps its kind once posted.
- **Pins** use `spaces.messagePins` with the `chat.spaces` scope we already have. A failed pin does
  not fail the job; the next update tries again.
- **Lost line breaks:** Chat reads messages of newly configured apps as standard Markdown, where one
  line break is a space and `*x*` is italic. Every message now says `markupSyntax:
  MARKUP_SYNTAX_CHAT`. Items pasted on one line ("a • b") become one line each.

## 2026-12-26 – Attendance page and menus at mid widths

- **QR code as inline SVG** (`lib/qr.ts`, `components/QrCode.tsx`), rendered with the page. It was
  painted on a `<canvas>` after loading; on production neither the card nor the full screen showed
  it, and the promise's error was swallowed. The cause on production was never seen (local and
  staging draw it), so the step that could fail is gone, and a code that cannot be made says so.
  The internal check-in screen uses the same component.
- **Sign-off:** once sign-ins are closed or the event is over (its end, or four hours after the start
  without one) the headcount and button are a card right under the list's state, on phones too.
  While the event runs there is only "Sign off now".
- **Risk notice in the description** (field `riskNotice`, stage Details; migration `20261225000200`).
  It is not in the Chat post: participants read and accept it on the attendance form, and the post
  has its own "Important information". Changing it needs a new Comms review like the rest.
  `attendance_lists.risk_notice` stays as the text in force, set only by the description: the
  approved version's, or what the OC wrote while nothing was approved yet (better than no notice).
  Fixed once someone signed in. Helpers can no longer change it – the OC, Events and Comms can.
- **Menus inside cards wrap from 640 px up** (event tabs, description stages, hand-in steps, month
  steps, Academy, team pages). They scrolled behind a hidden scrollbar, which on a laptop window is
  the same as missing. Phones keep swiping. `tests/e2e/mid-width.spec.ts` measures 640–1279 px.

## 2026-12-26 – First sign-in, and placing people who did not answer the form

- **Academy or app:** the last first-start step (`/welcome`, after the confidentiality rules and the
  visibility step) asks once where to start; `profiles.first_start` keeps the first answer (migration
  `20261226000100`). "Go straight to the app" goes where the member was heading, e.g. a link to the
  volunteer form. Members who already used the app are not asked. The step also comes with the
  appreciation features off.
- **Roster board:** the two search fields also find members who did not answer the month's form
  (only when searching, below the volunteers). They count as `assignments.source = 'manual'`, which
  the board now names: "Added by the Events team". No new source value: it is the same act as adding
  a volunteer by hand. Running the allocation again replaces hand-made changes, as before.

## 2026-12-26 – Google Calendar sync, and a public calendar feed

- **A calendar "MESA Events" per member, in their own account** (migration `20261226000200`,
  `lib/jobs/googleCalendar.ts`), not one shared calendar: a member's own duties differ from
  person to person, and board meetings are not for everybody. Same content as the iCal link had
  (`private.member_calendar_items()` serves both).
- **Told apart by Google's calendar labels** (named colours: I'm the OC, I'm helping, ESN event, Office
  hour, Internal); own duties also start with "OC:" / "Helper:" and mark the time as busy.
- **Scope `calendar.app.created` instead of `calendar`:** it reaches only calendars the app
  created, so nobody at MESA can read members' private calendars through the service account.
- **One job per change** (`calendar.sync_item`, a minute later, so a roster being adjusted is one
  job), over all members, sending only what differs (`google_calendar_entries`). A member whose
  calendar fails gets a job of their own; every night all calendars are looked over.
- **On for everyone, off per member** on the Calendar page (deletes the calendar). Deleting it in
  Google counts as off. Someone who lost access keeps the calendar as it is.
- **Behind `GOOGLE_CALENDAR_SYNC`**, because the scope has to be delegated first. The same switch
  retires the personal iCal link (page, action, `/api/calendar/<token>` answers 410). Once it has
  run on production, `lib/calendarFeed.ts`, that route, `CalendarSubscribe` and `calendar_feeds`
  can be deleted. Never tried against the real Google Calendar yet: `npm run check:google` does.
- **Website:** `/calendar.ics` has all public events (past ones stay, cancelled ones say so),
  linked on the events page. While the website is behind its password, calendar apps cannot fetch it.

## 2026-12-26 – The Academy and the workshop follow an event's life

- **Five missions stay, their content moves:** idea, month, volunteer form and roster are Mission 02
  ("From Idea to Team"); team, description (new part), event day, hand-in and Playbook are 03; money
  04; thank-you and feedback 05. More missions would have meant new badges and new ids for the same
  content. `docs/academy/README.md` has the table.
- **Nobody loses progress:** mission ids are unchanged, ticks of the moved idea part are carried over
  when read, and earned badges stay. A finished Mission 03 shows the description as something new.
- **Playbook last in 03**, although it is also read before an event: the debrief is where it comes
  from. The Organizer path starts with it.
- **Calendar texts are neutral** ("the Calendar page says how"), because the personal link and the
  Google Calendar switch replace each other (`GOOGLE_CALENDAR_SYNC`).
- **The workshop uses practice accounts**, not Google accounts, which staging does not have. The room
  needs the access code for that, and the same code opens the shared roles, so it is said aloud and
  changed afterwards. The first slide's QR code leads to `/staging` on the practice site.

## 2026-12-26 – Final review before production (docs/REVIEW-2026-12-26-final-sweep.md)

- **A moved event tells its team** (job `chat.event_changed`, migration `20261226000300`), although the
  status message replaced most news on 2026-12-25: that message is only edited, which notifies nobody,
  and a helper who comes on the old day is worse than one more message. A new date always; a new place
  or meeting point only once the description is out (before that it is still being decided). Two
  minutes later and as one message, so a wrong drop can be put back. The space is renamed; a name
  somebody gave it by hand is overwritten then.
- **"Change date or time" on the event page** for whoever plans the event (Events; HR and the Board
  for internal events). An event of a month stays in its month, as before. HR and the Board also cancel,
  reopen and remove their internal events in the app; the database allowed it since 2026-12-21.
- **The description is not changed by itself when the event moves:** it was reviewed as it is. The
  editor shows the mismatch with a button, as it does for price and venue.
- **Chat texts:** links have words, what members typed goes through `lib/chatMarkup.ts` (look-alikes for
  `<`, `>` and `*`), quotes are “…” instead of `>` lines. Direct messages no longer mention the person
  they go to.
- **The Google fakes refuse what Google refuses** (`lib/google/rules.ts`): sizes, message and entry ids,
  mentions, links, card widgets. They do not know everything – `npm run check:google` stays the proof.
- **Drive folders:** one deleted by hand is made again; a photo folder of an event that moved is made
  under the new date while the old one is empty (the empty one stays in Drive).
- **`20261225000100` was edited before its first release:** the sync of existing spaces now waits 15
  minutes, because until the deploy is through the previous app runs the jobs, and it forgets people
  without removing them from the space.
- **Finance cannot approve more than the receipt** (`20261226000400`): a comma in the wrong place went
  through. Below the suggestion, and above it up to the receipt, stays Finance's call.

## 2026-12-26 – Before the start: releases, contrast, the workshop run

- **A release reuses the checks of `main`** (pull request #6): a tag on a commit whose checks passed goes
  straight to the approval, and the server bundle leaves out docs and tests (smaller uploads).
- **Grey text got darker by its tokens** (`gray-400` #6B7282, `gray-500` #5F6676), not page by page: small
  text now reaches 4.5:1 everywhere. The ESN colours stay; text on them changed (dark on orange, a darker
  magenta under white). Links inside a sentence are underlined.
- **The first hand-in reminder comes two days after the event** (`20261226000500`): after one day it
  arrived together with the request for photos. Changed only where the setting was still the default.
- **The workshop's month slide is its own layout** (`PhaseSlide`): the phase being told in large type. The
  grid stays on the Academy page, where people read it up close.
- **The live-list spec waits up to 100 seconds:** the local realtime server sets its replication up again
  after idling and every ten minutes. In the app the page asks again every 15 seconds anyway.
- **"Skip to content"** also in the member app: the bar is a dozen stops for keyboards.

## 2026-12-27 – Event folders in Drive keep their identity (`20261227000100`, `lib/jobs/driveFolders.ts`)

- **By id and stamp, not by name.** Event + kind is the key, a folder id belongs to one event (unique), and the
  app stamps what it makes (`appProperties`). A folder of the right name that is not stamped is never taken by
  itself: the Events team may take it over, the team may have a new one.
- **A renamed or moved event keeps its folder**, photos included; this replaces "a new folder while the old one is
  empty" (2026-12-26). A place or name given by hand inside the drive stays until the event changes; a place by
  hand also after that.
- **In the bin, gone or moved away: the app stops and says so.** Until now a deleted folder was made again by
  itself, which hid that the team's files were gone. "Make a new folder" does it on request.
- **One writer** (`drive_claims`, five minutes), and a new folder's id is reserved and stored before it is made
  (Drive accepts such ids for folders, not for Docs), so a lost answer or lagging listings make no second one.
- **Semester folders** are nobody's identity: the first time, the one folder of that name in its place is used.
  Every time after that, the known id must still be that folder: in its place, a folder, no event's, open to nobody
  outside the drive. Otherwise it is an error for IT; another folder of the name never takes over.
- **Docs and the shortcut are made again by themselves only when Drive shows them in the bin** and there is no other
  with their stamp. Drive takes no reserved ids for them, so "being made" is stored before and the id right after.
  Not listed, however long, and "404" prove nothing: the app says so (`file_problems`), looks again every hour, and
  the team can say "Make it again". Moved away, open to others, or several: likewise. The other files go on.
- **"Quota exceeded" (403) means wait,** never "refused" or "gone" (`DriveBusyError`). Any clear no from Drive closes
  the "being made"; a server error or a lost answer leaves it open.
- **Copies are known by the original's id** (`drive_copies`), not by name. Left out, and counted for the team: what
  fewer people may open, also when they have it only for a while; what its owner does not let others copy; what
  cannot be decided. Each belongs to the workspace it was made for: a new workspace gets its own.
  A copy that was moved out, or is another file now, is shown and not made again.
- **A new photo folder reaches the workspace by itself:** the photo job compares it with the one linked.
- **An event that becomes one for members** does not go on with an album shared with guests: neither counted nor
  linked until that is undone in Drive. The database holds the address back while a photo folder is stopped
  (`photo_folder_address`, `store_workspace_files()` – the one way the workspace's list is written); the OC and
  IT get it from `held_photo_folder()`, to undo the sharing. In Drive the shortcut stays.
- **Admin (IT) lists what needs a hand in Drive** (`drive_repairs()`): such albums, and stopped
  workspaces in which an old link may be left. The app deletes nothing there.
- **How soon the app notices a change in Drive:** with the event's next change (under a minute or two), else with
  the hourly count in the two weeks after it; "Check again" in the hand-in looks at once. After that, members'
  events' albums are looked at every week, whatever their age, and every album once after the release
  (`schedule_photo_jobs()`, `checked_at`), a few at a time. "No access" does not count as looked at. IT
  sees the findings, and whether the look keeps up (`album_checks()`). Links in Chat messages already sent stay.
- **The address of a folder in dispute** (same name, or shared with another event) is somebody else's until it is
  decided: only IT, who decide, get it (`folder_candidate()`). Until then the others see only why the
  app stopped. Disputes are on the IT repair list too. The same for a workspace that turns out to carry another
  event's stamp: address and list are emptied in the row (`workspace_address`), the ids of folders and Docs are the
  jobs' alone at any time, and IT gets the address from `held_workspace_folder()`. Errors shown in an
  event leave out Drive's ids; the job keeps them.
- **What a job finds counts only for the folder it looked at.** If somebody decided otherwise in the meantime ("Make a
  new folder"), the job stores nothing and looks again.
- **The workspace is written only while nobody outside the shared drive may open it** (checked at every export,
  compared by who, not by role). Unknown counts as no. Photo folders of public events are not held to this: they
  are often shared with participants, and the app writes nothing into them.
- **The Docs say only what the calendar shows, and how many are on the team;** names are a link into the app.
  Contacts, money, purchases, participants and all free text (debrief, prep steps, materials) stay in the app,
  because free text can hold any of them; the description only once it is published. In the app who reads an event
  goes on reading its debrief (decided 2026-12-26).
- **The Docs of before are only listed** (`drive_old_exports`), neither changed, binned nor offered for copying: they
  were found by name, so nothing proves that the app made them. Nothing is exported again by the migration; a
  workspace gets its new Docs with the event's next change. What happens to the old ones is a step of its own.
- **Two events that shared a folder are both held** until IT says whose it is.
- **The workspace jobs have new names** (`drive.workspace_sync`, `drive.workspace_copy`): in the minutes of a release,
  and after a rollback, the previous version cannot run them and so writes no old Doc. Rehearsed with its real code.
  The photo jobs keep theirs, so the release pauses all jobs (docs/DEPLOY.md, "Releases that change the Drive jobs");
  the migration refuses on production otherwise (`tests/migration`). Staging and local databases say what they are in
  `private.config` and are let through without any of these checks, also while a job runs: their Drive is a fake one.
- **Later release:** the fake Drive's two unique names (the previous version upserts on them), the old job names in
  `lib/jobs/handlers.ts`, `playbook_facts_for_job()`.

## Workspaces by series (2026-12-27)

The workspace drive is sorted by what an event is, not by when it was: `Weekend Trips / Berlin / 2026 WiSe -
2026-10-23 Berlin`. The next team finds all runs next to each other, also without the app. Photos keep
`Public Events / 2026 WiSe / 2026-10-23 Berlin`: there the first question is who may see them.

- **Six fixed categories, read from the top:** Network Events, Internal Events, Weekend Trips (any night away), Hikes,
  Day Trips, Local Events. The app suggests one from audience, type, dates and title; the team decides.
- **Public albums say what kind of event it was:** "2026-11-25 Ballet (Culture)", one of Social, Culture, Sport, Party, Hike,
  Day Trip, Weekend Trip, Social Impact (`lib/albumType.ts`). The Events team can set it on a series; else it follows from the
  place in Drive (trips and hikes first), then from the category: Social impact; Sports, Dance & Yoga → Sport; Party & Nightlife → Party;
  Museums, Festivals, City tours → Culture; every other → Social. Nothing known, internal or network: none. The team decided the
  names on 2026-12-27; Oktoberfest and Spring Festival are Culture. An album gets its type later, or another, only while it
  has the name the app itself wrote (`app_named_id`) and its event takes place or ended at most 14 days ago; names people gave
  and albums of the previous version stay. If somebody's folder has the new name already, the album keeps its name and place and
  the event's page says so (`name_taken`). The Events team reads how many albums may get another name. Workspaces have none.
  A new series for a cause is suggested with "(Social Impact)" at the end, as those in Drive.
- **One list of series, for everything.** What was called "format" (last description, earlier runs, Playbook) and the
  series in Drive were two answers to one question, "Which event is it a run of?". Now there is one, called Series on
  every screen; the table keeps the name `event_formats`. Category (what kind of event), type, "big" and "internal"
  stay: they answer other questions. A hike is a day trip, category Hiking & Outdoors, one series per destination.
  The planner's repeated office hours are "repeated dates".
- **A series has one place in Drive** (`drive_series`, linked by `event_formats.drive_series_id`). Somebody says where once;
  from then on its runs go there without a question, and those that waited go on. A run whose folder lies elsewhere stays there.
  Another series for an event ahead moves its folder, as before. Two series merged: the place goes along.
- **Only events ahead follow their series.** Nothing is made or moved in Drive by itself for one that has started, is over,
  cancelled or imported; the job looks again when it runs, and before it makes a folder. Afterwards the team can note the
  place, but only "Create it now" by the OC or the Events team makes a folder (`asked_for`): no waiting job, retry or change does. When the series is taken away, the place of before no longer counts: the folder
  stays where it lies, and one that was asked for but never confirmed is looked for first.
- **The folder of an event that happens once is that event's alone.** If it comes again after all, its own team says so on
  that event; then the series is there for others to choose.
- **Who may:** the event's OC and the Events team choose and change it, and see before saving from where to where the
  folder moves. A helper may say it once, where nothing is said yet and no other event is concerned. Merging shows which events ahead move.
- **The list from Drive joins nothing by itself.** A series of the same name in the app stops the import until a person has
  said that it is the same event, and the import queues no job.
- **A series is chosen by a person,** when planning or on the Description tab.
  An event that happens once has no series, but a place of its own. The app suggests by name and
  never decides. Until there is a choice no workspace is made: a folder in the wrong place is harder to find than one
  that is asked for. It is asked for on the event's page, in its checklist, as the OC's next step (also in the Chat
  space) and on the Description tab. The photo folder does not wait.
- **The six category folders are set up by their ids** and never made or found by name on real Drive.
- **A series' folder is known by its id** and never taken by its name. If Drive has one of that name, IT
  says whether it is the one; reviewed lists go in with `scripts/drive-series.sql`. A folder is one series' only, and
  can be no event's.
- **A folder made by hand in the series** for the same day, or for the same semester without a day, stops the app
  before it makes a second one (as a folder of the same name always did).
- **Another series chosen:** the same folder moves, if the app put it where it is and nobody more or fewer could open
  it there. **Moved in Drive by hand** into another series: the app follows. That is the way to correct it without IT.
- **Workspaces from before stay in their semester folders** and keep their short names. The app makes no semester
  folders there any more and moves none of the old workspaces, so that whoever sorts them is the only one who does.
- **Another date or semester** renames the workspace in its series; only the album moves.
- **Clean folder names** (`lib/folderName.ts`): a day or semester in the title that is the event's own is left out of
  the folder's name, as it begins with both; so are doubled spaces and separators left over. Another day than the
  event's stays, and the organisers see it on the event's page. Numbers, "(2)", venues, "cancelled" stay. The title
  itself is never changed. Folders that exist keep their names until their event changes.
- **"Event plan and handover" is the team's Doc.** The app makes one for an event ahead that has none, and from then on
  neither writes, locks nor replaces it. If a document of the team looks like one, also in a subfolder, it asks; the team
  can choose any Google Doc of the workspace. Another run's plan is copied only by a button of its own. In the bin or gone: it says so, and makes a new one only when asked. Events that
  are over get none.
- **Before every change the app checks that the series' folder itself is in its category.** If somebody moved a whole
  series elsewhere, its workspaces stop until that is put right.
- **Albums: the app goes by the ids of "Public Events" and "Internal Events".** On real Drive it makes neither. An album
  that is not under its audience's one – moved by hand, also to "Network Events", or because the app could not move it –
  stops: not renamed, counted or linked until that is put right; links people made stay. So does an album that not
  everybody who may open the workspaces may open. The stored path
  is where the album is, not where it should be.
- **No album for an event more than a month ago that has none in the app:** somebody may have made one by hand, under any
  name.
- **Not in this step:** the app does not list semesters or tags, and
  shows no imported editions. It never changes what people put into the folders.

## 2026-12-29 – The series is settled with the idea, never on the event's page

- OCs and helpers were asked which series their event belongs to; it confused them. The event's pages show and ask
  nothing about it any more: not the overview, the Playbook, the description's side box, the checklist or the Chat card.
- `settle_event_series()` settles it when the event is made: an accepted idea, an event added to the plan, a big or
  internal event (HR and the Board could not before), "Run it again". A correction is the Events team's: the month's
  schedule, or Team → Events → Series.
- **Every event is in a series.** The first time nobody knows whether an event comes back, so nobody is asked: it joins
  the series of its name, or starts one. Only the same name joins by itself (a merged series' name leads to the one that
  took it over, `event_formats.merged_into`); for one that looks alike the form asks, because the wrong series brings the
  wrong checklist and folder. A town's name counts only in the same kind of event: the hike there is not the weekend.
  Imported events of the name without a series join along.
- The series page lists those with a single event and no text apart ("Only one event so far"), and asks no text for them;
  the second event moves it up. The description page does not ask about the text after a first event either.
- "Take out" is "Move": to another series, or one of its own. A series started for that one event and left empty is merged
  into the other.
- One picker for series everywhere: what looks like the title first, the rest by category, searched by typing.
- `scripts/clean-test-data.mjs` removes the empty series the tests' events started.
- `choose_event_series()` stays in the database without a page that calls it.
- The staging demo settles its events the same way, so none is without a place.
- The overview: decisions on top, then "Status" with the next step on top, "Good to know" (last run, internal, big event), the
  team, and one card "Manage event" (date, cover, cancelling). Before, each of these was a box of its own.

## 2026-12-29 – Nothing to sort any more

- "To sort" (events without a category, repeats without a series) came from when a series was optional. A new event has
  one from the start and the production import brings its own, so the tab, `sortPastEvents` and `sort_past_events()` went.
- What is left over all the same (an import by hand, a form that broke off) is settled at night by the rule of a new
  event: job `series.settle`, `settleLeftOver()`. It is only queued when there is such an event. One-offs get a series too.
- A series without a category is found on the Series tab ("No category" in the category filter). Setting it there gives it
  to the series' events and ideas that have none; one set by hand stays.
- The other filter: All, Without a text, Planned ahead, Hidden.

## 2026-12-29 – Planning a month: one calendar, one side panel

- The Schedule tab showed the month twice (calendar and list), ideas as bare names, "Add an event" below everything and
  always on the 1st. Now: the calendar with the open ideas beside it (pitch, proposer, who runs it), a "+" on every day,
  and one side panel to add, edit or decide, with the month still in view. The list is a second view, and what phones show.
- An idea dropped on a day opens there and is confirmed; before, it was accepted at once, always for 19:00. The time is that
  of the series' last run. Merge, move and reject are in the same panel, so the Ideas tab is not needed for them.
- The panel says what else is on that day and whether the series is planned already. The calendar also shows what takes
  place outside the month's schedule (big and internal events), and every day of a longer event.
- The title searches earlier events in every form that makes an event, as in the idea form; a pick fills in the series and
  the usual details, never over something typed. The idea form also takes the series of a title typed by hand.

## 2026-12-29 – Notes in the Playbook, carried from event to event

- One free text beside the lists (`event_playbooks.notes`), for what fits neither a task nor an item. The debrief alone
  is not enough: it is the last team's only, and a team that writes none leaves the next one nothing.
- "Copy checklist" takes the note along; it is then the new event's own, to edit. While it is word for word an earlier
  one, the page says where it is from and asks to check it. A note already written is never replaced.
- Lists and note may come from different events: each from the last one that has any, however far back.
- Lists and note are saved apart, so a tick does not write over a note. Every member can read it, and the box says so.
- Not in the Doc "Event plan and handover": that one is for planning a single event, and starts empty each time.

## 2026-12-29 – Chat space and Drive folder in the event's header

- Two buttons in the header, on every tab, for the event's team and the teams. They were lines at the foot of the
  overview's Team card, below the fold, and simply missing while there was nothing to open; that card has them no more.
- Nothing to open yet: a few words say why (`lib/eventLinks.ts`). A folder the app stopped at gives no link, only the way
  to the Playbook, which explains it.
- **The Playbook has no workspace card any more**: no second link, no list of files, no "Refresh", "Create it now" or
  "Copy files" from the last run (that folder lies next to the new one in Drive). Only when somebody has to put
  something right does a warning show there, to the event's team, the Events team and IT. `copyWorkspaceMaterial` and
  its job stay without a button.

## 2026-12-29 – The app's Docs in Drive are not read-only any more

- **Drive refuses new content for a Doc that was locked once**, also 20 seconds after unlocking it (403
  `insufficientFilePermissions`, found by `npm run proof:drive`); one that was never locked can be written over. So the
  exports would have stayed on their first version. They are not locked now, and say at the top that the next update
  replaces what is typed into them. This replaces "read-only in Drive" (2026-12-21).
- Not taken: a new Doc per update (links would lead to the bin); the Docs API (not enabled, untested, and no HTML there).

## 2026-12-27 – Reusing a description

- **"Start from a previous event" copies the words only.** Date, time, place, meeting point and price are the new
  event's own, as the page always said; until now the old time, place and price came along. An event without a place
  takes the earlier one, without its meeting time.
- **Gaps:** a reusable text leaves open what is new each time, as `[fill in: train time]`. A description with such a
  gap can be neither submitted nor approved. Other square brackets are ordinary text.
- **One text per series** (`event_series_texts`, the idea of a template library as in TUMi's app, without its code): the
  words of the template, never date, time, place or price. New runs are offered it first ("Use the … text"); without one,
  the last run's description as before. Events and Comms save an event's description as the text of its series, or edit it
  on the page of the series; members read it. Published descriptions never change with it. Merging two series keeps the
  text of the one that stays, else takes the other's. What organisers need besides (tasks, material, advice from last
  time) stays where it is: on the Playbook.
- **The page of the series has three tabs** (Series, To sort, Categories: `/team/events/formats`, `?tab=`). With 130
  series the list is searched and filtered; a row says only what tells series apart, and opening it shows its text,
  details and runs with what can be done there. "To sort" counts events without a category and repeats without a series.
  Comms opens the page too (from its own, "Series texts"): it changes the texts and reads the rest.
- **After an approval the app asks Comms and the Events team** whether new runs should start from this description
  (2026-12-27; nobody remembered the small link). Only when the words say something else: a filled-in gap is no change,
  and becomes a gap again in the new text. "Keep the old one" is noted per event (`event_series_text_decisions`); the
  next approval asks again. Never by itself: what holds for one evening only would slip in.
- **The series is chosen with the idea** (2026-12-27, replacing the box on the Description tab and before it on the
  Playbook): the idea form has the field, the Events team confirms it when it accepts the idea or adds an event, and may
  start a new series there ("It may come again"). The place in Drive follows from that (`lib/actions/series.ts`); only a
  series without one asks, with a suggestion. What cannot be settled never stops the event: its Overview says so, and
  there the OC and the Events team also correct it.
- **The Playbook keeps its layout** (reviewed 2026-12-27): last time's advice, tasks, things to bring, then what earlier
  runs left. Drive is one card now, the folder with its files; before the event at the top, afterwards below the debrief.
- **Links have a fixed place in a description** (2026-12-27): up to five, each with a name ("Route", "Buy your ticket"),
  under "🔗 LINKS", the last block before "We can't wait to …". The website shows buttons; Chat, pretix, Telegram and ESN Activities the name as
  the link, never the long address. Only web addresses are taken; a series' text keeps its links, or a gap for one.
- **"What happens there?" on the idea cards** (2026-12-27: members' ideas, "Get inspired", the Events team's ideas and the
  idea form): opens the text of the series, else the approved description of the last run. Fetched on opening.
- **"Copy for Telegram / pretix"** beside an approved post (2026-12-27): pretix gets Markdown, Telegram formatted text
  (with the addresses as a fallback). No Instagram button: captions cannot link, and Comms writes them by hand.

## 2026-12-28 – Chat: a real status card, buttons, one thread for the organising; Wrapped is gone

- **The status is a card by default** (`lib/chatStatus.ts`; replaces "Text now, a card when switched on" of
  2026-12-25). Everything once: the title in bold
  beside our icon (not in Google's card header, which takes no formatting), how far the event is, then the facts with "Map" and "See slot" beside them,
  then one line on what another team has to do or answered (Comms' review, Finance, HR's room), the OC's next step
  with the only filled button, and the pages of this stage with the Drive folder. No checklist: the app has it.
- **Messages have buttons** (`ChatPost`): text says what happened, the button what to do. Only the Chat app may send
  cards and buttons, and it may mention people only by id: the app looks the id up among the space's members.
  Direct messages stay text with links, as the Chat app is not in them.
- **Whoever joins later is welcomed too** (`chat.joined`): the welcome mentions the team once, when the space is
  made. Someone who takes a slot, is placed or gets another role after that is mentioned in the main conversation,
  two minutes later, so that a wrong click stays unseen.
- **Where Google refuses** (scope not delegated, app not available) the same goes out as text; an outage is
  retried instead. A status posted as text is replaced by the card as soon as that works. `GOOGLE_CHAT_CARDS=off`
  keeps text.
- **Main conversation or thread:** what everybody has to see stays in the main conversation – welcome, description,
  dropouts, a new date or place, cancellation and the request for it, photos. The organising goes into the thread
  under the status: reminders to the OC, Finance on the budget, rooms, pretix, ESN Activities. All in one thread
  would hide a cancellation from helpers who do not follow it; all in the main one buries the team's own talk.
  pretix and ESN Activities no longer mention @all.
- **No buttons that act inside Chat** ("Take the slot" opens the event page): that needs a public endpoint Google
  calls and its own sign-in checks.
- **Semester Wrapped is removed**, with its page, image, message and `wrapped_me()`. Sugar stays as it is.
- **`public.leaderboard()` is dropped:** without a page since 2026-12-13, but every member could still ask the API
  for everybody's counts. The redirects of old addresses (`/leaderboard`, `/team/reliability`,
  `/team/internal/activity`, `/team/comms/esn-activities`) go too.

## 2026-12-29 – MESA Academy: shorter, and doable without an event

- **Every mission can be finished by every member.** Much of Mission 03 needed an event of one's own
  (My events, Status, Playbook, Hand-in), yet every task counted for the badge. Those steps are now a
  checklist in the Quick Reference, "When you have an event".
- **The big picture comes first** (asked for by the user): the start button leads there, but nothing is
  locked, because a member with a concrete question shouldn't have to click through it.
- **Role paths and "Your first 30 days" are gone** (asked for by the user). Who does what is on the
  big picture, which is one matrix, teams × phases (asked for by the user): the nine stages and the
  list of teams beside it said the same again. Its days come from the timeline setting. Scenarios, XP, bonus tasks, the MESA Ready page and the practice
  studios (except the receipt calculator) went too: the same facts stood in up to six places, and each
  copy went out of date by itself. Old links redirect.
- **Missions are done in the floating guide only** (asked for by the user): it asks a question about
  each task, so there is nothing to simply tick off, and the mission's page only explains. A line
  above the page with a checkbox was tried and dropped the same day.
- **No badges** (asked for by the user). A mission is done or not; finished ones stay finished when it changes.
- **The workshop's surprise challenges are a planned stage now**, "What would you do?", 4 minutes
  before the debrief, with the four that matter in real life. Dropped: thanking a team, wishes for the
  app and the Status steps, which the missions show already. The minutes come from the briefing and
  Missions 01, 03 and 05, so it stays at 40.
- **One picture per mission part, always** (asked for by the user: some parts had one, some were only
  text). It sits between the why and the steps, and its numbers are the steps, so the separate
  captions are gone and the steps are shorter. The calculator stands in for the picture in its part.
  Pages for looking things up have none.
- **Labels are tested.** Text in **bold** must be a label in the app's code
  (`tests/unit/academyContent.test.ts`), so a renamed button fails a test instead of misleading members.

## 2026-12-29 – Roster page: rows instead of cards, a person's month in colour and pattern

- **Built around the Events team's order of work:** what is missing, who can take it, what does this person already
  have, confirm. Events are rows (day, title, OC, helpers); amber is only ever a place that is free. The meter,
  "Staffed" and the wish under every name are gone; each role has a quiet count (`1/2`).
- **One panel on top of the events:** filters, what is missing, the strip of days, re-run and confirm. "1 event has
  nobody" is a filter. The month's header is one line and the steps a slim track, on every page of a month; the
  selector shows the month alone (its list still says what is to do). Six events fit on 1280 × 800.
- **The strip of days** never speaks by colour alone: solid with "OC" = no OC, dashed with "−2" = helpers only, red
  with an icon = nobody, green with a tick = complete, a red corner = someone double-booked. Events on the same day
  also show when they start.
- **A free place opens the list of who can take it**, where the volunteers are (`candidates()` in
  `lib/rosterBoard.ts`): who asked for the role, keenest first, then whoever has least; at the end who is on another
  event then or at their limit. They can still be placed, as before; only the blacklist rules someone out.
- **A picked person colours the month** (`standing()`): filled with a tick = on it, dashed with a star = asked for it,
  hatched with a warning = on another event at that time, flat = the rest. The strip says the same.
- **The volunteers:** "assigned / max" for everyone (`4/–`: gave no limit), quick filters, and people on the blacklist
  in a folded section of their own at the end: they are not "without an event yet".
- **Confirming with gaps stays allowed** (`confirm_allocation()` is unchanged), but is no longer the green button: it
  reads "Confirm incomplete roster" and its dialog lists what is dropped, short of people and double-booked. **Re-run**
  says that it places everyone anew and how many places filled by hand it loses.
- **"Double-booked" means at the same time**, by the allocation's rule (`timesOverlap()`). Two events on one day that
  do not overlap are a note while placing someone, no longer red.
- **Cancelled, dropped and past events need nobody**: they no longer count under "Needs people".
- **Changes show at once.** Before the confirmation they are saved at once, with Undo in the message; Undo also gives
  the OC who made room their role back. What comes back by Undo is a new row that counts as placed by the Events team
  (`source = 'manual'`), so "brought the idea" is read from the idea (`event_fixed_people()`), not from the row. On a
  confirmed roster the change waits 10 s as before, now visible on the event.
- **Names are written out**; only those longer than 32 characters are shortened (`shortName()`), in full on hover, on
  focus, to screen readers and, once picked, in the bar on top. The cross to remove someone comes up on hover and
  focus; without a hovering pointer it is always there.
- Rarely needed things (one more than asked for, non-crucial) are in the row's menu. On phones the volunteers are a
  sheet. The page keeps the app's width.
