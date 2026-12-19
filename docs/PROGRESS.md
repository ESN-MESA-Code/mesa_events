# Progress – Phase 1 (local only)

## Round 2026-12-19 (part 2): Comms to-do list, soft deadlines, simpler Together, small demo (branch `feat/org-simplification`)

Status: **implemented and checked locally; not committed.** Decisions: `docs/DECISIONS.md`
("2026-12-19 (part 2)"). Migrations `20261219001200`–`001500`; `supabase:reset` applies all.
Checks: unit 776 ✓; DB 3717 ✓ (one realtime timing test flaky); E2E 100 passed, 1 skipped, 1 flaky
(public-form live list, passes on repeat).

| Item | What changed | Tests |
|---|---|---|
| Comms | Posting schedule, Telegram, content list, picture library removed; `events.pretix_url`; "Advertising to-dos" (`comms_todos`) and the to-dos in each event's row on Comms by stage; Home: posts due today | DB: publishing, rls; E2E: team-months |
| Cycle | No auto-cancel at the description deadline; deadlines may move; late events marked | DB: lifecycle, cancellation, remind; Unit: checklist |
| Together | Constellation, Quilt, show mode removed; one visibility setting; reaction counts refresh | DB: appreciation, together; E2E: together, sugar |
| Demo data | 23 members, 4 months, budgets, rooms, pretix links, to-dos | DB: staging; Unit: stagingSignIn |
| Fix | `site_events_rows` lost the website's read grant in `001200` (re-revoked) – grant kept now | DB: appreciation, feedbackCovers |

## Round 2026-12-19: Simpler Finance, budgets, rooms, duties, roles, backups (branch `feat/org-simplification`)

Status: **implemented and checked locally; not committed.** Decisions: `docs/DECISIONS.md`
("2026-12-19 – Simpler Finance, budget approval, rooms, duties, roles, backups"). Migrations
`20261219000100`–`20261219001100`. Checks: unit 822 ✓, DB 3847 ✓ (2 date-dependent demo-seed checks and a realtime timing test flake), E2E (Next.js 16.5.3): 104 passed and 1 skipped in the full run; the last failing step (IBAN shown grouped) passes after its fix.

| Item | What changed | Tests |
|---|---|---|
| Roles | Executive board = every position + `executive` group; new `board` role (`GROUP_BOARD`) reads every team's data; 15 policies and 6 functions moved from `executive` to `is_board()` | DB: rls-matrix (Board column), orgSimplification; Unit: nav |
| Finance | Ledger, imports, categories, budget lines, planned balance, reports removed; claims, payouts, cash boxes and budget review stay | DB: internal, reimbursements; Unit: internal |
| Budgets | `event_budgets`, `save_event_budget`, `review_event_budget`, Chat post on review; Comms' approval waits for an approved budget; Budget panel on the event, Finance → Budgets | DB: orgSimplification, descriptions, advertising |
| Description | Six stages with error counts, "All on one page", Back / Next | Typecheck, lint (no e2e yet) |
| Rooms | `room_requests`, `request_room`, `cancel_room_request`, `handle_room_request`; request from the description's location; HR planner → Room bookings; booking writes location and venue | DB: orgSimplification |
| Duties | `take_duty`, `drop_duty` (48 h), newbie never OC (trigger), `set_duty_guide`; Volunteer → Duties; guide link on the roster | DB: orgSimplification; Unit: orgSimplification |
| Membership | `my_membership`, `member_activity` membership columns; check on Home / Volunteer; dashboard filter | DB: orgSimplification; Unit: orgSimplification, internalAttendance |
| Team dashboard | `/team/shared`: Members, Reliability, Attendance (`attendance_overview`, CSV); old pages redirect | DB: orgSimplification |
| Attendance | Answers required in `sign_in` and the form; notice 2026-12-19 with the funding reason – **board review needed** | DB: attendance; Unit: legal, feedback |
| Website | Event pages show their pretix page's text (`lib/site/pretixText.ts`), DB description as fallback | Unit: orgSimplification |
| Backups | `lib/backup/*`, job `backup.export` nightly, Drive + local folder, `backup:now`, `backup:restore`, Admin → Backups | DB: orgSimplification; restore round trip checked by hand (59 tables, 0 mismatches) |

## Round 2026-12-13: Appreciation M2 – participant feedback and event covers (branch `feature/appreciation-feedback`)

