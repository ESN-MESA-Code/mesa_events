# MESA Academy – setup and usage guide for the ESN team

**MESA Academy** teaches members the app: first the big picture, then five short missions, and a
Quick Reference for later. A 40-minute workshop, *Operation MESA*, uses the same content.
Signed-in members only; no database tables, no dependencies of its own.

## Where it is

| Page | Route |
|---|---|
| Start: the one next step, the big picture and the five missions | `/academy` |
| The big picture: the month as a matrix, teams × phases, and what runs beside it | `/academy/big-picture` |
| Missions 01–05 | `/academy/basecamp`, `/events`, `/teamwork`, `/money`, `/community` |
| Quick Reference (3 × A4): where do I…?, when you have an event, your money back | `/academy/guide` |
| Glossary | `/academy/glossary` |
| For facilitators: workshop kit, mission cards, presentation | `/academy/workshop`, `/cards`, `/present` |

Entry points: **MESA Academy** in the menu behind your initials, the last first-start step, and
Home's *How MESA events work* card for members who have never had an event. Pages that were merged
(role paths, first 30 days, the page after the last mission) redirect; see `next.config.ts`.

## The rules that keep it short and true

The Academy goes out of date when it repeats the app in detail, and it loses people when it asks
for something they can't do. So (`tests/unit/academyContent.test.ts` checks most of this):

1. **Every member can finish every mission, on any day.** No task needs an event of one's own, an
   open form or a free slot. What needs an event belongs in the Quick Reference
   (`lib/academy/yourEvent.ts`).
2. **A part is small:** at most four steps, one task with a question about it, one question.
3. **`**bold**` is a label exactly as the app shows it**, and nothing else. The test looks each one
   up in the app's code: rename a button in MESA, and it names the text to change.
4. **No numbers the team can change in MESA** (deadlines, amounts). The calculator and the table of
   rules read them from the database.
5. **One place per fact.** On the big picture that is the matrix: a team's work is its row, a stage its
   column, and its days come from the setting in Admin. The missions explain, the Quick Reference is for looking up.

## How it works

- **The big picture comes first.** The Academy's start button leads there until it has been opened
  in this browser, and a mission opened before it says so. Nothing is locked, and members who are
  in the missions already aren't sent back.
- **A mission** is a page of folded parts; the first unfinished one is open. A link to a part
  (`/academy/teamwork#hand-in`) opens it.
- **Missions are done in the guide**, the card floating at the bottom of the window
  (`components/academy/MissionBar.tsx`). A part's button starts it; it goes along into MESA, asks
  about one thing at a time, shows where it is (*Show me*) and leads to the next part. The mission's
  page only explains: there is nothing to tick or answer on it.
- **A task always has a question** (`ask`). Where the answer depends on the day ("Is a form open?"),
  every answer is right and gets its own reply. The calculator's answer comes from the rules in force
  (`ticket.ts`).
- **A page with a bar of its own at the bottom** marks it `data-page-bottom-bar`, so the guide moves up.
- **Progress** is in the browser's localStorage (`lib/academy/store.ts`, `progress.ts`), nothing on
  the server; another device starts empty. A finished mission stays finished, also when it changes
  later. There are no badges and no points.

## What the ESN team fills in

Everything only you can know is in **`lib/academy/config.ts`** and shows as an orange
**“To fill in: …”** box until set (in the Academy, the guide and the workshop kit):

