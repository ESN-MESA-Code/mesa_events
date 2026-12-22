# Public website – deployment

The public website of ESN MESA München is part of the same Next.js deploy as
the internal events platform. A request's **Host** decides which one answers
(`proxy.ts` → `lib/site/hostRouting.ts`). Nothing below is set up yet: this is
the preparation for the day the public domain points here.

## How it fits together

| Piece | Where |
| --- | --- |
| Pages | `app/(public)/site/…` – own root layout (`app/(public)/layout.tsx`), static + ISR (revalidate 600–900 s) |
| Data | `lib/public-data/` only: anon key, no cookies, reads the views `site_events`, `site_notes`, `site_semester_stats`, `site_quilt` |
| Copy | `content/site/*.ts` (English pages, German legal texts verbatim, FAQ, partners) |
| Photos | `content/site/photos.ts` + `public/site/photos/` (see the README there) |
| Fonts | `components/fonts/site.ts` – Lato, self-hosted (`@fontsource/lato`) |
| Boundary | ESLint `no-restricted-imports` for `app/(public)`, `components/site`, `lib/site`, `lib/public-data`, `content/site` |

The internal app moved into the route group `app/(internal)/` (its root
layout, unchanged). `app/api`, `app/actions` and the icons stay at the root.
Any new top-level app route must go into `app/(internal)/` too: with two root
layouts, a page outside both groups has no layout.

## Host routing

On a host listed in `PUBLIC_SITE_HOSTS`:

- only the website's pages are rewritten to `/site/<page>`: `/`, `/events`,
  `/events/<slug>`, `/events/<slug>/calendar.ics`, `/together`, `/esncard`,
  `/get-involved`, `/about`, `/contact`, `/faq`, `/code-of-conduct`,
  `/satzung`, `/impressum`, `/datenschutz`, `/robots.txt`, `/sitemap.xml`;
- `/events?family=…&free=1` maps to one of 12 prebuilt filter pages
  (`/site/events-filter/<key>`), so the filters work without JavaScript and stay static;
- passed through: `/_next/*` (incl. the image optimiser), `/site/og.png`,
  generated OG images, `/site/photos/*` (raster files), `/site/partners/*`, the icons;
- **everything else is a 404** (deny by default): no `/login`, no `/api/*`,
  no internal page, no `/site/…` prefix; methods other than GET/HEAD get 405;
- no Supabase session is read or refreshed; responses carry the website's own
  security headers (below) and never a `Set-Cookie`.

On the app host everything works as before. `/site/…` is a **preview** of the
website there (links are prefixed by `components/site/PreviewLinks.tsx`),
marked `noindex`; with the preview off it redirects (308) to the public origin.

## Environment

| Variable | Example | Meaning |
| --- | --- | --- |
| `PUBLIC_SITE_HOSTS` | `mesa.esn-germany.de,www.mesa.esn-germany.de` | Hostnames that get the website (no port). Read at request time by `proxy.ts`. Empty: no public host, only the preview. |
| `PUBLIC_SITE_URL` | `https://mesa.esn-germany.de` | Canonical origin for metadata, sitemap, robots, OG images. Default: `https://` + first host. **Read at build time** for the static pages: set it before `next build`. |
| `PUBLIC_SITE_PREVIEW` | `on` / `off` | `/site/…` on the app host. Default: on outside production and on staging. |
| `APP_BASE_URL` | `https://<app host>` | The app (footer: Event feedback → `/feedback`, Members login → `/login`). Build time as well. |
| `NEXT_PUBLIC_SUPABASE_URL`, anon key | – | as for the app; `next.config.ts` allows the optimiser to load `…/storage/v1/object/public/**` from this origin (event covers). |

Staging (`NEXT_PUBLIC_APP_ENV=staging`) sends `noindex` on every website page.

## Password (until launch)

The website is not public yet: every response of it – on the public host and
in the `/site` preview – is a small "Coming soon" page with a password field
until the password is entered (`proxy.ts`, `lib/siteAccess.ts`). IT manages it
on **Admin → Public website**:

- **Set / change password** (10+ characters). Only an scrypt hash is stored
  (`public.site_access`, admins only by RLS, left out of backups). A correct
  password leaves a cookie for 30 days, an HMAC over that hash
  (`SITE_ACCESS_SECRET`, default the service-role key): changing the password
  signs every browser out.
- **Make the website public** – the flag for launch day; **Lock the website
  again** turns it back on. Changes apply within 10 seconds (the proxy caches
  the setting).

