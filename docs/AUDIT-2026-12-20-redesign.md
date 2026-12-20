# UX/UI audit and redesign plan – 2026-12-20

Audit of the member app (not the public website) before the product-wide redesign. Inspected on
the local development stack with the staging demo data (`npm run seed:staging`, the same personas
and data as the staging site), signed in through the local test sign-in. Screenshots at 1440 px
and 390 px with Playwright.

## 1. Pages and routes

| Area | Routes |
|---|---|
| Home | `/` |
| My events | `/me`, event pages `/events/[id]` (Overview, Description, Attendance, Cash, Hand-in, Feedback), duties `/office-hours/[id]`, internal events `/internal/[id]`, check-in `/checkin/[id]` |
| Expenses | `/me/reimbursements`, `/me/payout` |
| Volunteer | `/volunteer` (the month's form), `/volunteer/duties` (office hours & Stammtisch) |
| Ideas | `/ideas` |
| Calendar | `/calendar` (month / list, filters, subscribe) |
| Sugar | `/sugar`, `/sugar/new` (also as a dialog), `/sugar/t/[team]`, `/sugar/u/[member]`, `/wrapped`, `/profile` |
| Team | `/team/shared`, `/team/events` (+ cycles: ideas, form, roster, schedule, descriptions, hand-in; formats), `/team/comms` (+ pretix, todo, esn-activities), `/team/finance` (+ budgets, claims, policies, cash, batches), `/team/internal` (+ roster, rooms, activity), `/team/esn-activities`, `/team/reliability` |
| Admin | `/admin`, `/admin/sugar`, `/admin/demo-outbox` |
| Outside the shell | `/login`, `/staging`, `/confidentiality`, `/welcome`, `/kiosk/[id]`, `/checkin-screen/[id]`, `/event/[token]`, `/feedback`, legal pages |

## 2. Roles inspected

Member (Hannah), OC (Chloé), Helper (Kwame), Events team (Amara), Comms (Sofia), Finance (Priya),
Board (Elif), Admin (Nadia). Navigation differs only in the **Team** menu: every member has the
same seven personal items; team pages appear by role (Board sees all teams read-only, the
executive board gets Team dashboard and ESN Activities). Home adds "Waiting in your teams" for
team members only. Permissions are enforced in the database (RLS) and on each page; the
redesign changes none of them.

## 3. Findings

P0 = broken / blocks a task · P1 = major UX problem · P2 = important improvement · P3 = polish.

### Navigation and information architecture
- **P2** Home's "Coming up in MESA" shows only internal events (team bowling, first-aid course);
  the ESN events of the week – the core of the community – never appear on Home unless the
  member has a slot to claim.
- **P2** Four different tab styles for the same job (page sections): underline (event page,
  Finance, cycles), a white pill bar (Volunteer, Comms), segmented control (Sugar, Calendar). A
  member cannot tell a tab from a filter.
- **P3** Active nav item is a slightly lighter rectangle on the blue bar, close to the hover
  state; the badges are small orange discs with low contrast to the bar.

### Visual hierarchy
- **P1** Home has no overview: the greeting line is small, and the first thing on screen for a
  newcomer is a wide text-heavy "How MESA events work" card. Counts (to-dos, open slots, team
  queues) are spread over three cards.
- **P2** To do rows look alike: the volunteer form (deadline, action) and the soft "Pass some
  sugar on" invitation have the same weight. No deadline chip unless within 48 h.
- **P2** Help wanted rows are text only (no date block, no place, no category), with a light
  outline button that reads as secondary.
- **P2** "Waiting in your teams" lists figures without a total or a status; the team colours are
  tiny 10 px squares.
- **P3** Page titles are 24 px everywhere; section headings vary between 16 and 18 px; secondary
  text uses gray-500/600 interchangeably.

### Consistency
- **P2** Buttons: `rounded-md` primary buttons next to `rounded-lg` CTA spans and `rounded-full`
  Sugar buttons; outline buttons hover to blue text only. The Sugar page's magenta button is the
  only coloured primary.
- **P2** Badges mix bordered and borderless tints (green/amber/red have borders, gray/blue not).
- **P2** Inputs use `rounded-md`, gray-300 borders and the cyan focus ring; buttons use the same
  cyan ring – the only cyan on most pages.
- **P3** Grays are Tailwind's neutral grey against a blue-tinted page background (#f4f5fa), so
  borders and muted text look slightly warm/dirty next to the brand blue.
- **P3** Empty states differ per page (dashed card with icon on My events and Expenses, plain
  centred text in `EmptyState`).

### Workflows
- **P2** Events → claim a slot: Home's button says "View and claim" and leads to the event page,
  where claiming happens – fine, but the row gives no hint of place or time of day on phones.
- **P3** Volunteer form: six-option scale shown twice per event (OC, helper) – long page (2,200
  px for five events) but deliberate (allocation needs both); kept.
- **P3** Expenses: three summary cards in a different style from the Home figures.
- Local data only: the Events-team persona had lost its role after an E2E run synced the fake
  directory (empty locally); re-seeding fixed it. Staging seeds the fake directory, so it is not
  affected. Not a product bug.

### Accessibility
- **P2** Focus ring is cyan (#00AEEF) on white: about 2.6:1 – visible but below the 3:1 for focus
  indicators. On the blue bar it is fine.
- **P2** Secondary text in gray-400 (`text-gray-400`) appears for metadata (dates in tabs, hints):
  2.9:1 on white, under 4.5:1.
- **P3** Help wanted's amber "Needs 1 helper" at 12 px: 4.9:1, passes; kept.
- Good: landmarks, `aria-current`, labelled badges, reduced-motion handling are in place.

### Mobile
- **P2** Home on 390 px: the orientation card (≈ 430 px tall) pushes To do below the fold.
- **P3** The bottom tab bar's active state is a colour change only.
- No horizontal overflow found on the inspected pages.

## 4. Plan

Stage 1 – **design tokens** (globals.css): the brief's palette (primary #303783, secondary
#484CA6, page #F4F5FA, ink #171B2C, muted #697080, border #E9EAF0, accent #F39A3C), a
blue-tinted grey scale so every existing `gray-*` class follows, one focus ring (secondary
blue), card shadow tokens. Figtree stays (the brand's font, comparable to Inter).

Stage 2 – **primitives**: Button (rounded-lg, secondary/soft variants, pressed state), Badge
(one tint style), inputs (rounded-lg, softer border, primary focus), PageHeader (28–30 px
title), EmptyState (icon, title, text, action), StatCard; tabs: page sections use `TabBar`
everywhere (Volunteer and Comms move to it), segmented controls stay for view switches.

Stage 3 – **navigation**: clearer active pill, hover, refined badges, active indicator on the
phone tab bar.

Stage 4 – **Home**: greeting by time of day with date and subtitle; three figure cards (to do,
open volunteer slots, waiting in your teams – real counts); "Your priorities" with icon, title,
detail, deadline chip, status and action (volunteer form featured, sugar soft); Help wanted with
date blocks, place, category colour and people needed; team overview with a status dot, total
and explanation; "Coming up in MESA" as a week-grouped timeline with ESN events and internal
events; 2 : 1 layout, single column on phones with priorities first.

Stage 5 – **other pages**: Volunteer and Comms tabs, Expenses figures as StatCards, Calendar
toolbar, Sugar header – via the shared primitives.

Stage 6 – QA: typecheck, lint, unit tests, E2E tests touching Home/navigation, screenshots
before/after per role and width.
