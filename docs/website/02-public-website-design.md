# ESN MESA public website redesign: design document

Dec 13, 2026 · @Cevin

## Summary

Rebuild the public ESN MESA website as part of the existing events app: one deploy, public pages pre-rendered and fed by the app's public data layer, styled strictly by the ESN visual identity. The site's job is to get international students from "I just arrived in Munich" to "I'm signed up for an event" in two taps, and to show who makes ESN MESA happen.

**Key decisions**

- **Same deploy** as the internal tool, with a separate public route group and data layer (see Architecture).
- **ESN visual identity** (2019 logo, ESN colour palette, Kelson Sans + Lato) replaces the current generic Material-style look.
- **Events come from the internal tool**; ticket purchase stays on the external ticketing platform and is linked per event.
- **English first**, German as a second language later. Most visitors are international students.
- **No CMS at launch**; static pages live in code, dynamic content comes from the app. Payload can be added later in the same app.
- **Content parity**: every piece of content on the current site moves over (pages, texts, links, legal pages, partner and ESNcard information). Nothing is dropped without an explicit decision; the inventory in Open questions tracks this.
- **Appreciation content** (sugar notes, Quilt, numbers) appears on the public site only within each member's Public visibility setting.

## Current site

[mesa.esn-germany.de/events](https://mesa.esn-germany.de/events) is a client-rendered JavaScript app. Without JavaScript it serves only a page titled "Home | ESN MESA München", a meta description about supporting Erasmus and international students in Munich, and a notice to enable JavaScript. Its theme colour is #1976d2, the default blue of Material UI rather than an ESN colour.

What that means for the redesign:

- **Search engines and link previews see almost nothing.** Event pages shared on WhatsApp or Instagram show no title, date or image. The redesign must server-render or pre-render every public page with real HTML and Open Graph tags.
- **The look isn't ESN.** A default framework colour instead of the ESN palette and fonts.
- **To verify before writing the page-by-page plan in detail:** the current menu items, page list, event fields and footer could not be read automatically. Someone should list them (or share screenshots) so nothing the current site offers is lost, especially legal pages (Impressum, Datenschutz) and partner/ESNcard information.

## ESN visual identity rules

The site follows the ESN Visual Identity Manual (VIM). ESN adopted its current logo in 2019; the update [kept the original colour palette](https://esn.org/node/530) and made the star's branches equal length, and section logos carry the section name on a second line under the descriptor. The detailed rules below come from the [2016 VIM](https://www.esn.pl/sites/default/files/pages/esn-visual-identity-manual-2016_0.pdf), the latest version publicly available; **check them against the current VIM and Brand Package on the ESN Wiki before launch**, and use the official ESN MESA section logo files from there, never a redrawn logo.

### Colours

| Name | HEX | Web use |
| --- | --- | --- |
| Cyan | #00AEEF | Accent, links on dark backgrounds, category colour |
| Magenta | #EC008C | Primary call-to-action buttons |
| Green | #7AC143 | Accent, category colour |
| Orange | #F47B20 | Accent, category colour |
| Dark Blue | #2E3192 | Header/footer backgrounds, headings, primary text accents |
| Black / White | #000000 / #FFFFFF | Body text, backgrounds |

The VIM says these values can't be altered and not every colour has to appear every time. For web accessibility: white text passes on Dark Blue (about 10.7:1); on Magenta it reaches only about 4.3:1, so magenta buttons use bold text of at least 19 px (WCAG large text). Cyan, Green and Orange need black or Dark Blue text, never white. Body text on white is black.

### Typography

- **Kelson Sans** (Light, Regular, Bold) for headings and large display text, in any ESN colour; white on photos.
- **Lato** (Regular, Bold) for body text, always black or white.
- Both fonts are free and in the Brand Package. Self-host them (woff2) rather than loading from third parties, for speed and GDPR. Fallback stack: `Lato, "Helvetica Neue", Arial, sans-serif`.
- Web sizes (derived from the VIM's print scale): H1 48–72 px, H2 32–36 px, H3 20 px Kelson Light, body 16–18 px Lato with 1.5 line height.

### Logo and star

- Use the section logo unchanged: no recolouring, effects, cropping or separating elements (only the star may stand alone). Clear space around it = the width of the letter "I".
- Full colour on white is preferred. On photos or dark backgrounds use the white version, or place the colour logo on a white box.
- The star alone: only its four colours (no Dark Blue), flat, full opacity, no strokes. Rotation at most 20°. It may be cut by the viewport edge to exactly a quarter or a half, once per page. A half star bleeding off the hero's corner is the main decorative device.

### Imagery

- Real photos from MESA events, people-centred. The VIM's colour overlay (desaturated photo with an ESN colour overlay) suits hero and section banners; use one colour per image, not several at once.
- Videos: 16:9, subtitles, licensed music, logo shown at the end.

## Sitemap

Six top-level sections in the main navigation, in this order. Events comes first because that is what most visitors want.

![Sitemap](diagrams/sitemap.png)

Routes: `/`, `/events`, `/events/:slug`, `/together`, `/esncard`, `/get-involved`, `/about`, `/contact`, `/impressum`, `/datenschutz`. The footer's Feedback link goes to the app's `/feedback` page; Members login goes to the internal app's domain. Ticket purchase always opens the external ticketing platform in a new tab.

## Page by page

### Homepage

Top to bottom:

1. **Header**: ESN MESA section logo (left), navigation, magenta button "See events". On mobile: logo + menu button; the button stays in the menu.
2. **Hero**: colour-overlay photo from a MESA event (one ESN colour), Kelson Bold headline "Your exchange in Munich starts here", one line on what ESN MESA does, buttons **See upcoming events** (magenta) and **Get your ESNcard** (white outline). Half ESN star bleeding off the bottom-right corner.
3. **Next events**: the next 3–4 events as cards (image, date block, title, category chip, price or "free", "Tickets" link if sold externally). "All events" link.
4. **New in Munich?** three tiles: ESNcard, Buddy match, Get involved.
5. **Made together** (appreciation): the latest public sugar notes as a slow carousel + one line of semester numbers ("17 events, 48 volunteers, people from 38 countries this semester") + link to Together. Hidden entirely if there is not enough public content (fewer than 3 notes).
6. **Partners**: logo strip, greyscale, colour on hover.
7. **Footer**: Dark Blue background, white logo, socials, office address and hours, Impressum, Datenschutz, Feedback, Members login, ESN Germany and ESN International links.

### Events (`/events`, `/events/:slug`)

- List: upcoming events, grouped by week, filter chips by category (Party, Trip, Culture, Sports, Social) and "Free only". Past events of the semester below, collapsed.
- Event card fields: cover image, date and time, title, category, location (district), price, status ("Few spots left", "Sold out").
- Detail page: hero image, all facts in a side box (date, time, meeting point with map link, price, what to bring), description, organisers' first names (per visibility setting), **Buy tickets** button linking to the external platform, add-to-calendar (.ics), share button. After the event: "How was it?" link to `/feedback`.
- Data comes from the internal tool's events; the ticket URL is a field on the event.

### Together (`/together`)

Public version of the appreciation features: a wall of public sugar notes (masonry, newest first), the Semester Quilt in read-only form, and the semester numbers. Explains in one paragraph that this is how ESN MESA thanks its volunteers.

### ESNcard (`/esncard`)

What the ESNcard is, price, how and where to get it in Munich (office hours, events), and a link to the national discount list. Content to be taken over from the current site and checked with ESN Germany's ESNcard information.

### Get involved (`/get-involved`)

Becoming an active member (what it means, time commitment, how to apply), Buddy match, and a short FAQ. Ends with an application button (form in the app or an external form, to be decided).

### About us (`/about`)

Who we are (ESN MESA within ESN Germany and ESN International, the universities served), board and team leads with photo and role (opt-in), partners with logos and short descriptions.

### Contact (`/contact`)

Office address with map, office hours, general email and position mailboxes (from the Google Workspace), socials. No contact form at launch (avoids spam handling).

### Legal

Impressum and Datenschutz, taken over from the current site and reviewed for the new data flows (attendee key, public widgets, analytics if any).

## Appreciation content on the public site

The public site shows only what every person involved has set to **Public** (see the appreciation spec, Privacy settings). The website counts as a public surface, so the onboarding text for that level must say "also on our public website".

| Element | Where | Data | Rules |
| --- | --- | --- | --- |
| Sugar notes wall | `/together`, carousel on homepage | Public, approved notes; recipient's screens setting = Public | Named authors not set to Public show as "A member"; anonymous stays anonymous |
| Semester Quilt (read-only) | `/together` | `event_contribution` | Names only for members set to Public; others unnamed dots |
| Semester numbers | Homepage, `/together` | Organisation-wide counts | No per-person numbers |
| Organisers on event pages | `/events/:slug` | Event OC | First names only, per Quilt setting |

- Rendered server-side from the public data layer (database views that already apply the settings); cached and revalidated every 10–15 minutes.
- `noindex` on `/together` and on embeds, so volunteers' names don't end up in search results; event pages stay indexable but show organiser names only to visitors, not in metadata.
- Removing a member's Public setting removes their name from the site within one revalidation cycle.

## Design direction and layout

> **Changed on 2026-12-14** (user feedback on the running site): the overall look is **light and happy** – white pages with soft glows in the ESN colours and Dark Blue headlines, photos in their real colours beside the headline instead of under a colour overlay, a white header with the colour logo at 84–104 px. Where the text below says "overlay photo", "flat" or "no glows", this paragraph wins. The star-map look belongs to the Constellation on `/together` only; nowhere else. `/events` starts with a month calendar whose job is the overview: readable bars and an agenda, no photos needed. Details: `docs/DECISIONS.md`.

The new site should feel modern, calm and confident: an editorial layout with large Kelson Sans headlines, generous white space and real photos, where the ESN colours appear as bold flat fields rather than as decoration everywhere. Elegant comes from restraint; interesting comes from a few signature moments.

### Design principles

- **One colour per section.** Each homepage section takes one ESN colour as a full-width field or a large accent (events cyan, ESNcard orange, get involved green, together magenta); Dark Blue carries header, footer and headings. Never all colours in one block (the VIM warns against the "circus" effect).
- **Type does the work.** Oversized Kelson Bold headlines (up to 72–96 px on desktop), short lines, Lato body at 18 px. Few boxes and borders; sections separated by space and colour, not lines.
- **Photos with the ESN overlay.** Hero and section banners use desaturated photos with a single ESN colour overlay; event cards use the original photo.
- **Flat and crisp.** No gradients, glows or drop-shadow-heavy cards; corners 16–24 px; the star always flat.

### Signature moments

- **Hero**: full-bleed overlay photo, headline in white Kelson Bold, a half ESN star cut by the viewport edge, which slowly turns by a few degrees on scroll (within the VIM's 20° limit).
- **Event rail**: date blocks in the event's category colour, large and typographic ("17 DEC"); on mobile a horizontally scrolling rail with snap.
- **Made together**: the Semester Quilt stitches itself in when it scrolls into view; sugar notes drift by as a slow carousel with their drawings.
- **Numbers**: big counting-up figures on a magenta field (events, volunteers, check-ins, countries), with a strip of flags for the countries people came from.
- Motion is subtle (200–600 ms, ease-out) and switched off with `prefers-reduced-motion`.

### Layout rules

|  | Mobile (< 640 px) | Tablet (640–1023 px) | Desktop (≥ 1024 px) |
| --- | --- | --- | --- |
| Grid | 4 columns, 20 px margins | 8 columns, 32 px margins | 12 columns, max width 1200 px, 80 px gutters outside |
| Navigation | Logo + menu button; full-screen menu with large links and the CTA at the bottom | Same as mobile | Horizontal nav, CTA button right, header becomes compact on scroll |
| Hero | 80% of viewport height, headline 40–48 px, buttons stacked full width | 70% height, headline 56 px | 80% height, headline 72–96 px, buttons side by side |
| Event cards | Horizontal snap rail, 85% card width | 2 columns | 3–4 columns |
| Together wall | 1 column | 2 columns masonry | 3 columns masonry |
| Footer | Stacked sections, accordion for link groups | 2 columns | 4 columns |

- Touch targets at least 44 px; body text at least 16 px on mobile.
- Performance budget: Largest Contentful Paint under 2.5 s on a mid-range phone over 4G; images as AVIF/WebP with responsive sizes; fonts self-hosted, preloaded, `font-display: swap`.
- Accessibility: WCAG 2.1 AA, visible focus states in Dark Blue, skip link, semantic headings, alt text on every photo.
- Social previews: Open Graph image per event (generated from cover image, title and date in the ESN style).

## Architecture

The public site lives in the same Next.js deploy as the internal tool, behind a strict boundary: public pages may only read through the public data layer.

![Architecture](diagrams/architecture.png)

- **Route groups**: `app/(public)` and `app/(app)`. Middleware denies every route by default unless it is on the public allowlist; the host decides which group answers (public domain vs app domain).
- **Public data layer**: one module (e.g. `lib/public-data`) that reads only from database views applying visibility settings (`public_events`, `public_notes`, `public_semester_stats`). A lint rule forbids public routes from importing internal data access; ideally it uses a database role with SELECT on those views only.
- **Rendering**: static generation with revalidation every 10–15 minutes (ISR) for all public pages; event pages revalidate on event update.
- **Domains**: the public site keeps the current address mesa.esn-germany.de (needs a DNS record from ESN Germany pointing to Vercel); the internal tool gets its own domain or subdomain. Session cookies are scoped to the app domain only.
- **Tickets**: each event stores the external ticket URL; the public site only links out. No ticket data is imported.
- **CMS**: none at launch. Static page texts live as MDX files in the repo, edited by IT. Add Payload into the same app when the PR team needs to edit pages themselves.
- **Analytics**: privacy-friendly and cookieless (e.g. self-hosted Plausible or Vercel Web Analytics), so no cookie banner is needed; confirm with the Datenschutz text.

## Content inventory, open questions and next steps

### Content inventory (content parity)

The current site renders only with JavaScript, so its content couldn't be read automatically. Before building, list every page and block of the current site here and map it to the new structure; nothing is removed without a decision in the last column.

| Current page / block | URL | New location | Decision |
| --- | --- | --- | --- |
| Events list | /events | `/events` | Keep, redesigned |
| *to fill in* |  |  |  |

### Open questions

- Can ESN Germany point mesa.esn-germany.de to Vercel, or must the site stay on ESN Germany's hosting?
- Is the current VIM (2019 logo version) and the ESN MESA section logo set available from the ESN Wiki Brand Package? Who in the section has access?
- Which photos may be used publicly (consent from people shown)? Is there a shared photo folder?
- English only at launch, or English and German from the start?
- Where do member applications go: a form in the app, or the existing external form?

### Next steps

- [ ] Fill in the content inventory from the current site.
- [ ] Get the Brand Package (logos, fonts, overlay template) and check the rules above against the current VIM.
- [ ] Mock up the homepage (desktop and mobile) and one event page on the design canvas.
- [ ] Review with the board and PR team.
- [ ] Implement in Claude Code against the repo, after the appreciation milestones M1–M3.
