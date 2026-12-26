# Final review before production – 2026-12-26

> **Later the same day** (branch `chore/before-start`): the grey text, the month slide, the hand-in reminder
> and the unreliable live-list test below are fixed. The pages and Academy missions listed as not looked at
> were: 92 pages each in Chrome, Firefox and WebKit (Safari's engine), and the workshop was played through on
> a local staging build. The ESNcard page has its picture. Real phones, real Google and real Chat are still open.

Branch `review/final-sweep`, from `feat/before-production` (086f3fc). Local only: nothing was pushed,
deployed, or tried against real Google. Decisions: `docs/DECISIONS.md`, "Final review before production".

## 1. Can it go live?

**Yes for the code, once the hand-check list (section 5) has passed on real Google.** No blocker is left
in what could be tested locally. The list is not a formality: the Chat, Drive and Calendar calls were
checked against Google's API descriptions and against fakes, never against Google, and the worst bug
found here (people who left stayed in the Chat space) was one the fakes could not show.

## 2. Fixed

| What was wrong for the user | How bad | Commit | Test |
|---|---|---|---|
| People who dropped out, were replaced, or no longer belong would have **stayed in the event's Chat space** and read on, while the app recorded them as gone: the address used is not the one Google documents, and its 404 was read as "not a member". Not confirmed against Google. | high | 125ceac | unit google; `check:google` now adds, removes, adds |
| **A moved event told nobody** (only the pinned message was edited): helpers come on the old day. The space kept the old date in its name; the description kept the old date without a warning. | high | 9a13822 | db chat; e2e phone-and-moves |
| After the roster nobody could change an event's **time**; the date of a trip or internal event not at all. HR and the Board could not cancel, move or remove their own internal events. | high | 9a13822 | db internalEvents; e2e phone-and-moves |
| Finance could approve **more than the receipt** says (a comma in the wrong place). | high | 61f72d0 | db reimbursements |
| **Bad reception at the event:** the attendance form said "This link may be invalid", or "TypeError: Failed to fetch". | high | 4b8da8a | e2e phone-and-moves |
| Without a connection, any button replaced the page with an error, and typed text was lost. Pages that fail had no error page. | medium | 4b8da8a | e2e phone-and-moves; the error page looked at once by hand |
| **Every month page of the Events team scrolled sideways on phones** (556 px too wide). | medium | 4b8da8a | e2e phone-and-moves (34 pages at 375 px) |
| On phones the Calendar's Subscribe / Google Calendar panel lay under the tab bar: its button could not be pressed. | medium | 5c2527c | e2e phone-and-moves |
| OCs of trips, specials and internal events were never reminded of the description. | medium | 9a13822 | db remind |
| A published description somebody deleted in Chat made every later version fail for good. | medium | 9a13822 | db chat; unit google |
| A photo or workspace folder deleted in Drive left a dead link; an event that moved kept its photo folder with the old date. | medium | 5c2527c | db photos (photo folder; the workspace folder has no test of its own) |
| Two events with the same name and time: the second would get no Chat space (Google refuses the name). | medium | 9a13822 | unit google |
| Typed text could break a message's formatting or mention everybody (`<users/all>` in a reason). | medium | 9a13822 | unit chatMessages |
| Board meetings were missing in the calendars of Events, Comms and Finance, who see them in the app. | low | 9a13822 | db googleCalendar |
| Chat wording: long raw addresses (now links with words), "due … after that it is late" days after the deadline, "let's talk here" in a direct message without Finance, outdated budget messages, trip dates, "Next: Hand-in complete". | low | 9a13822, 4b8da8a | unit chatMessages, chatStatus |
| The attendance form's name and country fields had no labels for screen readers; iPhones zoom into small fields. | low | 4b8da8a | e2e phone-and-moves (labels); the zoom was not tested on an iPhone |
| "0/2 helpers" for an OC whose roster is not confirmed yet; squeezed icons and texts; `*` in the website's calendar entries; heads cut off on "Get involved"; the demo newcomer started on "Public". | low | 4b8da8a, 9205f79 | unit googleCalendar; the rest by eye |

The fakes now refuse what Google refuses (`lib/google/rules.ts`), so tests and the demo find such messages.

## 3. Not fixed

- **The morning after an event** the space gets "please upload your pictures" (@all) and, within a quarter
  of an hour, the OC's reminder of the hand-in, which asks for much the same. Suggestion: Admin →
  Settings, first hand-in reminder 2 days after the event instead of 1. Left alone: it is a setting.
- **While migrations are applied and the old app still runs** (the time of the build and upload; the
  deploy guide says about a minute; after a failed deploy, until the next one):
  - saving a risk notice on the attendance page fails with "The risk notice is written in the event's
    description" (read in the old code, and the database's refusal is tested);
  - new job kinds (`chat.status_card`, `chat.event_changed`, `calendar.enrol`) fail with "No handler" and
    are retried for about half an hour, so they catch up unless the deploy takes longer – then Admin →
    Background jobs → retry;
  - the old app forgets people without removing them from the space. The sync of existing spaces therefore
    waits 15 minutes; a drop-out in exactly these minutes has to be removed by hand.
  - Everything else in the old app keeps working, as far as reading its code against the migrations shows.
- **Already in production's test space(s):** whoever was "removed" before this fix may still be in there,
  and the app no longer knows. Remove them by hand, or delete the test space.
- **The website's ESNcard page has no photo yet** (`public/site/photos/esncard.jpg`): a plain orange field.
- **Light grey small text** (`gray-400` on white) is below the WCAG contrast of 4.5:1. It is used for side
  remarks; changing the token changes every page. Suggestion: darken it after the launch.
- **The "One month of events" slide** has very small text for a projector.

## 4. What was looked at, and what was not

- **Pages:** nearly every route opened with demo data at 375, 768, 900 and 1280 px and measured (sideways
  scrolling, nameless buttons, unlabelled fields, console errors, headings). About 45 of them were also
  **looked at** as pictures, mostly at one width. Not opened by hand: `/sugar/u/…`, `/sugar/t/…`, single
  Academy paths, the Academy missions Money and Make MESA Better, a big event's planning page.
- **Roles:** all ten personas for their own pages. Team pages were requested as nine roles on the staging
  build; that run had lost the Events role (the database tests replace demo roles) and the helper stopped at
  the first-start steps. The end-to-end and database tests cover access for all roles.
- **Journeys driven by hand:** newcomer's first start on a phone; practice account from the access code to
  its event; the roster board's search for someone without an answer; the Google Calendar switch; the first
  slides (1–6 of 11, on the development server, not staging). The other journeys ran in the end-to-end tests and were otherwise read, not clicked
  through: idea → form → roster, claims, cash box, hand-in, Comms review, budgets, ESN Activities.
- **Academy:** Mission 01 and 02 read in full, 03 in part; 04 and 05 not. Not every named button compared.
- **Chat:** every message and both states of the status card rendered on a local page that **imitates**
  Google Chat, wide and narrow. Card, pin, markup and calendar fields checked against Google's API
  discovery documents of today.
- **Not done:** real phones, Safari, Firefox, screen readers, keyboard-only use; load; two people editing at
  once by hand; Google's error answers in the middle of a job beyond the existing tests.

## 5. Only checkable for real

| Do | You should see |
|---|---|
| Delegate the scopes (`docs/DEPLOY.md`), then `npm run check:google -- --member you@esnmesa.org` | All ticks, above all "added, removed and added again" |
| The check's Chat space, on a computer and a phone | The pinned message, each line on its own, bold title, a link with words |
| With `GOOGLE_CHAT_CARDS=on`: the same check | A card with icons and buttons, posted by the app and pinned |
| Production: a test event, confirm its roster | Space with OC, helpers, Events, Comms, HR, Board – no one else; status message pinned; one hello |
| Let a helper drop out | They are no longer in the space; the OC gets a direct message |
| Event page → Change date or time | After 2–3 minutes: one message with the new and the old date; the space is renamed |
| Approve its description | Lists line by line, @all; edit and approve again: the same message changes |
| Photos: `DRIVE_PHOTOS_FOLDER_ID` = the drive itself | `Public Events/2026 WiSe/<date title>`, no second "Public Events" inside |
| `GOOGLE_CALENDAR_SYNC=on`, wait an hour | "MESA Events" in Google Calendar with coloured entries; move an event: it moves within minutes; turn it off: it is gone |
| Attendance page of an event on production | The QR code, in the card and full screen; scan it with a phone camera: the form opens |
| Sign in on that form on an iPhone | The page does not zoom when you tap a field |

## 6. Test results

On 3d75f57, the last commit with code (after it only this report changed):

| Check | Result |
|---|---|
| lint, typecheck, `gen:actions --check` | clean |
| unit | 890 passed |
| database | 4169 passed |
| end-to-end (production build) | 141 passed, 1 skipped (the organiser's part of the attendance test on the phone project, on purpose) |
| bundle | 20 passed |
| end-to-end (staging build) | 9 passed |

**One test is unreliable:** `tests/db/attendance.test.ts`, "live list (realtime)". It failed in two of the
complete database runs of this review, one of them while the disk quota for `/tmp` was used up, and passed
in the others. The cause was not found; the shared realtime container was not restarted. The attendance
page also fetches every 15 seconds, so the OC's list stays right without it.

The baseline before any change: 880 unit, 4160 database, 135 end-to-end (2 skipped), 20 bundle, 9 staging, no failure.