- `receiptDropOff` – where members hand in paper receipts (set 2026-12-26: the office).
- `contacts` – who to ask and how (Chat space, e-mail), per topic: app, roster, money, internal events (set 2026-12-26: the teams' mailboxes).
- `generalHelp` – optional general help address.
- `getInvolved` – how a member joins a team (set 2026-12-26: the positions are elected). Shown on
  the big picture, at the end.

The QR code and the address on the guide come from `APP_BASE_URL`; when it is a local address the
guide says so in red – print it from the live MESA.

## Changing the content

| What | File in `lib/academy/` |
|---|---|
| Missions | `missions.ts` |
| Big picture: teams, phases, steps, what runs beside the month | `bigPicture.ts` |
| Quick Reference: where do I…? / when you have an event | `quickReference.ts` / `yourEvent.ts` |
| Glossary | `glossary.ts` |
| Workshop / slides | `workshop.ts` / `presentation.ts` |
| Contacts, receipt drop-off | `config.ts` |

## Screenshots

**Every mission part has exactly one picture, in the same place and shape:** why → picture → steps →
the guide. Marker 1 in the picture is step 1, marker 2 step 2; steps without a marker come last, with
a dot. The one part without a picture is the one with the calculator, which stands in its place. Pages
for looking things up (big picture, Quick Reference, glossary, cards) have no pictures.
`tests/unit/academyContent.test.ts` checks all this for the missions. A new part therefore needs an
entry in `SHOTS` in the script.

They are the real app with the demo data (fictional people), cut around the markers, whose positions
are measured, so they stay on target after a retake:

```bash
npm run seed:staging                 # demo data, local stack only
npm run dev:local -- -p 3111
node scripts/academy-screenshots.mjs # → public/academy/*.webp + lib/academy/shots.json
ACADEMY_SHOTS_ONLY=home,expenses node scripts/academy-screenshots.mjs
```

`scripts/academy-crawl.mjs` records the text and links of every page per persona, useful to check
the content after a redesign (`SUPABASE_URL` for another local stack, for both scripts).

## Running Operation MESA (40 minutes)

**Recommended: on the practice site (staging).** Everyone gets a **practice
account** there: `/staging` → access code → *Get my practice account* (docs/STAGING.md, "Workshops –
practice accounts"). It is a demo member with an event of their own next month, so nobody needs a
Google account and nobody edits someone else's event. With it the room does the real steps on demo
data – an idea, the volunteer form, a description, an expense, a sugar note. The facilitator plays the Events team, an OC and Finance there,
in a private window through the shared roles of staging's demo sign-in (*Events team*, *OC (organiser)*, *Finance
team*), and shows MESA's real screens: close the form, run the allocation, confirm the roster,
the event day (attendance list, cash box, sign-off, feedback, hand-in), *Paper receipt
received*, *Approve*, *Mark checked*. Nothing of this is code of its own – it is MESA as it is.

**Equipment: one laptop and one projector**, the projector as an extended screen (not
mirrored). The laptop shows the presenter view (notes, clock, Next) to the facilitator only. The
projector holds two full-screen windows: the slides, and the private window with the demo
sign-in. Slides most of the time; when a stage says *You play …*, bring the private window to
the front (Alt+Tab / Cmd+Tab), click through MESA, then back to the slides. With only one
screen: mirror it, skip the presenter view, and run from the printed kit.

`/academy/workshop` (the Workshop kit) is for preparing and printing: equipment, checklists
(the week before, on the day, afterwards), the schedule and the script on paper. The script is the presenter view's (`lib/academy/presentation.ts`)
– one source, so the kit and the projector never disagree.

1. On the day, a few hours before: Admin → Demo data → *Reset demo data* on the practice site
   (the Language Café's attendance list closes 24 hours after its start – not the day before). Try the shared
   roles and *Get my practice account* once. The access code opens both: say it in the room, never
   put it on a slide, and change `STAGING_ACCESS_CODE` afterwards. At most 60 practice accounts.
2. On the day, on the practice site: Academy → Workshop kit → **Presenter view**, then
   *Open the slides* and move that window to the projector (**F** = full screen). → / ← or a
   clicker move both windows; the presenter view has the notes, the clock, what to play as the
   Events team, the OC or Finance, and the answers to the situations. The first slide's QR code leads to
   `/staging` when you present from the practice site (elsewhere to `/academy`).
3. Schedule: briefing 2 · big picture 3 · Missions 01 3 · 02 7 · 03 4 · **03 part 2, the event
   day and the hand-in, 8** · 04 4 · 05 2 · **What would you do? 4** · debrief 3 = 40 minutes. In part 2 you're the demo OC
   (Chloe): the room signs in to her Language Café's attendance list from the QR code on the
   projector and gives it feedback; you show the cash box, the sign-off, the Feedback tab and the
   hand-in.
   *What would you do?* is four situations from real life (`CASES` in `presentation.ts`): finding an open
   slot, dropping out, tickets on a trip, a receipt that isn't paid. → shows each one, then its answer.
4. Afterwards: *Reset demo data* again (it removes the practice accounts), and the new access code.

**Without the practice site:** run it read-only on the live MESA with the mission cards
(`/academy/cards`), which only look at things; instead of playing a team, show the mission's screenshots in the Academy. Nobody submits anything real.

Either way: **everyone on their own phone, no teams.** On the practice site the steps are
personal – everyone is OC of their own practice event (Mission 03), only people who submit the volunteer
form can be placed on another one, and the attendance sign-in, the feedback and the expense are each on one's own account; and people learn
the app by pressing the buttons themselves, not by watching a driver. Stuck people raise a hand or open
the mission in the Academy; with 30–40 people, a second person who did the Academy beforehand
walks around. The room stays in MESA
the whole time – the tasks are on the projector; the Academy is for when someone is stuck, and
for afterwards. Debrief with *What did you discover? What will you use MESA for most often? What
is still unclear?*, then a **shout-out: who helped you today?** People who miss it do the
same missions at `/academy`.

**No scoring (a deliberate change from the original brief, which asked for scoring).** With
30–40 people, a facilitator who also presents and plays three teams can't keep
score, and a score sheet nobody keeps is worse than none. The workshop rewards helping with the debrief's shout-out.

**To check before the first workshop:** press *Get my practice account* on the deployed staging site
from a phone. The room does not need Google there – staging has no real Google connection.

The presentation keeps its position in the browser (two windows of one laptop share it); it
stores nothing on the server.

## Tests

- `tests/unit/academyContent.test.ts`: the rules above, links, pictures, progress.
- `tests/unit/academyPresentation.test.ts`: the workshop adds up to 40 minutes.
- `tests/e2e/academy.spec.ts`: a member without an event finishes all five missions in the guide;
  the big picture first; redirects; the calculator; the slides; every page at 375 px. It writes
  nothing to the database.
