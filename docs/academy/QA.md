# MESA Academy – QA report (2026-12-20)

Tested on the local stack with the staging demo data, dev server and a production build
(`node scripts/build-local.mjs`), headless Chromium via Playwright.

## Automated

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| ESLint on all Academy files and the two touched components | clean |
| `npm test` (unit) | 56 files, 798 tests passed (4 new: `academyPresentation.test.ts`) |
| Production build | passes; all eight Academy routes built. One warning, from `lib/site/og.tsx`, existed before this work |
| `tests/e2e/academy.spec.ts` (5 tests) | all pass: entry from the profile menu, every page 200, unknown mission 404, wrong/right answer feedback, a mission completed and remembered on a new visit, receipt studio maths against the rules in force, description studio checks and preview, guide pages + QR + placeholders, every page ≤ 375 px wide |
| axe-core (WCAG 2.1 A/AA + best practice), 12 pages × 1440 px and 390 px | no violations (after fixing heading order and keyboard access to three scroll areas) |

The rest of the E2E suite was **not** run: it resets test data in the local database another
session was using. Run `npm run test:e2e` before merging; the Academy changes only two existing
components (a menu link and a link in Home's orientation card), and no existing test refers to them.

## Manual / scripted

- **Every page at 1440 × 900 and 390 × 844** (member persona): HTTP 200, no console errors, no
  sideways scrolling. Overflow fixed during QA: the What's next button on Mission 02, the mission
  chips' scroll strip and the wide tables. The cause was scroll containers without `position:
  relative`, which let the overflow escape to the page.
- **Personas**: the Academy opens for Member, OC, Comms, Finance, Treasurer, HR, Board and Admin;
  Helper (Kwame, who has not finished MESA's first start) is sent to MESA's visibility step first,
  as on every page. *Choose your path* recommends Helper + OC for everyone, plus each team's path
  through MESA's own `hasRole` (every position counts as executive board, so position holders also
  get the Board & executive board path).
- **Progress**: ticks, answers, bonuses, badges, XP and *Continue with Mission NN* survive a
  reload and a new visit; *Start over* asks inline and clears.
- **Knowledge checks**: radio groups with keyboard support; feedback in an `aria-live` region
  says why, not only whether, and does not rely on colour alone (icon + "Correct" / "Not quite").
- **Screenshots**: 15 real screenshots of the demo data, markers measured from the page; every
  marker was found. Phones get a half-size image. No real people, credentials or access codes are
  shown.
- **Print**: Quick Reference = exactly **3 A4 pages**; mission cards = 3 pages (two cards per
  page); workshop kit = 7 pages, with challenge answers. App header, tab bar and Academy navigation
  are hidden in print. The **QR code decodes** to `<APP_BASE_URL>/academy` (tested: decoded with
  zbar from the printed PDF).
- **Contrast** of the colours the Academy adds: lowest text pair 4.51:1 (bonus label on
  white); all text ≥ 4.5:1 at its size. Focus rings come from the app's `focus-visible` styles.
- **Workshop timing**: 3 + 4 (big picture) + 4 + 6 + 4 + 8 (event day and hand-in) + 4 + 4 + 3
  = 40 min, the same in the printed schedule and the presentation (unit test). Each mission card has 4 actions that are
  read-only in MESA, or open a dialog and press *Cancel*. Not yet tried with real participants –
  see below.
- **Big picture** (`/academy/big-picture`): six teams × six phases at 1440 px; a list by phase at
  390 px; each step opens its details with a link to its mission (E2E). On the slide it scales
  to fit (all six rows and the month bands visible at 1600 × 900).
- **Presentation mode**: presenter view and slides window follow each other both ways (buttons,
  ←/→, Page Up/Down for clickers, jumping in the plan), surprise challenges show and close on the
  slides (E2E); the presenter view fits 390 px. Its facilitator steps name MESA's real buttons
  (*Close form now*, *Run allocation*, *Confirm roster*, *Paper receipt received*, *Approve*) and
  the demo sign-in's roles (*Events team*, *Finance team*), checked in the code.
- **Event day and hand-in** (Mission 03, OC and Helper paths, workshop part 2), checked against
  the code and three new screenshots of the demo OC's running Language Café (Attendance, Cash,
  Hand-in): QR sign-in and *Sign in on this device*, *Sign off & close sign-ins* with the headcount (else
  the list closes 24 h after the start), the cash box's five steps and *Mark checked* by Finance,
  the hand-in steps, the event report's fields, *Copy message* and ratings from 3
  responses on the Feedback tab.
- **Practice-site steps for the room**, checked against the code: any member can register an
  *Expense not for an event*; the reset (*Reset demo data*) opens a month's volunteer form.

## Remaining issues and limits

| | Issue | Status |
|---|---|---|
| ESN input | Where paper receipts are handed in; contacts for IT, Events, Finance, HR | Orange *To fill in* boxes until set in `lib/academy/config.ts` |
| ESN input | The QR code points at `APP_BASE_URL`; locally that is localhost | The guide warns in red; print it from the live MESA |
| Not verified | Sugar's Chat digest cadence and the 24-hour delete window (spec only) | The Academy says MESA "may" message you; it doesn't promise a deletion window |
| Not verified | The Events-team view as a live screenshot (the local persona lost its role through an E2E sync) | The Events path is written from the code; retake screenshots on staging |
| Not tested | A real 40-minute run with participants | Do one dry run with 2–3 volunteers before the first workshop |
| Not verified | Google sign-in for the room on the deployed staging site | Try it with your own account before the first workshop; the demo sign-in alone can't host a room (shared accounts) |
| Design limit | A workshop changes the practice site's demo month (form closed, roster confirmed) | *Reset demo data* before each workshop |
| Product (not Academy) | Home "Next:" names a cancelled event (Hannah's Sunday Brunch) | Reported, not changed |
| Product (not Academy) | `/sugar/new` says "Shows on them's public board" before a recipient is picked | Reported, not changed |
| Design limit | Progress lives in one browser; another device starts empty | By design, so no database or account changes are needed |
| Maintenance | Screenshots and wording drift when MESA changes | `node scripts/academy-screenshots.mjs` retakes them; markers follow the elements |
