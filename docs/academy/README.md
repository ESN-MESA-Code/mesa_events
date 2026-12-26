# MESA Academy – setup and usage guide for the ESN team

**MESA Academy – Operation MESA** · *Your mission. Your team. Your MESA.*

An onboarding experience inside MESA: five hands-on missions anyone can do alone, a 40-minute
facilitated workshop on the same missions, role paths, a glossary and a printable Quick
Reference. Signed-in members only (like every MESA page); no database tables, no new
dependencies.

## Where it is

| Page | Route | For |
|---|---|---|
| Landing: the welcome with the one next step, the five missions as a route, badges, what comes after; facilitators' material set apart | `/academy` | everyone |
| MESA Ready: after the fifth mission – badges, what you can do now, the next step in MESA, your paths | `/academy/complete` | everyone (shows what's left until then) |
| Your first 30 days: optional steps from the first event to the first idea | `/academy/first-30-days` | everyone, optional |
| The big picture: the life of one event in nine stages, then one month of events, every team in it | `/academy/big-picture` | everyone |
| Missions 01–05 | `/academy/basecamp`, `/events`, `/teamwork`, `/money`, `/community` | everyone |
| Choose your path (Helper, OC, Events, Comms, Finance, HR, Board, IT) | `/academy/paths`, `/academy/paths/<id>` | after the missions; the member's roles are recommended first |
| Glossary | `/academy/glossary` | everyone |
| Quick Reference Guide (3 × A4, QR code) | `/academy/guide` | print / save as PDF, or read on a phone |
| Workshop kit: equipment, checklists, schedule, the script on paper, surprise challenges | `/academy/workshop` | facilitators |
| Mission cards, read-only (phone and print) | `/academy/cards` | the workshop without the practice site |
| Presentation mode: presenter view, and the slides window for the projector | `/academy/present`, `/academy/present/screen` | facilitators |

Entry points: **MESA Academy** in the menu behind your initials (every member, phone and laptop),
and **“New here? Take the MESA Academy”** in Home's *How MESA events work* card (members who
have never had an event). Share `/academy` in the welcome message to new members.

## The order: an event's life (2026-12-26)

The missions, the workshop and the big picture follow one event from start to end:

