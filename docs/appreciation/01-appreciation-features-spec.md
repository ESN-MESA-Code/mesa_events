# Sugar Board and appreciation features: implementation spec

Dec 13, 2026 · @Cevin

## Context and goals

Replace the "most events" ranking list in the ESN MESA events app with two appreciation features: a **Sugar Board** (handwritten thank-you notes between members, teams and event participants) and **automatic appreciation visuals** (Semester Quilt, later a Constellation map) built from event-role data.

**Goals**

- Every member can thank another member or a team, named or anonymous, public or private.
- Every member has a personal board; public notes can get reactions.
- Event participants (often without an account) can thank the organising committee (OC) after an event.
- Everyone who helps or organises is shown automatically, without a ranking.

**Non-goals**

- No leaderboard, no sorting people by count, no points.
- No negative feedback on the Sugar Board. Constructive feedback from participants is private and goes only to the OC and Board.
- No real-time chat or comments on notes.

**How to use this spec**

- This spec was written without access to the staging site or the code. **Before implementing, inspect the repo** (framework, router, auth, DB/ORM, component library, design tokens) and map every section onto what exists. Where this spec conflicts with existing patterns, follow the existing patterns and note the deviation in the PR.
- Reuse the app's existing colours, fonts and components. Visual values given here (colours, sizes) are the intent and a fallback, not a requirement to restyle the app.
- A clickable mockup of all screens exists on a design canvas: [ESN MESA Sugar Board mockups](https://claude.ai/artifact/JeXPFSe5EFsHmBWiPFtDgC). Treat it as reference for structure and behaviour, not pixel values.

**Assumptions to verify in the repo**

- Members log in and have a profile (name, avatar).
- Teams/positions exist or can be added (Board, IT, Events, HR …).
- Events have a record of who was OC and who helped, plus participant check-ins from the attendance app.
- The ranking list currently lives on the homepage or a dedicated page. Remove it; keep its data source, which the Quilt reuses.

## Navigation, routes and homepage

The homepage stays task-first: the to-do list sits above the Sugar card. Everything else gets its own route. Adapt the route names to the router's conventions.

| Route | Who | Purpose |
| --- | --- | --- |
| `/sugar` | members | Your own board (Public / Private tabs) + team boards you belong to |
| `/sugar/new` | members | Compose a note (also opened as a sheet/modal from anywhere) |
| `/sugar/u/:memberId` | members | Another member's public board |
| `/sugar/t/:teamId` | members | A team's public board |
| `/together` | members | Semester Quilt (default) with a switch to Constellation |
| `/show, /show/setup` | members | Show mode: looping full-screen slideshow for projectors, and its setup screen (public audience links are signed and expire after 24 h) |
| `/wrapped` | members, end of semester only | Personal Semester Wrapped card |
| `/feedback` | public, browser key or name pick | Participant feedback for recent events |
| `/admin/sugar` | Board/HR | Reported notes, participant notes awaiting approval |

**Navigation**

- Mobile: add **Sugar** to the bottom tab bar (heart icon). If the bar is full, put **Together** behind Sugar as a second tab inside `/sugar`, not in the bar.
- Desktop: add Sugar and Together to the top nav or sidebar, wherever the current ranking page link is. Remove the ranking link.
- A global **Thank someone** action: floating button on mobile (bottom right, above the tab bar), a primary button in the header on desktop. Hide it on the compose page itself.
- Unread notes: a badge with the count on the Sugar nav item and a pill in the homepage header ("2 new notes"), linking to `/sugar`.

**Homepage order (top to bottom)**

1. Greeting header with the unread-notes pill.
2. To-do list (existing), capped at 3 items + "See all".
3. **Latest sugar** card: the newest public note across the organisation, rotating through the 3 most recent every 8 s (pause on hover/focus, respect `prefers-reduced-motion` by not rotating). Shows author (or "Anonymous"), recipient, text clamped to 4 lines, drawing thumbnail, heart count. Tap opens the recipient's board scrolled to the note.
4. **This semester, together** card: a compact Quilt thumbnail (last 8–10 weeks, no labels) + one line "N events so far, made by M helpers and OCs". Tap opens `/together`.
5. Upcoming events (existing).

On desktop (≥ 1024 px) the homepage becomes two columns: left (wider) = to-do + upcoming events, right = Latest sugar + Quilt thumbnail stacked. If the to-do list is empty, mobile shows the Sugar card directly under the header.

## Data model

Four new tables, one view and one new attendance column. Names are suggestions; follow the repo's naming and ORM. All timestamps UTC.

**`sugar_note`**

| Field | Type | Notes |
| --- | --- | --- |
| id | uuid | PK |
| author\_member\_id | FK member, nullable | Set for member notes. Always stored, also when anonymous |
| author\_participant\_id | FK attendance record, nullable | Set for participant notes. Exactly one author field is set |
| author\_display\_name | text, nullable | Optional name a participant typed |
| is\_anonymous | bool | Hides the author from everyone except Board/HR on report |
| recipient\_type | enum `member` \| `team` |  |
| recipient\_id | uuid | Member or team id |
| visibility | enum `public` \| `private` | Private = recipient only (team: all team members) |
| status | enum `pending` \| `visible` \| `hidden` \| `reported` \| `removed` | See moderation rules |
| text | text, 1–500 chars | Plain text, no HTML/markdown |
| drawing\_svg | text, nullable, ≤ 100 KB | Sanitised SVG, see Drawing |
| event\_id | FK event, nullable | Links a note to an event |
| source | enum `member` \| `participant` |  |
| semester\_id | FK or string | For Wrapped and filtering |
| created\_at, updated\_at | timestamptz |  |

**`sugar_reaction`**: `note_id`, `member_id`, `kind` enum `heart` | `clap` | `laugh` | `sparkle`, `created_at`. Unique on (`note_id`, `member_id`, `kind`). Only on public, visible notes.

**`sugar_report`**: `note_id`, `reporter_member_id`, `reason` text ≤ 300, `created_at`, `resolved_by`, `resolved_at`, `resolution` enum `kept` | `removed`.

**`attendance.attendee_key`** (new column): uuid, nullable, indexed. Random key generated in the participant's browser at check-in and sent with every check-in. No other personal data is added.

**`event_feedback`**: `event_id`, `attendance_id`, `rating` 1–5, `improve_text` ≤ 1000, nullable, `created_at`. Plus a verified flag (false when submitted through the unrecognised-browser flow). Private to OC + Board. The optional thank-you from the same form is stored as a `sugar_note` with `source = participant`.

**`event_contribution` (view or table)**: one row per (event, member, role) with role enum `oc` | `helper` (extend later: `photographer`, `driver` …), plus event date, category and semester. Build it from the existing event/OC/helper data. Quilt, Constellation and Wrapped read only from this.

**Attendance data for the visuals** (read-only, anonymous): per-event check-in counts from the attendance rows; the number of attendee keys seen at more than one event (returning attendees, count only); and the existing per-event country totals from the voluntary "Where are you from?" check-in question. Expose them only through aggregate views (`event_attendance_stats`, `semester_attendance_stats`). Individual attendance rows and names never leave the server.

**Other additions**

- `team` and `team_membership`, if the app has no teams yet.
- `member.visibility_quilt` and `member.visibility_constellation`, member.visibility\_screens: enum `public` | `members` | `hidden`, default `public`. Plus `member.onboarding_completed_at` (timestamptz, nullable). See Privacy settings and onboarding.
- `event.category` enum `party` | `trip` | `culture` | `sport` | `social`, if missing. Used for colours.

## Feature: Sugar notes

### Compose (`/sugar/new`)

Fields, top to bottom:

1. **To**: one recipient, member or team, via a search combobox (type-ahead over members and teams, avatar + name, teams marked with a team icon). Prefilled when opened from someone's board or an event.
2. **For event** (optional): chip picker of the last 6 events the author attended or helped at. Prefilled when opened from an event or the post-event nudge.
3. **Message**: textarea, 1–500 chars, live counter from 400. Placeholder: "What did they do that made a difference?"
4. **Little drawing** (optional): scratchpad, see below.
5. **Visibility** segmented control: `Public on board` | `Private to <name>` (default Public).
6. **Signature** segmented control: `Sign as <first name>` | `Anonymous` (default signed).
7. Help text under the controls, changing with the choices (exact copy):
   - Public + signed: "Shows on \<name>'s public board. Members can react. \<name> can hide it anytime."
   - Public + anonymous: "… Anonymous public notes wait for \<name>'s OK first. Only HR sees the author if it is reported."
   - Private + signed: "Only \<name> sees this."
   - Private + anonymous: "Only \<name> sees this. Your name is hidden. Only HR sees it if the note is reported."
8. **Send sugar** primary button. On success: toast "Sugar sent", return to the previous page.

Validation: no recipient = self; trim text; reject if empty after trim. Rate limit: 10 notes per author per 24 h, 3 per author→recipient per 24 h (show a friendly message).

### Drawing scratchpad

- SVG-based pad, 358 × 150 logical units (aspect ratio kept, scales to container width). Pointer events with `touch-action: none` so drawing doesn't scroll the page.
- Smooth strokes with [perfect-freehand](https://github.com/steveruizgoldman/perfect-freehand) (or plain polylines if adding a dependency is a problem).
- 5 colours from the palette, one stroke width, Undo, Clear. No eraser, no images, no text tool.
- Save as an SVG string containing only `<svg>` + `<path>` with `d`, `fill`/`stroke` from the 5 allowed colours. **Sanitise server-side**: parse, whitelist elements/attributes, drop everything else, cap at 100 KB and 300 paths. Render with `<img src="data:image/svg+xml,…">` or as a sanitised inline SVG, never raw `innerHTML` of user input.
- Keyboard users can skip the pad; it is labelled "Drawing pad (optional)".

### Boards (`/sugar`, `/sugar/u/:id`, `/sugar/t/:id`)

- Own board: tabs **Public** and **Private · only you**. Subtitle lists team boards you're on ("Also on: IT Team") as links.
- Another member's or team's board: public notes only, plus a "Thank \<name>" button.
- Note card: author line ("Jonas → you", "Anonymous → you", "A participant of Salzburg Trip → OC"), optional "Event participant" badge, optional event chip, text, drawing, reactions (public only) or a lock line ("Only you can see this") on private notes, relative date.
- Layout: masonry (CSS columns or JS masonry), newest first. Card background cycles through 4 soft tints for variety; the tint carries no meaning.
- Overflow menu per card: Report (anyone), Hide from my board (recipient, public notes), Approve / Decline (recipient, pending anonymous public notes; these show in a "Waiting for your OK" strip at the top of the Public tab).
- Pagination: 20 notes per page, infinite scroll with a "Load more" fallback button.
- Empty states: own board "No sugar yet. Notes people write you will land here."; others' boards "Be the first to thank \<name>." + button.

### Reactions

- Four reactions: heart, clap, laugh, sparkle (icons from the app's icon set, not emoji, for consistent rendering). Toggle on tap; optimistic UI.
- Counts are shown; who reacted is shown in a tooltip/long-press list.
- Not on private, pending or hidden notes. Authors can't react to their own notes.

### Moderation and anonymity

| Situation | Initial status | Who can change it |
| --- | --- | --- |
| Member note, signed, public or private | `visible` | Recipient can hide (public); author can delete own note within 24 h |
| Member note, anonymous, private | `visible` | Same |
| Member note, anonymous, public | `pending` | Recipient approves → `visible`, declines → `hidden` |
| Participant note, public | `pending` | Any OC member of that event approves or declines |
| Participant note, private | `visible` | — |
| Any note reported | `reported` (hidden while open) | Board/HR in `/admin/sugar`: keep → back to previous status, remove → `removed` |

- Anonymous author identity is never sent to the client, except to Board/HR in the admin view of a reported note. Enforce this in the API serializer, not only in the UI.
- The compose screen says this in plain words (help text above), so anonymity is honest.
- For team recipients, "recipient" actions (hide, approve) can be done by any member of that team.

## Feature: participant feedback

Participants give feedback through one fixed link, recognised by an anonymous key their browser got at check-in. No accounts, no email required, no new QR code per event. Ticket sales stay on the external platform and are out of scope; this works entirely inside the internal tool.

### Current check-in (keep as is)

The OC creates a check-in QR per event. Participants scan it, enter their name and optional voluntary info, which is cached in their browser for the next check-in. Server-side, the name is stored per check-in, and the voluntary country answer only as anonymous totals per event.

### Change 1: anonymous attendee key at check-in

- On the first check-in, the page generates `attendee_key` (UUID v4, `crypto.randomUUID()`), stores it in `localStorage` next to the cached name, and also as a first-party cookie (`SameSite=Lax`, 400 days) as a backup.
- Every check-in sends the key with the name. The server stores it on the attendance record. The key identifies a browser, not a person, and contains no personal data.
- Same key on later check-ins = same attendee. Server keeps no profile beyond attendance rows (name, key, event, time).

### Change 2: one feedback page (`/feedback`)

Public, no login, mobile-first. Always the same URL.

1. **Recognised browser** (key matches attendance in the last 14 days): show the events this key attended that it hasn't rated yet, newest first. "You were at **Salzburg Trip** on Saturday. How was it?"
2. **Per event, one card**:
   - **Overall**: 5-step face scale (Not great → Amazing). Tapping a face saves the rating immediately (no submit button needed for the rating alone).
   - Then expands: **What could be better?** (optional, "Only the organisers see this.") and **Say thanks to the team** (recipient chips `Whole OC` + each OC member's first name, optional text, optional "Sign as" prefilled with the cached first name, checkbox "Can be shown on their public board", default on). Send button.
   - Done state: "Thanks! Your note will reach the team."
3. **Nothing to rate**: "You're all caught up" + a link to upcoming events if a public page exists.
4. **Unrecognised browser** (no key, or no matching attendance): "Were you at one of these?" listing events of the last 7 days. Picking one shows its attendance names as a searchable list; picking your name links this browser's (new) key to that attendance row if it has no key yet, otherwise accepts the feedback flagged `unverified`. This happens often: links opened inside WhatsApp or Instagram use an in-app browser with separate storage, and iOS Safari clears site storage after about 7 days without a visit.

### Change 3: getting people to the page

No new QR codes. The same link is shared through:

- **Check-in success screen**: "You're checked in! Tomorrow, open this page again to tell us how it was." with a button that opens `/feedback` (works from browser history).
- **Event WhatsApp group**: the OC posts the link the day after (the event admin page offers a copy button with a prefilled message).
- **Instagram story / newsletter**: a weekly "How was this week?" link.

### Optional later: one-tap email

A voluntary email field at check-in ("Want a one-tap feedback link after events?"), cached in the browser like the name. If given, send an email the morning after (09:00 Europe/Berlin) with the five faces as signed one-time links (`/feedback/r?t=<token>&v=4`) that record the rating in one tap and open the card for the extras. Needs a privacy-notice update first; not part of M2.

### Rules

- One rating per attendance row; later submissions from the same key overwrite the earlier one until 7 days after the event, then the event closes for feedback.
- Rate-limit by key and IP; honeypot field on the unrecognised-browser flow.
- Public participant thank-you notes need approval by an OC member of that event; private ones go straight to the board.
- Ratings and improvement text are visible only to the event's OC and Board, on the event admin page: average, distribution, comments. Unverified ratings are counted separately. Hide averages below 3 responses.
- Ticket data from the external platform is not imported or linked.

## Feature: Semester Quilt (`/together`)

The Quilt replaces the ranking list. Each event is a coloured patch in its week's column; each dot on a patch is one person who organised or helped. It is generated from `event_contribution` and updates as events are logged.

### Rules that keep it from becoming a ranking

- Order by time only. Never sort or size anything by a person's count.
- No per-person totals on this page. Totals appear only in the private Wrapped card.
- Organisation-wide totals are fine ("17 events, 48 people").

### Layout

- Header: semester label, title "Stitched together this semester", subtitle "Every patch is an event. Every dot is someone who made it happen.", legend (5 categories + OC dot = filled, helper dot = ring).
- Grid: one column per semester week (typically 15–18), patches stacked in order of date. Weeks still to come show one dashed empty patch.
- Patch: category colour background, event name (10–12 px, max 2 lines, ellipsis), dots (OC filled, helpers as rings) wrapping. Min height 44 px. The whole patch is a button.
- Time axis under the grid: month labels at the first week of each month, "Today" under the current week.
- Detail panel for the selected patch: category badge, event name, date, "Organised by" name chips, "Helped by" name chips, the most-reacted public sugar note linked to that event (if any), link to the event page. Default selection: the most recent event.
- Footer line: "Built automatically from check-ins and event roles. Ordered by time, never by count."
- Names follow each member's Quilt visibility setting (see Privacy settings and onboarding): hidden members appear as unlabelled dots and "+1 more helper" in the name chips.

### Attendees on the Quilt

The people who came are shown as texture, not as size, so a small event never looks less valuable than a big one.

- Each patch gets a fine stitch pattern: one tiny dash per check-in, in a slightly lighter shade of the patch colour, behind the label and dots. Cap the drawing at 150 dashes and keep the pattern density readable.
- Detail panel: "86 came" and "from 23 countries" (from the per-event country totals), below the organisers and helpers.
- Patch size never depends on attendance.

### Desktop vs mobile

- **Desktop (≥ 1024 px)**: grid on the left (flex 1), detail panel 330 px fixed on the right. Dark navy page background, white panel.
- **Tablet (640–1023 px)**: grid full width; the detail panel opens below the grid.
- **Mobile (< 640 px)**: the grid scrolls horizontally inside its container (scroll-snap per month, starts scrolled to the current week), columns 64 px wide. Tapping a patch opens a bottom sheet with the detail panel content. Legend collapses into a "Legend" button that opens a popover.

### Homepage thumbnail

A mini version: last 10 weeks, patches as plain coloured squares without labels or dots, 2 rows max per week ("+n" if more). Whole card links to `/together`.

## Feature: Constellation map and Semester Wrapped

Both come after the Quilt (milestone 3). Both read only `event_contribution`.

### Constellation map

A show piece for general assemblies and end-of-semester events: each member who contributed is a star, each event draws lines between the people who worked on it, coloured by category.

- **Where**: a "Constellation" switch on `/together` (desktop and tablet only) and full-screen `/show?slides=constellation` for projectors (no app chrome, 16:9, readable from 5 m: names ≥ 16 px at 1920 px width). On phones, show a note "Best viewed on a big screen" and the Quilt instead.
- **Layout**: force-directed (d3-force or similar), seeded and computed server-side or cached per semester week, so the sky is stable between visits and doesn't jump. People who often work together end up close. Equal star size for everyone.
- **Lines**: for each event, connect its members as a small spanning tree (OC as hub, helpers attached) rather than all pairs, so large events don't create a hairball. Repeated collaborations draw repeated faint lines that add up visually.
- **Week slider + Play**: the slider filters events up to week N; Play steps from week 1 to now at 0.7 s per week. Newest week's lines brighter. Respect `prefers-reduced-motion` (Play jumps straight to the end).
- **Click a star**: highlight that person's lines and direct collaborators, dim the rest, show a card: name, "Connected to N people through" + event chips, "Show whole sky" reset.
- **Scale**: above \~80 stars, hide names until zoom/hover and show only the 10 most recent events' lines in Play mode.
- Stars follow each member's Constellation visibility setting: `members` = unnamed star in public show mode, `hidden` = not drawn, lines skip them.
- **Attendees as stardust**: around each event, faint small dots, one per check-in, scattered in a soft cloud near that event's members. Members stay the bright named stars. Dots from returning attendees (same attendee key at several events) are slightly brighter. Positions are random but seeded per event, so the sky stays stable. No names, no hover details on dust; the card for a clicked star can say "Events they worked on welcomed 312 people".
- **Countries strip** under the sky: "People from 38 countries" with small flags of the countries present so far, growing during Play.

### Semester Wrapped

A private, per-person card, available in the last 2 weeks of the semester (and afterwards in an archive).

- Content: "\<Name>'s semester", events you helped make, people you worked with, first time as OC (event name, if any), a strip of your patches in category colours, sugar notes received (count, and how many from participants).
- Personal counts are allowed here because only the person sees them.
- Buttons: **Share as image** (renders a 1080 × 1920 PNG for stories, via a server-side renderer or `html-to-image`) and **Keep private**. Nothing is published automatically.
- Notification when it's ready: "Your Semester Wrapped is here."

## Feature: Show mode (`/show`)

A full-screen slideshow that loops through sugar notes, the Quilt, the Constellation and recent events, for projectors before presentations, general assemblies and parties. Someone opens it, presses F, and it runs unattended. It replaces the separate projector view of the Constellation.

### The loop

Default playlist, about 3–4 minutes, then it starts over:

| # | Slide | Duration | Content |
| --- | --- | --- | --- |
| 1 | Title | 5 s | Section name, semester, "Made together" |
| 2 | Numbers | 6 s | Organisation-wide totals only: events, volunteers, check-ins ("about 410 different people"), countries, sugar notes. Never per person. Followed by a 10 s Countries slide: "People from 38 countries" with flags or a world map and the top countries by attendees; countries with fewer than 3 people in the period are grouped as "and N more countries" |
| 3 | Quilt | 15 s | Patches stitch in week by week, then zoom to the latest event |
| 4 | Sugar notes | 8 s each, 4–6 notes | One large note per slide: text, drawing, author (or "Anonymous"), recipient, event chip |
| 5 | Event spotlight | 10 s each, 2 events | Recent event: name, date, category, organisers, helpers, one approved participant thank-you if any |
| 6 | Constellation | 20 s | Plays the semester from week 1 |
| 7 | Closing | 8 s | Upcoming events + QR codes to the feedback page and the next sign-up |

**Note selection**: public, visible (approved) notes from the chosen time window; rank by recency and reactions, then take the top 12 and rotate 4–6 per loop so repeats are rare. Each loop reshuffles. Notes longer than 280 characters are skipped (they don't read well on a screen).

### Setup screen (`/show/setup`, members only)

- **Audience**: `Members only` (applies only the Not at all settings) or `Public` (applies every visibility setting, see Privacy settings). Default Public.
- **Slides**: checkboxes for each slide type, drag to reorder.
- **Time per slide**: slider 0.5×–2× of the defaults.
- **Time window**: last 2 weeks / last 4 weeks / whole semester.
- **Start** opens `/show?…` with all settings in the URL and enters fullscreen. **Copy link** copies the same URL to bookmark for the next event.
- Public audience links work without login and expire after 24 h (signed URL), so a forgotten tab on a shared laptop doesn't stay open forever.

### Playback

- Fixed 1920 × 1080 stage, scaled to fit the screen with letterboxing. Minimum text size on the stage: 28 px for names and meta, 44 px for note text.
- Screen Wake Lock API while playing; cursor hidden after 2 s without movement.
- Data refreshes in the background every 5 minutes and is cached (service worker or in-memory), so a dropped Wi-Fi connection keeps the loop going with the last data.
- Keyboard: Space pause/resume, ←/→ previous/next slide, F fullscreen, Esc exit to setup. A small control bar appears on mouse move.
- Transitions: 600 ms crossfade. With `prefers-reduced-motion`: instant switches, Quilt and Constellation show their final state.
- Dark navy stage background (matches Quilt/Constellation) so it works in dim rooms.

### Privacy in public audience mode

- Names on the Quilt and Constellation follow each member's settings.
- A sugar note is shown only if the recipient's **My sugar notes on screens** setting is Public. A named author whose setting isn't Public is shown as "A member".
- Private, pending, hidden and reported notes never appear. Participant notes appear only after OC approval.
- Event ratings and improvement comments never appear.

Attendee data on screens and the public site: only totals (check-ins, approximate different people, countries). On public surfaces, countries with fewer than 3 attendees in the shown period are grouped as "other countries". The count of different people is labelled "about" because one person may use several browsers.

## Privacy settings and onboarding

Every member chooses how visible they are in the appreciation visuals, with a 3-step slider per visual, defaulting to **Public**. The choice is made once at first app start and afterwards only edited on the profile; other pages just link there.

### Visibility levels

| Level | Who sees the member's name |
| --- | --- |
| Public (default) | Everyone, including public surfaces |
| Members only | Logged-in members; on public surfaces the member is an unnamed dot or star |
| Not at all | Nobody. Quilt: unlabelled dot, left out of name chips ("+1 more helper"). Constellation: not drawn, lines skip them |

**Public surfaces** = the projector show mode when run for an open audience (`/show?audience=public`, no login), image exports for social media, and any future public page. Everything inside the logged-in app counts as members only. Organisation-wide totals always include everyone, unnamed.

### Settings

One slider each, all default Public:

- **Semester Quilt**
- **Constellation map**
- **My sugar notes on screens**: whether public sugar notes to or from you can appear in show mode (Public = also for open audiences, Members only = only in members-only show mode, Not at all = never on screens). Doesn't change your board.

Not covered here: Semester Wrapped is private and only leaves via its own Share button; Sugar notes keep their per-note public/private choice.

Slider: three snap points labelled `Public` · `Members only` · `Not at all`. Use a native `<input type="range" min="0" max="2" step="1">` (or a segmented control styled as a track) with `aria-valuetext` set to the label. Under each slider: a one-line explanation that updates live, and a tiny preview (a named dot vs an unnamed dot vs nothing).

### First start (onboarding)

- Shown once per member, right after the first login (and once to every existing member at rollout), before the homepage. Full screen on mobile; centred 560 px card on desktop.
- Content: title "How visible do you want to be?", one sentence on what the Quilt and Constellation show, both sliders preset to Public, note "You can change this anytime in your profile.", buttons **Continue** and **Skip** (keeps defaults). Both set `member.onboarding_completed_at`.

### Profile

- New section **Appreciation & visibility** on the profile settings page, anchor `/profile#visibility`, with the same two sliders. Saves on change with a toast "Saved".

### Links from other pages

- `/together` (Quilt and Constellation) header: one small text link "Your visibility: Public · Change" to `/profile#visibility`. No setting controls on these pages.
- Show mode and exports show no link.

### Rules

- Applied server-side per request: the API decides per viewer (member or public) which names to send. A hidden name never reaches the client.
- Changes apply immediately; invalidate cached Quilt/Constellation data when a member changes a setting.
- Exported images can't be recalled; the export dialog says "Names are shown as each member has chosen right now."

## Desktop and mobile layouts

Breakpoints: mobile < 640 px, tablet 640–1023 px, desktop ≥ 1024 px (use the app's existing breakpoints if they differ). Design mobile first; most members use phones.

| Screen | Mobile (< 640 px) | Desktop (≥ 1024 px) |
| --- | --- | --- |
| Homepage | One column: header + unread pill, to-do (max 3), Latest sugar card, Quilt thumbnail, upcoming events. Floating "Thank someone" button above the tab bar | Two columns (about 2:1): left to-do + upcoming events; right Latest sugar + Quilt thumbnail. "Thank someone" button in the header |
| Own board | Back button, title, segmented Public/Private tabs full width, 2-column masonry, sticky bottom button "Pass some sugar on" | Max width 1120 px, centred; tabs left, "Thank someone" button right; 3–4 column masonry; pending-approval strip above the grid |
| Other's board | Same as own board without tabs and private notes; sticky "Thank \<name>" button | Same as own board; profile header (avatar, name, teams) left of the masonry on ≥ 1280 px |
| Compose | Full-screen page; Cancel left, title centred; fields stacked; drawing pad full width; Send sticky at bottom, above the keyboard | Modal dialog 560 px wide over the current page (route still `/sugar/new` for deep links); Esc / backdrop click closes with an "unsaved note" confirm in the app's own dialog component |
| Participant form | Single column, max width 480 px, large touch targets (≥ 44 px), no app navigation | Same centred column on a tinted background; no layout change needed |
| Quilt | Horizontal scroll grid, bottom sheet for details, legend in popover | Grid + 330 px detail panel side by side |
| Constellation | Not offered; show Quilt + "Best viewed on a big screen" | Inline on `/together` with the switch; full-screen show mode |
| Wrapped | Full-screen card (story format), share button uses Web Share API with the PNG | Card centred at 390 × 700, share downloads the PNG |
| Admin queue | List of cards with Keep / Remove | Table with author (revealed), recipient, text, reason, actions |

## Visual design and accessibility

Use the app's existing tokens first. The values below are what the mockups use and fit the ESN brand palette; use them only where the app has no equivalent.

| Role | Value | Use |
| --- | --- | --- |
| Ink | #1D1B3A | Text, dark buttons, Quilt background (#16143A) |
| Muted text | #5E5A72 | Meta lines, help text (passes 4.5:1 on white and #F6F3EE) |
| Page background | #F6F3EE | Sugar pages |
| Magenta | #EC008C | Primary sugar actions, heart, Party category |
| Cyan | #00AEEF | Trip category (dark text on it) |
| Orange | #F47B20 | Culture category (dark text on it) |
| Green | #7AC143 | Sports category (dark text on it) |
| Lavender | #A9A6F5 | Social category (dark text on it) |
| Note tints | #FFF1E3, #E3F5FC, #FBE3F1, #EEF6E2 | Card backgrounds, cycling |

- **Type**: the app's font. Mockups use Space Grotesk for headings and Inter for body. Note text 14–15 px on mobile, 15–16 px on desktop.
- **Shape**: cards 16–20 px radius, pills 999 px, buttons 14–16 px radius. Soft shadow only on the homepage Sugar card.
- **Icons**: one stroke icon set (the app's). No emoji in UI chrome.
- **Tone of copy**: warm, short, informal "you". Avoid gamified words (points, score, rank, top).

**Accessibility**

- Text contrast ≥ 4.5:1; white text only on magenta and navy. Category colours also differ in lightness, and the legend + patch labels carry the category in text.
- All controls are real buttons/links/inputs with labels; segmented controls use `role="tablist"`/`radiogroup` correctly; reaction buttons have `aria-pressed` and an accessible name ("Heart, 9").
- Rotating homepage card: pausable, no rotation with `prefers-reduced-motion`, `aria-live="off"`.
- Quilt patches and constellation stars are focusable buttons with names ("Salzburg Trip, 29–30 Nov, 3 organisers, 5 helpers"). Provide a "View as list" toggle on `/together` that shows the same data as a chronological list.
- Drawing is decorative for screen readers unless the author adds alt text (optional "Describe your drawing" field, max 120 chars).

## API, permissions, notifications, privacy

**Endpoints** (REST shown; use server actions/tRPC/GraphQL if that's what the repo uses)

| Method + path | Auth | Does |
| --- | --- | --- |
| `POST /api/sugar` | member | Create note (validates, sanitises SVG, sets status, rate-limits) |
| `GET /api/sugar/board/:type/:id?tab=&cursor=` | member | Board page; private tab only for the recipient or team members |
| `GET /api/sugar/latest` | member | 3 newest public visible notes for the homepage |
| `PATCH /api/sugar/:id` | recipient / OC / author | `hide`, `approve`, `decline`, `delete` (author, 24 h) |
| `POST /api/sugar/:id/reactions` / `DELETE …/:kind` | member | Toggle reaction |
| `POST /api/sugar/:id/report` | member | Report; sets status `reported` |
| `GET/PATCH /api/admin/sugar/reports` | Board/HR | Review queue; only place anonymous authors are revealed |
| `GET /api/feedback` / `POST` | attendee key header, or event + name pick | Unrated recent events for this key / submit rating, comment, thank-you |
| `GET /api/together?semester=` | member | Quilt + Constellation data (events, categories, contributors, cached) |
| `GET /api/wrapped/me` | member | Own Wrapped stats |

**Permission rules (enforce server-side)**

- Private notes: readable only by the recipient (or members of the recipient team) and Board/HR when reported.
- Anonymous notes: the API response never contains author fields for non-admins. Write a test for this.
- Members can't write to themselves; participants can only write about events their key (or picked name) attended, within 7 days after the event.

**Notifications** (use the app's existing channel: push, email or in-app)

- New note on your board: in-app badge immediately; email/push as a **weekly digest** (Sunday evening), not per note.
- Anonymous public note waiting for your OK: in-app immediately.
- Post-event nudge to helpers and OC, 1 day after the event: "Want to thank someone from \<event>?" opening compose with the event prefilled. Max one nudge per member per day.
- Participant notes waiting for OC approval: in-app to the event's OC.
- Wrapped ready: once per semester.

**Privacy and data protection (GDPR)**

- No participant emails are collected. If the optional email field is added later, update the privacy notice first.
- The attendee key is pseudonymous. Add one line to the check-in privacy notice: the browser stores a random ID to link your check-ins and feedback. Keep `event_feedback` anonymised after the semester (drop `attendance_id`).
- When a member leaves and is deleted: their written notes stay on recipients' boards as "A former member"; notes on their own board are deleted.
- Visibility settings live on the profile and are asked once at first start (see Privacy settings and onboarding); the API applies them per viewer.

## Milestones and acceptance criteria

Ship in four milestones, each as its own PR (or PR series) behind a feature flag `appreciation`.

1. **M1: Sugar notes core.** Data model, compose with drawing, boards, reactions, moderation, admin queue, homepage Latest sugar card + unread pill, nav changes. Remove the ranking list.
2. **M2: Participant feedback.** Attendee key at check-in, `/feedback` page with the unrecognised-browser fallback, success-screen and WhatsApp-link prompts, OC approval, event rating summary for OC/Board. Ticketing stays on the external platform.
3. **M3: Semester Quilt.** `event_contribution` view, `/together` with desktop and mobile layouts, homepage thumbnail, list view.
4. **M4: Show pieces.** Constellation map + show mode slideshow with setup screen, Semester Wrapped + image export, post-event nudges and weekly digest.

**Acceptance criteria**

- [ ] A member can send a public signed note with a drawing to another member on a 375 px wide phone and on desktop, and it appears on the recipient's Public tab.
- [ ] An anonymous public note stays invisible to everyone but the recipient until approved; its author never appears in any non-admin API response (covered by a test).
- [ ] Private notes are not readable by anyone other than the recipient/team (covered by a test).
- [ ] Malicious SVG (script, event handlers, external hrefs) is stripped on save (covered by a test).
- [ ] Reactions toggle, persist and show correct counts; not available on private notes.
- [ ] A participant who checked in opens /feedback in the same browser the next day, sees that event without typing anything and rates it in one tap; the thank-you reaches the OC boards after approval. In another browser they can pick the event and their name instead.
- [ ] A new member sees the visibility step once after first login with both sliders on Public; changing a slider in the profile immediately changes how their name appears on `/together` for members and in public show mode, and a hidden name is absent from every API response (covered by a test).
- [ ] Show mode runs for 30 minutes unattended on a 1080p projector without the screen sleeping, survives a 2-minute Wi-Fi drop, and in Public audience mode shows no note whose recipient set "My sugar notes on screens" below Public (covered by a test).
- [ ] Quilt, Constellation and show mode display attendance only as totals and dots: no API response used by them contains attendee names, attendee keys or individual attendance rows (covered by a test).
- [ ] Event ratings with fewer than 3 responses are not shown.
- [ ] The Quilt shows every logged event of the semester in the right week with correct OC/helper dots, and contains no per-person counts or sorting.
- [ ] Homepage order on mobile: header, to-do (≤ 3), Latest sugar, Quilt thumbnail, upcoming events; two-column layout on desktop.
- [ ] All new screens pass axe checks with no serious issues and work with keyboard only.
- [ ] The ranking list and its nav link are gone.

**Open questions for the board**

- Should Board get a private view of who received no notes this semester, to quietly make sure nobody is overlooked?
- Which teams/positions exist as recipients, and who maintains team membership?
- Do we want the optional email field at check-in later (one-tap feedback emails), and who writes the privacy-notice line?
- Should alumni keep read access to their board after leaving?
