# MESA Academy – product discovery (Stage 1)

What MESA really does, checked on 2026-12-20 against the code (branch `academy`, from `1fbac56`)
and the running app with the staging demo data (`npm run seed:staging`, fictional members),
signed in as the demo personas (Member Hannah, OC Chloé, Helper Kwame, Comms Sofia, Finance
Priya, Treasurer Mateo, HR Ines, Board Elif, Admin Nadia). `scripts/academy-crawl.mjs`
records every page's text and links per persona; the Academy's wording follows it.

## Stack

Next.js 16 (App Router, React 19, TypeScript, Tailwind 4 tokens in `app/globals.css`,
shadcn-style primitives in `components/ui`), Supabase (Postgres + RLS, Auth with Google
Workspace sign-in), Google Chat and Drive through a job queue. Brand font Figtree; the brief's
palette is already the app's tokens (`esn` #303783, `esn-secondary` #484CA6, page #F4F5FA,
`accent` #F39A3C).

## The brief's features, mapped onto MESA

| Brief says | In MESA | Notes |
|---|---|---|
| Dashboard / Home | **Home** (`/`) | "What's next for me": greeting with the next event, three figures (Your to-dos, Open volunteer slots, Your upcoming events), **Your priorities**, **Help wanted**, **Coming up in MESA**; team members also **Waiting in your teams**; an *On duty now* / *Happening now* card while something runs. New members without events see "How MESA events work". |
| My Events | **My events** (`/me`) | Events, office hours and Stammtisch where the member is OC or helper, grouped by when, each with its next step. |
| Event discovery and details | **Calendar** (`/calendar`: Everything / ESN events / Internal / Mine; Month / List; Subscribe) and the **event page** (`/events/[id]`: Overview, Description, Attendance, Cash, Hand-in, Feedback) | Team, open slots, Chat space link, Status (Before / On the day / After). |
| Volunteer opportunities | **Volunteer** (`/volunteer`): *ESN events* (monthly form), *Office hours & Stammtisch* (duties), *Trips & big events* | Form: per event OC and helper keenness (No … Top choice), how many events; **submit once, then locked** (Events can clear). Duties: Help / Drop out up to 48 h before. Big events: "I'd like to help", Events picks. Open slots: *Claim the OC slot* / *Claim a helper slot* on the event page, with a confirmation. |
| Expenses | **Expenses** (`/me/reimbursements`) and the event's **Hand-in → Receipts** | Register receipt (What for, Amount paid, Paid to, Date of purchase, Note) → suggested reimbursement from the rules in force. **The paper receipt (Beleg) is mandatory; no photos are stored.** Claim steps: Registered → Paper receipt received → Checked → Paid / Rejected. *Expense not for an event*; payout details (IBAN or PayPal) once. A claim can be **withdrawn** by its owner until Finance has the paper receipt. |
| Teams | No "team page" for ordinary members. The **event team** (OC + helpers) and its **Google Chat space**; position teams have pages under **Team** (Events, Comms, Finance, HR, Team dashboard, ESN Activities, Admin). | The Chat space includes Events, Comms, Finance, Treasurer, the executive board and the Vice President (`CHAT_SPACE_ROLES`). |
| Team tasks and responsibilities | Per event: **Status** on the Overview and the **next step** on My events / Home. OC vs helper duties. | No generic task manager exists – the Academy does not invent one. Comms has *Advertising to-dos*; Finance a *To do* list. |
| Calendar | **Calendar**, plus a personal revocable iCal feed (*Subscribe*). | |
| Sugar | **Sugar** (`/sugar`, `/sugar/new`): thank-you notes to a member or a team; public/private, signed/anonymous, drawing; reactions; report. **Semester Wrapped** (`/wrapped`). | Anonymous public notes wait for the recipient's OK; only HR sees a reported anonymous author. Visibility of notes on the website: **Profile & visibility**. |
| Ideas | **Ideas** (`/ideas`): Propose an idea (Title, Pitch, Category, Type, Date, OCs needed, Helpers needed, up to five partners), **Get inspired**, withdraw. | Proposer is OC by default; statuses *Waiting for Events*, accepted, merged, *Not this time* (with the Events team's note). |
| Notifications | **No in-app notification centre.** Badges in the navigation (Volunteer: form waiting; Sugar: new notes), Your priorities on Home, **Google Chat** messages in event spaces (welcome, roster changes, cancellation, photo reminders, published description) and **Chat direct messages** from MESA (OC reminders; Sugar: thank-you nudge after an event, digest, Wrapped – when switched on). | The Academy says this plainly. |
| Profiles and settings | Menu behind the initials: name, e-mail, roles, **Profile & visibility**, Sign out. Payout details on Expenses. Calendar feed under Calendar. | |
| Additional | **Feedback** button in the header (ideas/wishes and problems → IT, shown on Admin). First start: **Confidentiality** rules, then **How visible do you want to be?** Public **How was it?** feedback page for participants. Attendance with QR code, kiosk, cash boxes. | |

## Roles and permissions

Roles come from Google groups (`lib/roles.ts`); the database enforces them (RLS) and pages check
again. Every member has the same personal navigation; team pages appear by role.

| Role | Can (verified) |
|---|---|
| Member | Home, My events, Expenses, Volunteer, Ideas, Calendar, Sugar; claim open slots; propose ideas; register receipts for own claims |
| OC (per event) | Description (submit for Comms review), Pricing, Attendance (QR, sign off), Cash, Hand-in (photos, report, who was missing, receipts); decide whether an under-staffed event runs; ask to cancel |
| Helper (per event) | Event page and team; check-in help; own receipts; drop out |
| Events team | Team → Events: cycles (ideas → schedule → form → roster → descriptions → hand-in), formats, big events; clear a volunteer response |
| Comms | Team → Comms: events by stage, review/approve descriptions, pretix pages, advertising to-dos |
| Finance / Treasurer | Team → Finance: budgets, claims, cash boxes, payout batches; Treasurer alone edits the rules and pre-approves weekend-trip further expenses |
| HR / Vice President | Team → HR: semester calendar of internal events, duty roster, room bookings; Sugar queue (HR) |
| Executive board / Board | Team dashboard (members, reliability, attendance), ESN Activities; Board sees every team page read-only |
| Admin (IT) | Admin: feedback, role groups, settings, jobs, backups |
| Newbie | A member; Home shows progress towards membership; helps at duties (an OC must be a member) |

## Safe for a new user during onboarding

Read-only and safe: every page view; opening folds and tabs; opening a confirmation dialog and
pressing **Cancel**; the Academy's practice studios (they save nothing).

Real, but expected of members and undoable: subscribe to the calendar (revocable), propose an
idea (withdraw while waiting), take a duty (drop out up to 48 h before), send sugar (author may
delete within 24 h per the spec – **not verified in the UI**), submit the volunteer form
(**final** for the month), claim a slot (drop out afterwards), register a real receipt (withdraw
until Finance has the paper receipt), send app feedback.

Never during a workshop **on the live MESA**: drop out of real events, submit the volunteer form
"for practice", register practice receipts, cancel events. On the **practice site** (staging, demo
data) these are exactly the exercises – *Reset demo data* puts it back.

## Not verified / flagged

- The Events-team demo persona (Amara) lands on **No access** on the local stack: an E2E run
  synced the fake directory and removed the role (noted in `docs/AUDIT-2026-12-20-redesign.md`;
  staging seeds it). Not a product bug; the Events path is written from the code and the
  persona description, not from a live screenshot.
- Possible bug: Hannah's Home names a **cancelled** event as "Next: Sunday Brunch …" while My
  events marks it *Cancelled*.
- Minor copy bug: on `/sugar/new` before a recipient is picked the help text reads "Shows on
  them's public board" (`composeHelpText` with the fallback name "them").
- Sugar Chat digest cadence and the "delete within 24 h" rule come from the spec; the Academy
  only says MESA "may" message you.
- Where paper receipts are handed in physically, and whom to contact per topic: not in the app –
  placeholders in `lib/academy/config.ts`.
- The production address of MESA is configuration (`APP_BASE_URL`); the guide's QR code uses it.