Fails closed: after the migration the site is locked without a password (no
one gets in until IT sets one), and so it stays when the setting cannot be
read. While locked, only Next.js's files and the tab icons answer;
`robots.txt` disallows everything, every response is `noindex` and
`Cache-Control: private, no-store`. Wrong passwords are rate-limited (10 per
client, 100 overall per 15 minutes).

Note: the website's *data* comes from the database views `site_events`,
`site_notes` and `site_semester_stats`, which the anon key can read through
the Supabase API by design (they hold only what the website shows). The
password hides the website, not those views.

## Going live (prepare, do not do yet)

1. Decide the public domain (open question: keep the current domain or move it).
2. Vercel: add the domain to the project (Settings → Domains); point DNS
   (`CNAME` to `cname.vercel-dns.com`, or the apex `A` record Vercel shows).
   Docker/self-hosted: route the domain to the same container.
3. Set `PUBLIC_SITE_HOSTS`, `PUBLIC_SITE_URL`, `APP_BASE_URL`; redeploy (build-time values).
4. Optionally `PUBLIC_SITE_PREVIEW=off` in production once the domain works.
5. On Admin → Public website, **Make the website public** (until then every page asks for the password).
6. Check: `curl -I https://<domain>/` (200, CSP without nonce), `/login` and `/api/jobs/run` (404), `/robots.txt`, `/sitemap.xml`.
7. Old site paths: the inventory (`docs/website/content-inventory.md`) lists each old path and its new home; add redirects for the ones that changed.

**Cookies.** The app's Supabase cookies are host-only (no `Domain`
attribute), so they are never sent to a different public hostname. Do not
add a parent-domain cookie scope later: the website must stay cookieless
(apart from the host-only, HttpOnly password cookie until launch, which
carries no session).

## Content Security Policy

The app uses a per-request nonce CSP, which forces every page to render
dynamically. The website's pages are static and cached (ISR), so they cannot
carry a per-request nonce. They get their own policy
(`publicSiteContentSecurityPolicy` in `lib/securityHeaders.ts`):

`default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: <supabase>; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; frame-src 'none'; form-action 'self'; base-uri 'self'; object-src 'none'; worker-src 'none'` (+ `upgrade-insecure-requests` on https).

`'unsafe-inline'` for scripts is needed for Next.js's inline bootstrap scripts
on static pages. It is acceptable here because the threat it guards against,
injected HTML, has no way in: no user-written HTML is rendered (React escapes
text, Markdown comes only from the repo, note drawings are shown as
`<img src="data:image/svg+xml…">`, never inlined), the host has no session or
cookies to steal, there are no third-party scripts, and `connect-src 'self'`
plus `form-action 'self'` stop data from leaving. Clickjacking is blocked by
`frame-ancestors 'none'`. Alternative if this is ever not enough: hashes of
the inline scripts at build time (Next.js's experimental SRI) – not needed now.

## Third parties and analytics

No requests to other hosts: fonts are self-hosted, maps are links to
OpenStreetMap / Google Maps (no embeds), event covers go through the
optimiser on this host, Instagram is a link. **No analytics at launch.**
If wanted later, the privacy-friendly option is cookieless, self-hosted
counting without personal data (e.g. Plausible or Umami self-hosted on an
own subdomain, added to `connect-src`), plus a line in the Datenschutz text.
Vercel Web Analytics is also cookieless but would need a board decision and
a Datenschutz update.

## Drop-in slots

| Slot | How |
| --- | --- |
| Photos | `public/site/photos/<name>` as listed in its README; update alt, credit, consent in `content/site/photos.ts`. Rebuild. |
| Kelson Sans | font files into `components/fonts/kelson/`, then change one line in `components/fonts/site.ts` (see the README there). |
| Partner logos | `public/site/partners/<name>.svg|png`, set `logo` in `content/site/partners.ts` (needs permission). |
| Event covers | the event's cover image in the app (`site_events.cover_image_url`), public storage bucket. |

## Local preview

- `npm run dev:local -- -p 3102`, then **http://site.localhost:3102** (the
  public host; `scripts/dev-local.mjs` sets `PUBLIC_SITE_HOSTS=site.localhost`),
  or **http://localhost:3102/site** (the preview on the app host).
- Screenshots: `node scripts/site-screenshots.mjs [baseUrl]` → `docs/website/screenshots/`
  (`SITE_SHOTS_ONLY=home,esncard`, `SITE_SHOTS_WIDTHS=375`, `SITE_SHOTS_OUT=<dir>` for a subset).
- E2E: `tests/e2e/public-site.spec.ts` (Playwright starts the production build with `PUBLIC_SITE_HOSTS=site.localhost`).
