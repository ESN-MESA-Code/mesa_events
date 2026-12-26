// Which door a request goes through (docs/website/DEPLOY.md, "Host routing").
// Pure, so tests/unit/siteRouting.test.ts can cover it; proxy.ts acts on the
// answer.
//
// - On a public host (PUBLIC_SITE_HOSTS) the website answers: an allowlisted
//   path is rewritten to its page under /site (the address stays), every
//   other path is a 404 – deny by default. The internal app, /login and
//   /api/* never answer there, and no session is created.
// - On the app host everything is the internal app, except /site/… – the
//   website's preview (when enabled), or a redirect to the public host.

export const SITE_PREFIX = "/site";

/** The static pages of the website (top-level paths on the public host). */
export const SITE_PAGES = [
  "events",
  "together",
  "esncard",
  "partners",
  "get-involved",
  "about",
  "contact",
  "faq",
  "code-of-conduct",
  "satzung",
  "impressum",
  "datenschutz",
] as const;

/** Event categories ("families") the events list filters by. */
export const EVENT_FAMILIES = ["party", "trip", "culture", "sport", "social"] as const;
export type EventFamily = (typeof EVENT_FAMILIES)[number];

export type SiteRoute =
  /** Not the website: the internal app's pipeline (session, login wall). */
  | { kind: "app" }
  /** Serve this path under /site; the browser keeps its address. */
  | { kind: "rewrite"; pathname: string }
  /** A website file to serve as it is (generated OG images, photos under /site, Next.js internals). */
  | { kind: "pass" }
  | { kind: "redirect"; location: string }
  | { kind: "not-found" }
  | { kind: "method-not-allowed" };

export type SiteRouting = {
  /** The response is the public website (its CSP, no session, no login). */
  site: boolean;
  route: SiteRoute;
};

export type SiteRoutingConfig = {
  publicHosts: string[];
  /** /site/… on the app host serves the preview */
  preview: boolean;
  /** Where /site/… on the app host redirects when the preview is off */
  publicOrigin?: string;
};

const SLUG = "[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?";
const EVENT_PAGE = new RegExp(`^/events/(${SLUG})$`);
const EVENT_ICS = new RegExp(`^/events/(${SLUG})/calendar\\.ics$`);
// Next.js names generated metadata images opengraph-image-<hash> / twitter-image-<hash>.
const GENERATED_IMAGE = new RegExp(`^${SITE_PREFIX}(?:/events/${SLUG})?/(?:opengraph|twitter)-image(?:-[a-z0-9]+)?$`);
// Photos dropped into public/site/photos/ (content/site/photos.ts) and partner logos in public/site/partners/.
const SITE_FILE = new RegExp(`^${SITE_PREFIX}/(?:photos/[a-z0-9][a-z0-9._-]*\\.(?:jpe?g|png|webp|avif)|partners/[a-z0-9][a-z0-9._-]*\\.(?:png|webp|svg))$`, "i");

/** Hostname without port, lowercase. */
export function hostnameOf(host: string | null | undefined): string {
  return (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/^\[(.*)\]$/, "$1");
}

export function isPublicHost(host: string | null | undefined, publicHosts: string[]): boolean {
  const name = hostnameOf(host);
  return name !== "" && publicHosts.includes(name);
}

/** The events list's filter from its query (?family=party&free=1) as a static page key ("party-free", "all"). */
export function eventsFilterKey(search: URLSearchParams): string {
  const family = search.get("family") ?? "";
  const free = ["1", "true", "yes", "on"].includes((search.get("free") ?? "").toLowerCase());
  const f = (EVENT_FAMILIES as readonly string[]).includes(family) ? family : "all";
  return free ? `${f}-free` : f;
}

/** Every filter key (generateStaticParams of the filtered events list). */
export function allEventsFilterKeys(): string[] {
  return ["all", ...EVENT_FAMILIES].flatMap((f) => [f, `${f}-free`]);
}