| Mission | Stage of the event |
|---|---|
| 01 Your Basecamp | orientation: Home, the news, your first start |
| 02 From Idea to Team | idea → the month and its Calendar → event page → volunteer form → roster and open slots → duties |
| 03 Teamwork Makes MESA Work | the team → who does what → description and price → (can't make it) → event day → hand-in and participants' feedback → Playbook |
| 04 Follow the Money | rules → register a receipt → follow the claim to the payout |
| 05 Make MESA Better | thank-you → feedback on the app |

The missions kept their ids (`events`, `community`, …), so links, ticks and badges stay. Proposing an
idea moved from 05 to 02; `lib/academy/store.ts` (`MOVED`) carries its ticks along. A part that moves
to another mission later goes into that list too.

## How it works

- **Each mission** has the same parts: briefing, objective, the words you'll meet, then 2–7
  **workflows**, each as *A · Why it matters → B · How it works (steps + annotated screenshot) →
  C · Try it yourself → D · What happens next → E · Quick check*; then a knowledge check with
  instant feedback, troubleshooting, a bonus challenge, *Mission accomplished* and *What's next*.
- **Navigation inside a mission**: on a laptop a sticky sidebar lists the mission's sections
  (briefing, each part, scenarios, knowledge check, the end) with what's done and where you are;
  on a phone a one-line bar under the header does the same and opens the list. Each part shows
  its own “2 of 3 done”; the end of the mission lists what's left, with links.
- **Scenarios** (`lib/academy/scenarios.ts`, 2026-12-21): short real situations per mission –
  joining an event, dropping out, your own money, talking with your team, finishing an event,
  an event that ran before … – as *What would you do?* choices, *Put in order*, *Match* and *Find
  it on the screen* (the real screenshots' markers become buttons). A wrong answer says why and
  links to the part that explains it; a right one says why it matters. Practice only: nothing in
  MESA is touched. They count for the badge (+20 XP each).
- **Screenshots** can be enlarged (*Enlarge*: a dialog with the picture full size, its markers and
  legend). Parts whose phone layout differs have an *On a phone* note.
- **Practice is labelled honestly**: *Explore* (read-only in MESA), *Real action* (a real step
  members take anyway, with how to undo it), *Practice studio* (in the Academy; nothing is saved
  or sent).
- **Practice studios** run MESA's own code: the **description studio** uses the house template,
  its checks and the 4,096-character limit (`lib/description/template.ts`); the **receipt
  studio** uses the reimbursement rules in force, read from the database
  (`lib/academy/rules.ts`); the **sugar studio** shows Sugar's own visibility texts. The idea and
  sugar studios add Academy tips, marked as such.
- **Progress** (ticks, right answers, bonuses, badges, XP) is kept in the browser's
  localStorage (`lib/academy/progress.ts`) – no account data, nothing on the server. Another
  device starts empty; *Start over* (landing page → How the Academy works) clears it. XP rewards
  doing and understanding (task 10, right answer or scenario 20, bonus 30), never speed. Five
  badges, then **MESA Ready** and its page. Badges are stored once earned (`earned`), so adding
  content to a mission never takes one away: progress saved before badges were stored gets them
  from what earned a badge back then (tasks and checks; `earnedBadges` in `progress.ts`).
- **The mission guide** (`components/academy/MissionBar.tsx`, in the app layout): *Do these in
  MESA* (or a task's *Open*) opens MESA in the same tab, and a small card at the bottom of every
  app page walks through the part: what it is for, then each task – a question with feedback on
  every choice, a number it checks (the receipt rule), or your own words followed by what to
  compare them with; **Show me** rings the spot on the page; a *Good to know* tip once done; at
  the end what happens next. *Back to the mission* returns to the explanations, × closes it.
  The questions are in `lib/academy/guide.ts` and only restate what the missions say. It reads
  only the browser's Academy state (`lib/academy/store.ts`, a copy of the part's tasks and
  questions, so the card loads no mission texts); with nothing started it renders nothing, and it
  is hidden on the Academy's own pages. It skips tasks already ticked (and says so), shows the
  tasks as steps with how many are left, links a wrong answer to the mission's explanation, can
  be **minimised** to a small pill (kept across pages), and on a phone says in words where a thing
  is when *Show me* can't point at it (`phone` in `guide.ts`). Pages with their own bottom bar mark
  it `data-page-bottom-bar` (volunteer form, Playbook save, idea form, Sugar board); the guide
  lifts itself above it, so neither covers the other.

## What the ESN team fills in

Everything only you can know is in **`lib/academy/config.ts`** and shows as an orange
**“To fill in: …”** box until set (in the Academy, the guide and the workshop kit):

- `receiptDropOff` – where members hand in paper receipts (set 2026-12-26: the office).
- `contacts` – who to ask and how (Chat space, e-mail), per topic: app, roster, money, internal events (set 2026-12-26: the teams' mailboxes).
- `generalHelp` – optional general help address.
- `getInvolved` – how a member joins a team (set 2026-12-26: the positions are elected). Shown on
  *Your first 30 days*.

The QR code and the address on the guide come from `APP_BASE_URL`; when it is a local address the
guide says so in red – print it from the live MESA.

## Changing the content

| What | File |
|---|---|
| Missions (text, steps, tasks, checks, cards) | `lib/academy/missions.ts` (`**bold**` is the only markup) |
| Role paths (never repeat a mission: link the part with `recap`, keep only what the role adds) | `lib/academy/paths.ts` |
| Glossary | `lib/academy/glossary.ts` |
| Scenarios | `lib/academy/scenarios.ts` |
| Your first 30 days | `lib/academy/first30.ts` |
| The big picture (teams, phases, steps) | `lib/academy/bigPicture.ts` |
| Workshop (schedule, script, practice-site setup, challenges, scoring, debrief) | `lib/academy/workshop.ts` |
| Presentation (slides, notes, what the facilitator plays) | `lib/academy/presentation.ts` |
| Placeholders | `lib/academy/config.ts` |

Rule of thumb: **name only what the app shows**. When MESA changes a button, page or rule,
update the content and retake the screenshots.

## Screenshots

Real screenshots of MESA with the demo data (fictional people only), annotated with numbered
markers whose positions are measured, not drawn – so they stay on target after a retake:

```bash
npm run seed:staging                 # demo data, local stack only
npm run dev:local -- -p 3111
node scripts/academy-screenshots.mjs # → public/academy/*.webp + lib/academy/shots.json
ACADEMY_SHOTS_ONLY=home,expenses node scripts/academy-screenshots.mjs
```

The `playbook` shot is taken as Kwame, OC of the demo's next Board Game Night (its last run left a
playbook). Members who have not yet seen the first-start step are sent to `/welcome` first, so
Kwame needs `onboarding_completed_at` set on the local stack for that shot.

**The event's Playbook (main, 2026-12-21)** is in Mission 03 ("For the next team: the Playbook",
with a check question and a troubleshooting entry), in the OC path (before you start, and the
debrief after the hand-in), in the Events team path (give an event its format), in the glossary
(Playbook, Debrief, Drive workspace), on the big picture's hand-in step and in the workshop's
event-day stage (one tip from the room for the debrief).

`scripts/academy-crawl.mjs` records the text and links of every page per persona – useful to
check the content after a redesign. The pictures are served as files behind the sign-in (the
image optimiser cannot fetch them there), with a half-size copy for phones.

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
(the week before, on the day, afterwards), the schedule, the script on paper, the surprise
challenges and the score sheet. The script is the presenter view's (`lib/academy/presentation.ts`)
– one source, so the kit and the projector never disagree.

1. On the day, a few hours before: Admin → Demo data → *Reset demo data* on the practice site
   (the Language Café's attendance list closes 24 hours after its start – not the day before). Try the shared
   roles and *Get my practice account* once. The access code opens both: say it in the room, never
   put it on a slide, and change `STAGING_ACCESS_CODE` afterwards. At most 60 practice accounts.
2. On the day, on the practice site: Academy → Workshop kit → **Presenter view**, then
   *Open the slides* and move that window to the projector (**F** = full screen). → / ← or a
   clicker move both windows; the presenter view has the notes, the clock, what to play as the
   Events team, the OC or Finance, and the surprise challenges. The first slide's QR code leads to
   `/staging` when you present from the practice site (elsewhere to `/academy`).
3. Schedule: briefing 3 · big picture 3 · Missions 01 4 · 02 7 · 03 5 · **03 part 2, the event
   day and the hand-in, 8** · 04 4 · 05 3 · debrief 3 = 40 minutes. In part 2 you're the demo OC
   (Chloe): the room signs in to her Language Café's attendance list from the QR code on the
   projector and gives it feedback; you show the cash box, the sign-off, the Feedback tab and the
   hand-in.
4. Afterwards: *Reset demo data* again (it removes the practice accounts), and the new access code.

**Without the practice site:** run it read-only on the live MESA with the mission cards
(`/academy/cards`): where a card says “open the dialog”, people press *Cancel*; instead of
playing a team, show the mission's screenshots in the Academy. Nobody submits anything real.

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
score, and a score sheet nobody keeps is worse than none. The game elements live in the
self-guided Academy, where they count themselves (badges, XP, missions complete – never speed);
the workshop rewards helping with the debrief's shout-out.

**To check before the first workshop:** press *Get my practice account* on the deployed staging site
from a phone. The room does not need Google there – staging has no real Google connection.

The presentation keeps its position in the browser (two windows of one laptop share it); it
stores nothing on the server.

## Tests

`tests/e2e/academy.spec.ts` (part of `npm run test:e2e`): every page opens from the profile
menu, progress completes a mission and survives a new visit, checks give feedback, the receipt
studio computes from the rules in force (€14.50 ticket as helper → €7.25; museum on a weekend
trip without pre-approval → €0), the description studio shows MESA's checks, the guide has
three pages, a QR code and marked placeholders, the big picture shows every team and links to
the missions, the slides window and the presenter view follow each other, and every page fits
375 px. `tests/unit/academyPresentation.test.ts`: 40 minutes, the missions in order, next/back. The spec writes
nothing to the database.

See `QA.md` for the full QA report and `DISCOVERY.md` for the verified feature map.
- The workshop slides carry the ESN MESA brand mark (the pretzel and the Figtree wordmark of `components/BrandMark.tsx`, scaled to the slide), a footer with the slide number, and the pretzel's four colours along the bottom edge.