Status: **implemented and checked locally; e2e spec written, not run** (behind the `appreciation`
flag; covers are not behind it). Decisions: `docs/DECISIONS.md` ("2026-12-13 – Participant
feedback (M2) and event covers"). Migration `20261213002000_appreciation_feedback_covers`.
Screenshots: `docs/appreciation/screenshots/feedback/` (375 and 1440 px).

| Item | What changed | Tests |
|---|---|---|
| Attendee key | Self check-ins make / reuse a random key (`lib/feedback/attendeeKey.ts`: localStorage + cookie `mesa_attendee_key`, SameSite=Lax, 400 days, Secure on https) and send it to `sign_in`; never on the kiosk; "Not you?" forgets it | Unit: feedback; E2E: feedback |
| Notice | One line (`legal/form-attendee-key.en.md`) in the data processing box while the flag is on; `notice_version` 2026-12-13 (without the line: `notice_version_without_key` 2026-10-23); privacy notices EN/DE section 3a; `DATA_PROTECTION.md` 2.2a and open points 15–16 – **board review needed** | Unit: feedback, legal |
| Success screen | "You're checked in!" + "Tomorrow, open this page again…" + button to `/feedback` | E2E: feedback, public-form |
| `/feedback` | Public page under `app/(internal)/feedback` (no nav, 480 px column, tinted): recognised cards (face scale saves on tap, then "What could be better?", thanks to Whole OC / OC first names, Sign as, public checkbox, Send, done state), already-rated list with Change, all caught up + upcoming events link, unrecognised picker (event → name search → claim, honeypot, friendly rate limits) | Unit: feedback; E2E: feedback |
| Event Feedback tab | `/events/[id]/feedback` for the OC and executives: average + distribution from 3 responses, unverified apart, comments, "Copy WhatsApp message", participant notes waiting for an OK (approve / decline); tab dot when notes wait | DB: feedbackCovers; E2E: feedback |
| Loaders / RPCs | `sugar_event_pending(event)`, `sugar_participant_waiting(event_ids)`; `lib/feedback/notes.ts`: `loadEventParticipantNotes`, `loadParticipantNotesWaiting` (for Home) | DB: feedbackCovers |
| Event covers | Public bucket `event-covers` (5 MB, JPEG/PNG/WebP/AVIF), `events.cover_image_path`, `set_event_cover()`, storage policies (OC, Events, Comms), `site_events.cover_image_url`; upload panel on the event overview; `lib/public-data` resolves the path against the Supabase URL | DB: feedbackCovers; Unit: feedback |

## Round 2026-12-14: Appreciation M1 – Sugar notes (branch `feature/appreciation-sugar`)

Status: **implemented and checked locally at 375 and 1440 px; e2e spec written, not run**
(shared database). Behind the `appreciation` flag. Decisions: `docs/DECISIONS.md`
("2026-12-14 – Sugar notes (appreciation M1)"). No migrations. Screenshots:
`docs/appreciation/screenshots/sugar/` (`scripts/sugar-screenshots.mjs`; `*-before.png` = the
functional pass without the paper polish).

| Item | What changed | Tests |
|---|---|---|
| Compose | `/sugar/new`: page on phones, 560 px dialog on desktop (intercepted into the `@modal` slot of the member layout); To combobox over members and teams, last 6 events as chips, message with counter from 400, drawing pad, visibility and signature switches with the spec's help texts, prefill `?to=member:…\|team:…&event=…`, friendly MS429/MS430 texts, unsaved-note confirm (app dialog) on Esc/backdrop/Cancel; "Sugar sent" toast, a paper note flies to Sugar with an ESN-colour burst | Unit: sugarUi; E2E: sugar.spec.ts |
| Drawing pad | SVG 358×150, `touch-action:none`, perfect-freehand streamlining, quadratic-midpoint stroked paths that are already canonical (`sanitizeSugarSvg` leaves them unchanged), 5 colours, Undo, Clear, "Describe your drawing" (≤120) | Unit: sugarDrawing |
| Boards | `/sugar` (Public / "Private · only you", "Also on" teams, "Waiting for your OK"), `/sugar/u/[memberId]`, `/sugar/t/[team]`; paper note cards (4 tints, ±1.5° tilt, grain, hover lift), drawings redraw their strokes when scrolled into view, open-note dialog, menu with Report (reason) / Hide / Delete own (24 h); masonry 2/3/4 columns, 20 a page, Load more + infinite scroll, skeletons, `#note-<id>` deep link, `markSugarSeen`, warm empty-state illustration | Unit: sugarUi; E2E |
| Reactions | Heart, clap, laugh, sparkle (lucide); optimistic, `aria-pressed`, "Heart, 9", pop + count tick, who reacted on hover / long-press; unused ones behind a "+" | E2E |
| Admin queue | `/admin/sugar` (Board, HR): reported notes with the author and reasons (Keep / Remove), participant notes awaiting approval; cards on phones, table on desktop; in the team nav | – |
| Home | Unread pill, To do capped at 3 + "See all", "Latest sugar" card (8 s crossfade, pauses on hover/focus, none with reduced motion, `aria-live` off), `{/* QUILT_THUMBNAIL_SLOT */}`, 2:1 columns on desktop | E2E: review.spec.ts adjusted |
| Navigation | Ranking and `/leaderboard` gone (redirects to `/together`; DB untouched); Sugar (heart, unread badge) and Together; "Thank someone" in the header (desktop) and floating (phones), not on `/sugar/new` | Unit: nav; E2E: internal.spec.ts |
| Onboarding & profile | `/welcome` "How visible do you want to be?" once for members without `onboarding_completed_at` (three range sliders with preview); `/profile` with name, email, roles and `#visibility` (saves on change) | Unit: onboarding; E2E |

Checks: `npm test` **792 passed** (53 files; new: sugarUi, sugarDrawing, onboarding, nav
updated – 24 tests in these four), `npm run typecheck` and `npm run lint` clean.
`tests/e2e/sugar.spec.ts` (8 tests) written, not run.

## Round 2026-12-14 (2): Public website – light look, calendar, descriptions (branch `feature/appreciation`)

Decisions: `docs/DECISIONS.md` ("2026-12-14 – Public website: light look …"). This round replaces
parts of the rounds below: Together is on the public website only, the sugar button is on the
Sugar page only. The pictures in `docs/appreciation/screenshots/together/` still show the old pages.

| Item | What changed | Tests |
|---|---|---|
| Look | White pages with ESN-colour glows, photo beside the headline, colour logo at 84–104 px, Partners and FAQ in the menu | E2E: public-site.spec.ts |
| Events | Month calendar with agenda, filters apply to both, phones: tap a day; week list below | Unit: siteMonth; E2E |
| Event page | Description from its fields (plan, bring along, good to know), pretix button, ticket bar on phones | Unit: siteDescription; DB: appreciation; E2E |
| App | Together page removed, "Present Together" for executives, sugar reminder in To do | Unit: sugarReminder; E2E: together, sugar |

## Round 2026-12-14: Appreciation M3/M4 – Together (branch `feature/appreciation-together`)

Status: **implemented and checked locally; e2e spec written, not run** (behind the `appreciation`
flag). Decisions: `docs/DECISIONS.md` ("2026-12-14 – Appreciation: Together"). Migration
`20261213003000_appreciation_together_ui`. Screenshots and clips: `docs/appreciation/screenshots/together/`
(`node scripts/together-screenshots.mjs` against a dev server).

| Item | What changed | Tests |
|---|---|---|
| Quilt `/together` | One column per week, patches by date (family colours, OC dots / helper rings, stitches per check-in up to 150, dashed future weeks), month axis + Today, detail panel (desktop side panel, tablet below, phone bottom sheet), View as list, semester switcher, legend popover on phones; stitch-in on scroll, hover/focus lift with preview | Unit: together (layout, weeks, labels); E2E: together.spec.ts |
| Constellation `/together?view=sky` | Seeded d3-force layout, a spanning tree per event (OC hub), category lines, week slider + Play (0.7 s/week), newest week brighter, star card ("Connected to N people through"), stardust (brighter for returning people), countries strip; pan/zoom (wheel, pinch, drag, keys), animated camera, twinkle; phones get the Quilt | Unit: together (tree, layout stability, dust, connections) |
| Thumbnail | `components/together/QuiltThumbnail.tsx` (server): last 10 weeks, 2 squares/week + "+n", line "N events so far, made by M helpers and OCs" | Unit: together |
| Show mode | `/show/setup` (audience, reorderable slides, speed, window, Start fullscreen, Copy link); `/show` player (1920×1080 stage, crossfade, count-ups, Quilt stitching in with Ken Burns, notes with drawings replayed, spotlights, Constellation playing, closing with QR codes; Wake Lock, cursor hide, keys, 5-minute refresh kept in memory); `/show/data`; public links HMAC-signed, 24 hours (`SHOW_LINK_SECRET`) | Unit: together (settings, playlist, notes, signed links); E2E: together.spec.ts |
| Semester Wrapped `/wrapped` | Story pages on phones (tap through), card with stat reveal, archive (`?semester=`), "opens on" before the last two weeks; Share as image → `/wrapped/image` (1080×1920 PNG, next/og), Web Share on phones, download on desktop | Unit: together (texts) |
| Notifications | `send_appreciation_notifications()` every 15 min (pg_cron): thank-you nudge the day after (one per member and day), Sunday digest (counts only), "Your Semester Wrapped is here." once per semester, participants' notes waiting → OC; handlers in `lib/jobs/appreciation.ts`; unreachable members skipped | DB: together |
| Data | `together_details()` (end time, returning people, country codes per event; members only) | DB: together |

## Round 2026-12-13: Appreciation foundation (database, privacy, public site views)

Status: **implemented and tested locally; no UI yet** (behind the `appreciation` flag). Decisions:
`docs/DECISIONS.md` ("2026-12-13 – Appreciation foundation"). Migrations
`20261213000100_appreciation_foundation` … `20261213000600_appreciation_staging`.

| Item | What changed | Tests |
|---|---|---|
| Feature flag | `app_settings.appreciation` (off), `feature_enabled()` for anyone, `lib/features.ts` with `FEATURE_APPRECIATION` override | DB: appreciation; Unit: appreciation |
| Visibility | Quilt / Constellation / screens levels and the onboarding step on `profiles`; `set_my_visibility()`, `complete_onboarding()`, `my_visibility()`; actions in `lib/actions/visibility.ts` | DB: appreciation |
| Sugar notes | Tables without direct access; board, latest, pending, unread, reactors, teams, admin queue; send, hide, approve/decline, delete own (24 h), react, report, resolve; rate limits; canonical SVG drawings (`lib/sugar/svg.ts` + check constraint); actions in `lib/actions/sugar.ts`; loaders `lib/sugar/load.ts` | DB: appreciation, RLS matrix; Unit: sugarSvg |
| Participant feedback | `participants.attendee_key` (new optional `sign_in` argument), `event_feedback`; open/recent events, names (First L.), claim, submit with thank-yous to the OC, summary (from 3 responses), anonymising after the semester; `/api/feedback`, `lib/feedback/*` | DB: appreciation |
| Together | Views `event_contribution`, `event_attendance_stats`, `semester_attendance_stats`; `together_data()`, `wrapped_me()`; loaders `lib/together/load.ts`; semesters and family colours (`lib/appreciation/*`) | DB: appreciation; Unit: appreciation |
| Public site | `site_events`, `site_notes`, `site_semester_stats`, `site_quilt` for anon; `show_data()`; event slugs and the Events team's `public_hidden`; `/feedback`, `/api/feedback`, `/show` public paths | DB: appreciation; Unit: securityHeaders |
| Demo data | Flag on, visibility mix, notes (drawings, private, teams, anonymous pending, reported), reactions, participant thank-yous, ratings, browser keys | DB: staging |

## Round 2026-12-13: Public website (branch `feature/public-site`)

Status: **implemented and checked locally; e2e spec written, not run** (shared database being
migrated). Decisions: `docs/DECISIONS.md` ("2026-12-13 – Public website"). Deployment:
`docs/website/DEPLOY.md`. Design: `docs/website/02-public-website-design.md`.

| Item | What changed | Tests |
|---|---|---|
| Host routing | `PUBLIC_SITE_HOSTS` → allowlisted pages rewritten to `/site/…`, rest 404, 405 for other methods, no session; `/site/…` preview on the app host | Unit: siteRouting (allowlist, deny list, methods, preview, CSP) |
| Layouts | Internal app moved into `app/(internal)/`; website root layout in `app/(public)/` (static, own CSP and headers) | typecheck, lint |
| Data | `lib/public-data/`: anon, cookieless reads of `site_events`, `site_notes`, `site_semester_stats`, `site_quilt`; `[]` / `null` on errors | ESLint boundary rule |
| Pages | Home, Events (week groups, no-JS filters, past folded), event pages (.ics, share, OG image, How was it?), Together (`noindex`), ESNcard with partners and deals, Get involved, About, Contact, FAQ, Code of Conduct (placeholder), Satzung, Impressum, Datenschutz (review note), 404, sitemap, robots | E2E: public-site.spec.ts (not run) |
| Photos | Photo slots with required alt text, drop-in folder, next/image AVIF/WebP + blur, colour-field placeholders, star fallback for event covers, bento gallery, photo banners | Unit: sitePhotos |
| Screenshots | Every page at 375 / 768 / 1440 px | `docs/website/screenshots/` |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **746 passed** (49 files) |
| `npm run lint`, `npm run typecheck` | clean |
| `npm run test:e2e` | not run (the local database is shared and was being migrated) |
| Public host by hand (`Host: site.localhost:3102`) | all pages 200; `/login`, `/api/jobs/run`, `/calendar`, `/site/events` 404; website CSP present; AVIF from the optimiser; optimiser refuses other paths (400) |

Not done / limits: `feature/appreciation` (the `site_*` views) is not merged yet; at times the
local views answered, at times anon got `permission denied` or the views were missing, so the
pages were checked with and without data. Photos, partner logos, the Code of Conduct text and
some copy are placeholders (`TODO(content)`).

## Round 2026-12-14: Finance – bank statements, planned balance, calmer pages

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-12-14 – Finance:
bank statements …"). Migration `20261214000100_bank_import`.

| Item | What changed | Tests |
|---|---|---|
| Bank import | CSV export of Sparkasse online banking: preview, overlapping exports, no IBANs stored; payouts of claims and transfers from PayPal set aside | Unit: bank; DB: payments |
| Planned balance | Actual money − already promised = planned balance, on the Overview and its own page with every item in it; budget lines can be set aside | Unit: financeMoney |
| Finance pages | Five groups; payments and claims by what has to be done; ledger one view at a time; settings folded | E2E: monthly-cycle, review |
| Demo data | A bank import; no "Stammtisch float" box | – |

## Round 2026-11-03 (2): Home, My events, Reimbursements, office hours as duties, attendance, the planning timeline

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-11-03 (2) –
Home, My events and Reimbursements apart"). Migration `20261103000300_internal_attendance`.

| Item | What changed | Tests |
|---|---|---|
| Home | "Waiting for you" with everything that needs the member (event happening now, next steps overdue / due within a week / undated, open form, payout details, paper receipts, open slots), "Nothing waiting for you ✓" when empty; panels My events (next three not already waiting) and Coming up in MESA; team queues hide zero figures ("All clear ✓"); timeline, open-slots card and the "submitted" alert gone | Unit: needsYou; E2E: Home per role, OC's next step, volunteer form |
| My events | Sections Today, To do, Coming up, To finish, Done (folded); each event with its next step, attendance when live, helper info, open receipts; nothing else (one column) | Unit: sectionEvents; E2E: review, meeting |
| Reimbursements | Own page `/me/reimbursements` and its own item in the navigation, with the payout details (`/me/payout` redirects); open claims by event, paid and rejected folded | E2E: monthly-cycle |
| Claim card | Amount that counts on the right, one status line with progress dots instead of four amount columns and four step chips (Reimbursements, hand-in) | Unit: claimState |
| Navigation | Home, My events, Reimbursements, Volunteer (while a form is open), Ideas, Calendar, Leaderboard | Unit: nav |
| Office hours | Duties (OC / helper at office hours and Stammtisch) in My events and on Home with a cash box step; the overview page and its nav item are gone (`/office-hours` redirects to the Calendar’s internal events); own duties left out of Coming up in MESA | Unit: myDuties; E2E: internal |
| Calendar | Subscribing is a “📅 Subscribe” button in the top row opening a panel, not a card under the calendar | E2E: internal |
| Profile menu | Only who is signed in and Sign out; no payout dot | – |
| Folded forms | Ideas (propose form unfolded only without ideas, from #propose or “Propose this again”), Finance ledger booking, Treasurer’s rules editor, Internal planning’s repeat and defaults: folded until needed (`components/Fold.tsx`) | E2E: ideas, internal |
| Hand-in tab | One column of folding steps (attendance, photos, report, receipts, ESN Activities) instead of a status card above two columns of open forms; done steps one line, the viewer’s first open step unfolded, links (#register-receipt …) unfold theirs; receipts list first, the form behind “Register a receipt”; a helper sees the OC’s steps as “OC” | E2E: esn, monthly-cycle, security, review |
| Attendance | Tuesday Talks and internal events: HR shows a QR code and four digits that change every 20 s; members scan or type them; HR adds, takes back and closes; members read only their own | DB: internalAttendance, RLS matrix; Unit: internalAttendance; E2E: internal |
| Activity | `/team/internal/activity`: per member and semester OC, helper, office hours, Tuesday Talks, other meetings; sort, search, CSV | DB: internalAttendance; E2E: internal |
| Timeline | `milestones()` keeps steps in order and takes what the cycle did (form opened / closed early) over the dates (also on the Calendar) | Unit: timeline |

## Round 2026-11-03: Telegram preview, pictures, publish vs. advertise, Comms stages, hand-in list

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-11-03 –
Telegram preview first …"). Migrations `20261103000100_approval_publishes`,
`20261103000200_advertising_pictures`.

| Item | What changed | Tests |
|---|---|---|
| Telegram dialog | Opens on the preview (one bubble per message, the picture on the first); picture upload, replace, remove and the heading in the same panel; confirm / publish from it | E2E: schedule.spec (two events, picture, published) |
| Messages | One message per event (as a single-event post), the heading first when set, the picture with the first; sign-up link per event; edits in place per message; old single-message state still edited | Unit: postMessages, postLayouts; DB: publishing (bundle, re-publish, old state) |
| Hand-in status | Vertical to-do list (✓ / To do / Later) with links to the open items | E2E: esn.spec |
| Publish vs. advertise | "Advertisement schedule", "posted" on the channels; approving publishes to the Chat space (now or when the space exists) | DB: advertising.test; E2E: monthly-cycle |
| Comms stages | pretix page and Advertised instead of Published and ESN Activities; new filters and row actions; Home: pretix and advertising figures | Unit: stages (month.test); E2E: team-months |
| Pictures | One per event's message; defaults per format / type on the Pictures tab (kept bucket); clearer button; event colour dots linking posts to events | Unit: messagePictures; DB: advertising.test; E2E: schedule.spec |

## Round 2026-11-02 (3): Posts for events weeks ahead

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-11-02 – Posts
for events weeks ahead"). No migration.

| Item | What changed | Tests |
|---|---|---|
| Schedule list | The month's events, then upcoming events of the next three months by month, big ones first; events in their volunteer form included | Unit: trayGroups, listedAhead, isBigEvent; E2E: schedule.spec (big event two months ahead) |
| Planning | "Plan…" from today to the event's day, default three days before; any day before the event in any month | Unit: defaultPostDay; DB: a post weeks ahead, drafts refused; E2E |
| Telegram | No Confirm while the job would refuse (unapproved, TBA); the warning names the description's due date | Unit: postWarnings; DB: refusal; E2E |
| Comms and Home | "channels planned" opens the board of the posting month with the event highlighted; Home's Comms queue counts upcoming events (this month and three ahead) still to plan | Unit: boardMonthFor, stillToPlan; DB: loadStillToPlan |

## Round 2026-11-02 (2): Meeting point

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-11-02 – The
meeting point"). New migration `20261102000200`.

| Item | What changed | Tests |
|---|---|---|
| Data | `events.meeting_point` + optional address + `meeting_time`; `event_formats.meeting_point`; `accept_idea()` takes the format's; calendar feed says where and when to meet | DB: OC saves / helper refused, action checks, shapes, schedule clears, feed; formats: accept carries it |
| Description | Fields `meeting` / `meetingTime`, own line in the post, prefilled from the event; meeting fields in Basics saved on the event; venue check compares the venue with the location only | Unit: render, validation, mismatch, prefill; E2E: meeting.spec |
| Forms | Event details (checkbox + place search + time), schedule add/edit (name), formats (usual meeting point) | E2E: meeting.spec |
| Display | Event page Details and header, helper info on Home, activity log | Unit: lines, activity; E2E: meeting.spec |

## Round 2026-11-02: Cycle timeline, new Home

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-11-02 – The
cycle timeline and a new Home"). New migration `20261102000100`.

| Item | What changed | Tests |
|---|---|---|
| Timeline | `lib/timeline.ts` + `cycle_timeline()`; admin setting `cycle_timeline` (7 / 10 / 15 / 20) | Unit: dates (DST, year change), open idea months, labels; DB: SQL = TS, setting checked |
| Ideas | Closed per month after its 7th, later months always open; banner with countdown, date minimum and "goes into …" on /ideas; "Propose this again" dates in an open month | DB: member refused / later month and next year fine / Events free |
| Form | Opens by itself on the 10th (closing the 15th) when the schedule has events; deadline field prefilled, off-standard note | DB: opens on the day, not before, not when empty, service role only |
| Descriptions | Deadline defaults to the 20th on confirming; reminder to the OCs the day before | DB: default on confirm, reminder once |
| Events team | Stepper dates, late step in red with "Overdue since …"; warning when the coming month has no cycle | Unit: notes, lateness |
| Calendar | The four dates of next month's cycle on their days | – |
| Home | Leaderboard removed; "Waiting for you"; planning timeline with the member's state; Coming up in MESA (internal only); date leaves | E2E: Home per role, volunteer form, internal sign-up |

## Round 2026-10-31 (2): Publishing calendar, pretix checklist, cash boxes

Status: **implemented and tested locally.** Decisions: `docs/DECISIONS.md` ("2026-10-31 –
Publishing calendar …"). New migrations `20261031000200`, `20261031000300`.

| Item | What changed | Tests |
|---|---|---|
| Publishing board | Month calendar (whole month visible) with the events on their dates and the posts on theirs; events listed on the left with a TG / IG chip each to drag; post details in a dialog; no "All channels" lane | E2E: drag a chip onto a day, keyboard plan, bundle onto a post, wrong channel refused, confirm, publish |
| pretix | A tick per event (link optional) instead of scheduled posts | DB: tick, link, untick, Comms only, channel off; E2E: tick and link |
| Cash boxes | `cash_boxes` with notes and coins; Finance adds, removes, sets defaults, puts money in / takes it out / recounts; staff pick the box when starting (default per office hour / event), opening count suggested from the box, sign-off sets the box | DB: defaults, in/out/recount, never more out than in, remove only empty, RLS matrix |

## Round 2026-10-30 (2): Internal events, office hours, cash boxes, finance ledger, leaderboard, iCal

Status: **implemented and tested locally; committed on the local branch
`feature/internal-events-finance`, not merged, nothing pushed.** Decisions: `docs/DECISIONS.md`
("2026-10-30 – Internal events …"). New migrations `20261030001000`–`20261030001400`; new seed
members `hr@` and `vp@` (`supabase/seed.sql`).

| Item | What changed | Tests |
|---|---|---|
| Roles | `hr`, `vice_president`, `newbie` from Google groups (`GROUP_HR`, `GROUP_VICE_PRESIDENT`, `GROUP_NEWBIES`); not "team" | Unit: navigation; RLS matrix with HR and VP as roles |
| iCal | Personal feed link on /calendar (shown once, hashed, replace / turn off), `/api/calendar/<token>.ics`, Google / webcal / download | Unit: escaping, folding, UTC, cancelled; DB: visibility, revoke, lost access; E2E: link → feed |
| Internal events | `internal_events` (internal, Stammtisch, Tuesday Talk, board meeting, office hour), people, defaults per kind; pages `/internal/[id]`, sign-up; board meetings only for the executive board | DB: planners only, kinds, sign-ups, capacity; RLS matrix; E2E: sign-up |
| Planner | `/team/internal`: semester view (six months) or month, drag a kind onto a day, move dates, roster of the semester's Stammtisch and office hours (members onto slots), Repeat over the semester (every / 1st–4th / last weekday, holidays to untick), defaults per kind | Unit: semesters, repeat dates; E2E: drag and drop, roster, repeat |
| Office hours | `/office-hours` and `/office-hours/[id]`: the same text, who is on duty, the cash box with ESNcards internal / external, the OC's sign-off | DB: staff only, counts validated, atomic counter, sign-off rules; E2E: count, sell, sign off |
| Event cash box | "Cash box" tab on events (staff, Events, Finance, executives): same counting and sign-off | DB: event box, no ESNcards there |
| Finance | Tabs; `/team/finance/ledger`: per-semester balance, per event, by category, booking income/spending with Beleg, categories; `/team/finance/cash`: every box, ESNcard totals, prices, check/book | Unit: totals, per event; DB: ledger RLS, booking once, reopen rules |
| Home | Internal calendar card; leaderboard (OC / helped this semester, active members and newbies) | Unit: ranking; DB: what counts, newbies by group |
| Demo | `seed:demo` plans the semester (office hours, Stammtisch, talks, board meetings, bowling), an office hour running now, signed-off boxes, ledger entries, a newbie | `seed:demo` twice |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **478 passed** |
| `npm run test:db` | **2,977 passed** (18 files; RLS matrix now 13 roles) |
| `npm run build:local` + `npm run test:e2e` | **62 passed**, 1 skipped (as before), incl. `internal.spec.ts` |
| `npm run test:bundle` | **20 passed** |
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |

Fixed on the way: `monthly-cycle.spec.ts` checked "Roster confirmed", which is also a step label of
the cycle's stepper, and could run the jobs before the confirmation – it now waits for the
confirmation in the database (it failed when the server was warm).

Not done / limits: the migrations were applied incrementally to the local database, not from a
fresh `npm run supabase:reset`; the staging demo (`seed:staging`) has no internal events and no
HR/VP personas yet; the ESNcard "expected cash" assumes every card was paid in cash; there is no
public (non-member) calendar feed.

## Round 2026-10-30: User requests (deadlines, navigation, schedule, Comms, addresses, payouts)

Status: **implemented and tested locally; committed on local `main`, nothing pushed.** Decisions: `docs/DECISIONS.md`
("2026-10-30"). New migrations `20261030000100`–`20261030000600`. No real Google, Telegram or
ESN call; the address lookup calls Photon only from `dev:local`.

| Item | What changed | Tests |
|---|---|---|
| Description deadline | Set only after the roster is confirmed, to a time ahead; locked once passed; events without a submitted description are cancelled at the deadline (pg_cron, every minute) | DB: roster gate, future only, locked, cancellation with reason and Chat job, nothing twice |
| Cycle pages | Schedule, volunteer form, roster, descriptions, hand-in on their own pages; the stepper links each step; the month selector in the header keeps the page | E2E: monthly cycle through the step links, form page, roster by drag and drop, hand-in page |
| Schedule | Drag-and-drop month calendar (events to other days, ideas onto days); aligned list; roster without "Move to…", sorted by date | Unit: calendar weeks, moving keeps the times |
| Calendar, Get inspired | Calendar grid / aligned list with the month selector; infinite scroll on Get inspired | E2E: dropout test uses the list view |
| ESN Activities | Executive board only (database, actions, page at `/team/esn-activities`, navigation); no longer Comms work | DB + E2E: executives mark, Comms and members refused, tokens |
| Publishing | Three required channels, "All channels" lane, coverage per event, event dates on the board, Telegram confirmation with preview, uploaded pictures (private bucket) | DB: confirmation, plan everywhere, uploads; E2E: confirm, all channels |
| Descriptions | ESN card below the preview: type, objectives, goal (required), ratings; ESN-only edits keep the review | Unit: validation, form data |
| Addresses | Location name + street + postal code + city + country, search with suggestions, verification on save (Photon through `/api/address`; fake in tests) | Unit: Photon mapping, verification, modes; E2E: search, refusal |
| Payout details | On the profile (avatar menu → payout page), copied to open claims and new ones, deletable, warnings on reimbursements | DB: copy, owner only, delete rules; RLS matrix row |
| Demo data | More for Comms: reviews waiting, changes requested, approved, draft, an event on all three channels, confirmed and unconfirmed Telegram posts, an uploaded picture | `seed:demo` run; no event cancelled by the deadline job |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **452 passed** |
| `npm run test:db` | **2,189 passed** (16 files) |
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |
| E2E (the 7 changed spec files, production build) | **33 passed** (monthly cycle, cycle hand-in, team months, schedule, ESN, dropout, review incl. 375 px) |

Not done / limits: the full E2E suite, the bundle scan and the staging build were not rerun this
round; Photon's public instance has a fair-use policy (self-host it with `PHOTON_URL` for heavy
use); the legal texts do not yet mention the address lookup or saved payout details.

## Round 2026-10-29: Staging with rich demo data

Brief: `docs/BRIEF-2026-10-29-staging.md`. Status: **S1–S4 implemented and tested; all checks
green.** Committed on local `main` (S1, S2, S3, the staging-mode build and E2E, the seed's
extension for history and publishing, S4, docs); **nothing deployed or pushed, no cloud project
created**, no real Google, Telegram or ESN call. Setup, presenting and resetting:
`docs/STAGING.md`. Decisions: `docs/DECISIONS.md` ("2026-10-29 – Staging"). New migration
`20261029005000_staging_demo.sql`; `supabase/seed.sql` marks the local stack as a demo database.

| Item | What changed | Tests |
|---|---|---|
| S1 Environment | `APP_ENV` / `NEXT_PUBLIC_APP_ENV` (always inlined), `.env.example`, `.env.staging.example`; amber banner on every page and "[Staging]" titles; `X-Robots-Tag: noindex` and disallow-all `robots.txt`; fakes forced on staging; boot refuses real credentials, a non-fake Google mode, a short access code, mismatched build/runtime or a non-staging project; `/admin/demo-outbox` (staging and dev) lists Chat messages, DMs, spaces, Drive folders and Telegram posts | Unit: every gate combination, project refs, boot check, fakes, noindex, outbox helpers. E2E (staging): banner, title, noindex, robots, outbox; (production): none of it. Docker: the staging container exits with `GOOGLE_MODE=real` |
| S2 Demo sign-in | `/staging`: access code (constant time, rate-limited, session cookie) → role picker with what each role sees; 404 unless all four gates hold; passwords derived from the service-role key; "Switch role" in the banner; Google sign-in unchanged | Unit: code, cookie, limiter, passwords, cast and personas. Bundle scan: no staging sign-in code or strings in a production build (and present in a staging build). E2E (staging): wrong code → right code → picker → role → banner, switching roles, 375 px |
| S3 Demo data | `npm run seed:staging` / `staging:reset` (`--remote` only through the gates), Admin → "Reset demo data" (staging, typed confirmation, logged): 40 members, 35 events in six cycles relative to today with every status, ideas, answers, allocation with manual moves, drop-outs and claimed slots, descriptions in every stage (late, missed), attendance, Drive photos, reports, ESN Activities, claims in every status, batches, pre-approvals, trip budgets, an early payout, the outbox, publishing posts, bot-archive history, a natural activity log | DB: the seed twice, every status listed in the brief, sign-in only with the derived password, demo addresses only, service role only, the wipe (rolled back) and its refusal on an unmarked database, a decision for every table. E2E (staging): the reset needs RESET, admins only, same origin |
| S4 Deployment | `docs/STAGING.md` (checklist, Supabase + Vercel, VPS with `docker-compose.staging.yml`, presenting with a 10-minute walkthrough, resetting, troubleshooting); Dockerfile build arg `NEXT_PUBLIC_APP_ENV` and a `tools` stage; CI builds and smoke-tests the staging image and runs the staging E2E | Staging image built and smoke-tested locally (banner, noindex, refusal); main image unchanged |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **443 passed** (incl. the staging gates, sign-in, outbox and plural scan) |
| `npm run test:db` | **2,138 passed** (15 files), incl. `tests/db/staging.test.ts` |
| `npm run test:e2e` (production build) | **58 passed**, 1 skipped (as before), incl. `staging-off.spec.ts` |
| `npm run test:e2e:staging` (staging build) | **8 passed** (desktop and 375 px) |
| `npm run build:local` + `npm run test:bundle` | build OK, **20 passed**: no staging sign-in code or strings in the production bundle, present in the staging one |
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |
| `docker build` | main image `mesa-events:local` (317 MB): login without banner or noindex, `/staging` 404, job route 401. Staging image: banner, noindex, exits with `GOOGLE_MODE=real` |
| Database after the suites | only the demo data (18 events, 4 cycles, 6 posts, no demo members; `clean:test-data` finds nothing) |

One earlier full run failed in `chat.test.ts`, `publishing.test.ts` and `schedule.spec.ts` because the
staging demo was loaded in the shared database at the time (see the limits below); on the demo
state all pass. Once, `seed:staging` replaced the demo data while another round's DB suite was
running – the sessions now take turns on the shared database.

Not done / limits: nothing deployed – the hosted steps in `docs/STAGING.md` are unverified,
in particular whether a hosted project's `postgres` role may write `auth.users` (the demo
members; noted in the troubleshooting table). The access-code rate limit is per server instance.
The in-app browser pane did not draw during this round, so the UI was checked through the
staging E2E (screenshots at 375 px) and HTTP requests instead of a manual walkthrough. The
other suites expect the normal local demo state: with `seed:staging` loaded, `chat.test.ts` and
the jobs tests of `publishing.test.ts` see the extra team members and jobs – run
`npm run seed:staging -- --remove && npm run seed:demo` before them (the staging tests restore
whatever was there).

## Round 2026-10-29: Drive photos, ESN Activities, month pages, inspiration, publishing

Briefs: `docs/BRIEF-2026-10-29-photos-esn-inspiration.md` (A–D) and
`docs/BRIEF-2026-10-29-publishing.md` (E), plus the user's request for a structured event
address. Status: **A–E and the address implemented and tested.** Committed on local `main`
(A, B, C, D, then E with the address, then docs); nothing deployed or pushed, no real Google,
ESN or Telegram call. Decisions: `docs/DECISIONS.md` ("2026-10-29 – Drive photos, …").
New migrations `20261029002000`–`20261029002300`, `20261029005100`, `20261029005200`
(`20261029005000` belongs to the staging session); existing ones unchanged.

### A – Event photos in Google Drive

| Item | What changed | Tests |
|---|---|---|
| Folders | `<root>/<SoSe_26 \| WiSe_26-27>/<yyyy-MM-dd Title>` by a job on the event's day (`drive.ensure_folder`), reused when it exists; `event_photo_folders` (id, URL, path) | Unit: names (bot's cases), client, fakes. DB: scheduler, folder path in the fake |
| Reminders | "📸 … starts now" at the start, "📤 … upload here 📁" at 10:00 the morning after the end (with the report link until it is in), once each; pg_cron every 5 min | DB: once each, texts |
| Count | Drive count hourly and on "Check again" (job), cached; "Photos are uploaded" tick (OC/Events) | DB: count incl. subfolders, permissions, Drive error kept, tick logged |
| Hand-in | "Open the photo folder in Drive" button, count, tick; checklist "Photos in Drive", next step, cycle hand-in | Unit: checklist; E2E: cycle hand-in, no file input |
| Removed | `event-photos` bucket and policies, `add_event_photo`, `event_photos`, `lib/uploads.ts`, upload job | DB: bucket and function gone |

### B – ESN Activities

| Item | What changed | Tests |
|---|---|---|
| Event report | `event_reports`, OC/Events after the start, prefilled from the list (headcount, German = local) and roster; Hand-in tab, checklist, next step, cycle Hand-in | DB: who writes/reads, log, prefill. E2E |
| Form data | `lib/esn`: address parser and builder ported from the bot, missing list, status not ready → ready → uploaded | Unit: bot's cases, status |
| Script + tokens | `tools/esn-activities/mesa-esn.user.js`; `GET /api/esn/events/[id]`, `POST …/linked` with personal access tokens (hashed, once, expiring, revocable, logged); CORS for activities.esn.org only; rate limits; ESN Activities page with install steps | DB/API: bad, revoked, expired, ex-Comms tokens, CORS, rate limits, no foreign data. E2E: token shown once, revoked |
| Manual link | Comms pastes the activity link (or takes it back); first link told in the space once | DB, E2E |

### C – One month at a time

| Item | What changed | Tests |
|---|---|---|
| Month selector | `?month=YYYY-MM`, ← →, list; first month with work by default; remembered per viewer; "+ Plan a new month" | Unit; E2E: switching, remembered |
| Comms by stage | One row per event with the stage track and the inline action (Review, Publish, Remind OC, Open ESN form, Paste link), filters with counts, "Needs Comms" default, late/missed marks, month progress, phone track | Unit: stages; DB: Remind OC; E2E: filters, actions, 375 px |
| Events month | Cycle stepper + main action, the month's events with status, staffing, description, hand-in | E2E |
| Home | Queues link to the right month | E2E (review) |

### D – Get inspired

| Item | What changed | Tests |
|---|---|---|
| Search | "Get inspired" on /ideas with the bot's search, filters (type, season/month, big turnout), results with headcount, runs, photo folder | Unit; E2E |
| Propose again | Prefilled idea form with a fresh date and a type suggestion | Unit; DB; E2E |
| Visibility | `inspiration_events()` for members: published descriptions, headcounts, folders only | DB |
| Import | `npm run import:bot-archive -- <csv\|json…>`: history (`source = 'bot_archive'`), idempotent, out of the workflows; fixture | Unit; DB |

### E – Publishing channels and schedule

| Item | What changed | Tests |
|---|---|---|
| Channels and status | `publication_channels` (admin switches), `publication_status()` per event and channel; chips on the Comms rows, "Not yet on" filter, "Published on" on the event page | DB; E2E |
| Telegram | Bot API client and fake; message builder (single, bundle, caption, 4,096); scheduled job per post version; re-publish edits; refusals (unapproved, TBA, length, picture); "📢 … on Telegram" once | Unit; DB; E2E (scheduled post published by the runner) |
| Board | `/team/comms/schedule`: lanes per channel × days, tray, drag to plan/bundle/move/remove, keyboard "Plan…"/"Move to…", warnings, Publish now/Edit/Mark published/Skip, Realtime + presence; Home "Posts planned this week" / "Overdue posts" | E2E: drag, keyboard, bundle, Instagram by hand |

### The event's address (user request)

| Item | What changed | Tests |
|---|---|---|
| Fields | Country (default Germany), street and house number, postal code, city (default München) on the event's Edit details; checks per country; city from the postal code (Munich and region, offline) | Unit; DB (action and constraints); E2E |
| Use | Description venue prefill, ESN form data (with the country) | Unit; DB |

### Checks (this round)

Run on a freshly reset local database (`supabase db reset` + `seed:demo`, with the user's
approval: the staging session's seed had been running in the same database).

| Check | Result |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |
| `npm test` (unit) | **443 tests, 442 passed**; the one failure is the plural scan hitting `placed(s)` in the staging session's then-uncommitted `lib/staging/seed.ts` (not this round's code) |
| `npm run test:db` | **2,138 passed** (15 files), incl. the RLS matrix with the new tables |
| `npm run test:e2e` (production build) | **57 passed**, 1 skipped (as before: the organiser part of the live-list test on the phone project), 1 failed with `ERR_CONNECTION_REFUSED` (the test server was briefly unreachable); that spec (`ideas.spec.ts`) passed on its own right after |
| `npm run test:bundle` | **20 passed** |
| `supabase db reset` + `gen:types` | all migrations apply; types unchanged |
| `docker build` (with the `NEXT_PUBLIC_*` build args) | image `mesa-events:local` (317 MB); the container serves `/login` and `/impressum`, the job route and the ESN API answer 401 without credentials, `tools/esn-activities/` is in the image |
| Database after the suites | only the demo data (`clean:test-data` before and after both suites; `seed:demo` after the reset) |

Found and fixed during the runs: the publish action needs the description's approved text (test
data), two buttons named "Mark published" on a post card (the form's is now "Save link"), the
importer's top-level `await` (Playwright loads scripts through CommonJS), and the action count
test now includes the ESN and publishing modules.

Not done / limits: no real Google, ESN Activities or Telegram call (fakes only, as required); the
postal code lookup covers Munich and the region offline (other codes keep the typed city); HEIC
pictures are refused for Telegram instead of converted; no browser walkthrough beyond the E2E
tests.

## Review round 2026-10-29 (docs/REVIEW-2026-10-29.md)

Status: **every item of A and B implemented and tested; all checks green.** Committed on local
`main` (one commit per A item, B1+B2 together, the rest one each); nothing deployed or pushed, no
external API called. Decisions are in `docs/DECISIONS.md` ("Review round (docs/REVIEW-2026-10-29.md)").
New migrations `20261029001000`–`20261029001500`; existing ones unchanged, and the whole set
applies from scratch (`supabase db reset`, types unchanged afterwards).

| Item | What changed | Tests |
|---|---|---|
| A1 "Run it anyway" sticks | `events.understaffed_decision` (who/when), written only by `decide_understaffed()`; `refresh_staffing()` keeps a decided event confirmed; cleared when the event loses its OC (drop-out, removal, OC swap); staffing refreshed by a trigger on every roster change; OC can no longer write the status; "Run" needs an OC. | DB: run → claim (still short) → confirmed; drop-out keeps it; OC drops → under-staffed, decision cleared; new OC decides; roster swap clears it |
| A2 Cancel tells the team, reopen | `cancel_event()` (Events; OC via the under-staffed decision) stores who/when/why and enqueues one `chat.event_status` job per cancellation (space message mentioning OC and helpers, or DMs without a space); `reopen_event()` (Events only) back to the staffing status, space told; Comms "Cancelled after the description was published" with "Handled"; confirm dialog states the consequences. | DB: who may, one job per cancellation, message text, Comms list, reopen only by Events, DMs without a space. E2E `cancel.spec.ts` (Events cancel → Chat → Comms → reopen; OC's cancel dialog) |
| A3 Completed events | `private.complete_past_events()` on pg_cron every 15 min (end or start + 1 day); every hand-in path accepts completed; My events in Today / Coming up / Past, past labelled "Hand-in open" / "Done". | DB: the job's cases, hand-in on a completed event. Unit: grouping by Berlin day and end, hand-in labels |
| A4 Cycles finish | Stepper … → Descriptions → **Hand-in** ("3 of 5 events handed in", missing items per event on the cycle page) → **Done**; Descriptions counts only events ahead; done cycles collapsed under "Past cycles", out of the Home queue and Comms progress (`cycle_hand_in()`). | Unit: steps. E2E `cycle-hand-in.spec.ts` (past test month: Hand-in → Done → Past cycles, Home queue) |
| A5 Deadlines vs. month | DB refuses a description deadline after the first event's start (also an event added/moved before it) and a form deadline after the month's first day (Berlin); latest dates shown next to the inputs (`cycle_deadline_limits()`); seed fixed. | DB: limits, both refusals with their messages, event side |
| A6 Late vs. Missed | `description_overview()`: late = deadline passed and event ahead; missed = started without a published description; Comms "Missed" collapsed (60 days); Home counts only what can still be done. | DB: late/missed cases |
| A7 Test data | Tag = test months (< 2020, ≥ 2040) + `created_by = tests@mesa.invalid`; `scripts/clean-test-data.mjs` (`npm run clean:test-data`) before and after the DB and E2E suites; orphaned jobs/fake Chat rows and empty batches too; monthly E2E no longer leaves the quiz outside its cycle's month. The dev database was cleaned once (4 junk cycles, 8 events) and re-seeded. | Run of both suites, then a database check: only the demo's 4 cycles, 9 events, 2 ideas |
| B1 Payout line | "Payout: PayPal (olga@…)" / "Payout: bank transfer (DE89 •••• 3000)" until paid, "Paid to your … account" after. | Unit |
| B2 Hand-in receipts | "Yours: 2 receipts, all Belege in · Rest of the team: 1 receipt, 1 Beleg outstanding" (counts only). | Unit |
| B3 Plurals | `lib/plural.ts` everywhere (also "1 helpers" on the schedule and volunteer form). | Unit incl. a scan that fails on "(s)", "(e)" or inline plurals |
| B4 Next-step banner | Steps name their section; on its own tab the banner scrolls there ("Go to it ↓"). | Unit (`stepLink`) |
| B5 Claim card | No status badge next to the steps on the hand-in. | E2E (monthly cycle, hand-in text) |
| B6 Under-staffed banner | Worded for the OC, the Events team and others; without an OC "the Events team decides", only cancelling offered. | Unit |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **313 passed** (21 files) |
| `npm run test:db` | **1,760 passed** (8 files), incl. the RLS matrix |
| `npm run test:e2e` (production build) | **49 passed**, 1 skipped (as before: the organiser part of the live-list test on the phone project) |
| `npm run build:local` + `npm run test:bundle` | build OK, **10 passed** |
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |
| `supabase db reset` + `gen:types` | all migrations apply; types unchanged |
| `docker build` | image `mesa-events:local` (315 MB); container serves `/login` and `/impressum`, job route 401 without secret |
| Database after the suites | only the demo data (`clean:test-data` finds nothing; `seed:demo` re-run after the reset) |

The first E2E run found two problems, both fixed: Playwright's loader cannot import a module
using `import.meta` (the cleanup script now detects a direct run from `process.argv`), and a
constant exported from a client component was used on the server (the cancel dialog showed
function text; the text now lives in `lib/labels.ts`).

Not done / limits: no browser walkthrough this round – the changed flows are covered by the E2E
tests above (incl. the cancel flow and the cycle's Hand-in step). The legal texts and the
never-run CI workflow are unchanged from the last round (see below).

## Review round 2026-10-28 (docs/REVIEW-2026-10-28.md)

Status: **every item of A, B and C implemented and tested; all checks green.** Committed on local
`main` (one commit per A/B item, C in groups); nothing deployed or pushed, no external API
called. Decisions are in `docs/DECISIONS.md` ("Review round"). New migrations
`20261029000100`–`20261029000900`; the existing ones were not changed, and the whole set applies
from scratch (`supabase db reset`).

| Item | What changed |
|---|---|
| A1 Locked volunteer form | `submit_volunteer_form()` refuses a second submission; FCFS ties use the single `submitted_at` (`volunteer_choices.chosen_at` dropped, `lib/allocation.ts` takes `submittedAt`); Volunteer page shows a read-only summary ("Submitted ✓ … ask the Events team"); Events clears one person's answers on the cycle page with a reason (logged), the person submits again. |
| A2 No receipt photos | Migration drops `receipts.reference_path`, the `receipts` bucket and policies, and the photo parameter of `register_receipt()`; upload field, `/api/receipts/[id]/file` and the Finance photo link removed. Hand-in photos unchanged. |
| B1 Claim log leak | `activity_log` select policy by entity: claim entries only for Finance (and, after C4, executives); event staff read only entities they can read anyway. RLS test with a real claim as the helper of the same event, matrix cases. |
| B2 Drop-out reasons | Moved to `assignment_drop_reasons` (OC of the event and Events only), not logged; hint "no health details". |
| B3 Event dates | `starts_at`/`ends_at` Events-only (trigger, action, form); location, price, capacity stay with the OC. |
| B4 Stale jobs | `claim_jobs()` marks stale running jobs dead once `attempts >= max_attempts`. DB test. |
| B5 Revalidation | Actions declare `revalidate` targets; autosave none; only navigation-changing actions revalidate all pages. Unit test. |
| B6 CI | `.github/workflows/ci.yml` (lint, typecheck, unit, gen:actions check, audit; DB tests + types drift; build, bundle scan, E2E; Docker build + smoke). `npm run gen:actions [-- --check]`. |
| B7 `seed:demo` re-run | Cleanup removes everything in the demo's cycles first. |
| C1 Home | `/` per role: volunteer banner or "submitted ✓", my events with next step + deadline, open slots, claims needing something, team queue cards. |
| C2 Cycle month | Labels "December 2026 events (planned in November)" everywhere; DB refuses events outside the cycle's Berlin month and month changes of cycles with events; seed fixed. |
| C3 Navigation | Personal group + separate Team group; Volunteer only while a form is open (badge until answered); phone menu. |
| C4 Executive Finance | Read-only Finance for executives (RLS, no bank details, no actions); styled not-found pages; No access page for team pages. |
| C5 Event page | Next-step banner, checklist items link to their tab with deadlines, breadcrumbs from `?from=`, plain-language activity (raw log for Events/executives/admins). |
| C6 Phase-aware tabs | Hand-in: status first; receipts and photos from the event's day, otherwise disabled with the reason. |
| C7 Claims | Receipt amount / Suggested / Approved / Paid, steps Registered → Beleg received → Checked → Paid, grouped by event. |
| C8 Comms | Late = deadline passed or event started (database); "x of y descriptions in" per cycle. |
| C9 Events cycles | Stepper Ideas → Schedule → Volunteer form → Allocation → Roster confirmed → Descriptions with the next action; dashboard = one card per cycle. |
| C10 "Unsaved changes" | Cause: a new description marked every prefilled field dirty on load. Now "Not saved yet – prefilled…", saved with the first edit. |
| C11 Consistency | Shared status chips, stepper, claim item, date formats; every role's main pages checked at 375 px (browser walkthrough + Playwright). |

### Checks (this round)

| Check | Result |
|---|---|
| `npm test` (unit) | **295 passed** (19 files) |
| `npm run test:db` | **1,745 passed** (7 files), incl. the RLS matrix |
| `npm run build:local` + `npm run test:bundle` | build OK, **10 passed** |
| `npm run test:e2e` (production build) | **46 passed**, 1 skipped (as before: the organiser part of the live-list test on the phone project) |
| `npm run lint`, `npm run typecheck`, `npm run gen:actions -- --check` | clean |
| `supabase db reset` + `gen:types` | all migrations apply; types unchanged |
| `docker build` | image `mesa-events:local` (315 MB); container serves `/login` and `/impressum`, job route 401 without secret |

UI walkthrough: done in the in-app browser against `dev:local` at desktop and 375 px (OC,
Events, executive, member) – it found the tab overflow on phones, a deadline shown for a past
event and the empty-state text when a form is open (fixed); the remaining roles are covered by
`tests/e2e/review.spec.ts` (Home per role and every role's pages at 375 px).

One run failed only because it crossed midnight: the month-long E2E test moved an event to "in
30 minutes", which landed on the next day, while the hand-in opens on the event's day (C6). The
test now moves it to 15 minutes ago; the suite passed afterwards.

Not done / limits: nothing from the review is left open. As before, the **legal texts** must be
updated by the board (they do not yet describe the new processing); the CI workflow has never run
on GitHub (nothing pushed).

## Phase 1 build

Status 2026-10-28: **milestones 1–7 complete; all checks green.** Everything is committed on
the local `main` branch; nothing was deployed or pushed, and no external API was called.

## Built

| Milestone | What |
|---|---|
| 1 Foundation | Next.js 16 + Supabase scaffold from MESAttendance; Workspace-only Google login and confidentiality gate; roles from configurable Google groups (`role_members`, synced daily and at login; manual additions by admins); profiles, planning cycles, events, assignments, activity log; jobs queue with retries, backoff and idempotency keys run by pg_cron + pg_net through a secret-protected route; Directory/Chat/Drive clients behind interfaces with DB and memory fakes; local test sign-in per role (impossible in production builds); nonce-based CSP and security headers; navigation and admin page. |
| 2 Planning cycle | Ideas (proposer is OC by default), month schedule with event types (accept, merge, move, reject, own events), volunteer form with OC/helper ranks and per-choice submission time, deterministic allocation (priorities, FCFS ties, no caps, drops, under-staffing), drag-and-drop roster board with a "Move to…" fallback, confirmation by Events only. |
| 3 Chat spaces | A space per event when the roster is confirmed; members (OC, helpers, Comms, Events) kept in sync; description (date, OC) and welcome message with @-mentions; dropouts, open slots for all members, claiming, staffing status, messages to the space and DMs to the OC; the OC's decision on under-staffed events. |
| 4 Descriptions | Ported house template, normalisers, 4,096 limit and template search; editor with live preview, counter, TBA time/price, templates from published events, per-field autosave, realtime updates and presence; one deadline per cycle; Comms approve / request changes; idempotent publish with @all that edits the same message after later approvals; Comms dashboard. |
| 5 Attendance | MESAttendance's lists attached to events: QR token, public form, kiosk, live names (event staff while open, executives always), anonymous counts, sign-off by the OC with headcount, sign-in window, three-year retention. |
| 6 Hand-in & reimbursements | Versioned rules seeded with the SPEC table, Treasurer-only publishing; suggestions computed in the database and mirrored in TypeScript; receipts (photos removed in the review round); statuses Beleg → checked → paid/rejected; monthly payout batches; early payout above €100; pre-approvals; trip budgets; payout details deleted when settled; event photos to Drive via a job. |
| 7 Dashboards | Events (schedule, short of people, form status), Comms (awaiting review, ready, late, due, published), Finance (figures, claims table, batches, pre-approvals, budgets, rules); per-event checklist; Dockerfile + docker-compose (image built and smoke-tested). |

## Checks (last run)

| Check | Result |
|---|---|
| `npm test` (unit) | **271 passed** (14 files) |
| `npm run test:db` | **1,673 passed** (7 files), incl. the RLS matrix |
| `npm run test:bundle` (after `build:local`) | **10 passed** |
| `npm run test:e2e` (production build) | **23 passed**, 1 skipped (organiser part of the live-list test on the phone project) |
| `npm run lint`, `npm run typecheck` | clean |
| `npm audit` | 0 vulnerabilities |
| `docker build` | image `mesa-events:local` builds (315 MB); container serves `/login`, `/impressum`, job route answers 401 without secret |

The bundle scan found one real issue during the run – the local sign-in markup was still in the
production login chunk (only disabled at runtime); it is now dropped at build time.

## Gaps and known limitations

- **Real Google APIs** (Chat spaces and messages, Drive upload, Directory) cannot be exercised
  locally; the fakes stand in, and the real clients are tested against a mocked `fetch` only. Chat
  needs domain-wide delegation for a bot user (`GOOGLE_CHAT_SUBJECT`); verify scopes with
  Workspace admins before going live.
- **Legal texts** were copied from MESAttendance and do not yet cover the new processing
  (volunteer data, receipts, IBAN/PayPal, Chat). The board must update the privacy notice and
  data protection documentation before real use.
- Drag and drop on the roster board is checked manually; the E2E test uses the "Move to…"
  control on the same board.
- Realtime presence in the description editor is checked manually (two browsers); autosave,
  merge and review are covered by tests.
- Times are entered and shown in Europe/Berlin; the volunteer form deadline is closed by a
  minutely cron job, so it can stay open up to a minute longer than set (the submission itself
  checks the deadline exactly).
- Public calendar (P3), Stripe ticketing and a finance ledger (P4) are not built, as specified;
  `events.visibility` and the event series table are in place for them.