export function parseEventsFilterKey(key: string): { family: EventFamily | null; free: boolean } {
  const free = key.endsWith("-free");
  const f = free ? key.slice(0, -"-free".length) : key;
  return { family: (EVENT_FAMILIES as readonly string[]).includes(f) ? (f as EventFamily) : null, free };
}

/**
 * The page under /site that answers a public path, or null (404).
 * `pathname` is the public path, e.g. "/events/ski-day".
 */
export function sitePathFor(pathname: string, search: URLSearchParams = new URLSearchParams()): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/") return SITE_PREFIX;
  if (path === "/events") {
    if (search.has("family") || search.has("free")) return `${SITE_PREFIX}/events-filter/${eventsFilterKey(search)}`;
    return `${SITE_PREFIX}/events`;
  }
  if (EVENT_PAGE.test(path) || EVENT_ICS.test(path)) return SITE_PREFIX + path;
  if (path === "/robots.txt" || path === "/sitemap.xml" || path === "/calendar.ics") return SITE_PREFIX + path;
  const page = path.slice(1);
  if ((SITE_PAGES as readonly string[]).includes(page)) return `${SITE_PREFIX}/${page}`;
  return null;
}

/** The website's default link preview image (app/(public)/site/og.png). */
export const DEFAULT_OG_IMAGE_PATH = `${SITE_PREFIX}/og.png`;

/** The path the website's 404 page answers on (app/(public)/site/[...missing]). */
export const SITE_NOT_FOUND_PATH = `${SITE_PREFIX}/not-found`;

export function routeRequest(
  req: { host: string | null | undefined; pathname: string; search?: URLSearchParams; method?: string },
  cfg: SiteRoutingConfig
): SiteRouting {
  const search = req.search ?? new URLSearchParams();
  const method = (req.method ?? "GET").toUpperCase();
  const { pathname } = req;

  if (isPublicHost(req.host, cfg.publicHosts)) {
    // Next.js internals (scripts, dev reload) – never an app route.
    if (pathname.startsWith("/_next/") || pathname.startsWith("/__nextjs")) return { site: true, route: { kind: "pass" } };
    if (method !== "GET" && method !== "HEAD") return { site: true, route: { kind: "method-not-allowed" } };
    if (pathname === DEFAULT_OG_IMAGE_PATH || GENERATED_IMAGE.test(pathname) || SITE_FILE.test(pathname)) return { site: true, route: { kind: "pass" } };
    if (pathname === "/favicon.ico" || pathname === "/icon.svg" || pathname === "/apple-icon.png") return { site: true, route: { kind: "pass" } };
    const target = sitePathFor(pathname, search);
    return { site: true, route: target ? { kind: "rewrite", pathname: target } : { kind: "not-found" } };
  }

  // App host: /site/… is the website's preview.
  if (pathname === SITE_PREFIX || pathname.startsWith(`${SITE_PREFIX}/`)) {
    if (cfg.preview) {
      if (method !== "GET" && method !== "HEAD") return { site: true, route: { kind: "method-not-allowed" } };
      const rest = pathname.slice(SITE_PREFIX.length) || "/";
      // The filtered events list is a static page per filter.
      if ((rest === "/events" || rest === "/events/") && (search.has("family") || search.has("free"))) {
        return { site: true, route: { kind: "rewrite", pathname: `${SITE_PREFIX}/events-filter/${eventsFilterKey(search)}` } };
      }
      return { site: true, route: { kind: "pass" } };
    }
    if (cfg.publicOrigin) {
      const rest = pathname.slice(SITE_PREFIX.length) || "/";
      const query = search.toString();
      return { site: false, route: { kind: "redirect", location: `${cfg.publicOrigin}${rest}${query ? `?${query}` : ""}` } };
    }
    return { site: false, route: { kind: "not-found" } };
  }

  return { site: false, route: { kind: "app" } };
}
