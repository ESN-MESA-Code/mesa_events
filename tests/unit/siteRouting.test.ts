import { describe, expect, it } from "vitest";
import { allEventsFilterKeys, eventsFilterKey, hostnameOf, isPublicHost, parseEventsFilterKey, routeRequest, sitePathFor, type SiteRoutingConfig } from "@/lib/site/hostRouting";
import { appUrl, publicSiteHosts, publicSiteUrl, sitePreviewEnabled } from "@/lib/site/config";
import { publicSiteContentSecurityPolicy, publicSiteHeaders } from "@/lib/securityHeaders";

const CFG: SiteRoutingConfig = { publicHosts: ["mesa.esn-germany.de", "site.localhost"], preview: true, publicOrigin: "https://mesa.esn-germany.de" };
const PUBLIC = "mesa.esn-germany.de";
const APP = "events.esnmesa.org";

const route = (host: string, path: string, method = "GET", cfg = CFG) => {
  const url = new URL(path, "http://x");
  return routeRequest({ host, pathname: url.pathname, search: url.searchParams, method }, cfg);
};

describe("public host: allowlisted paths are rewritten to /site", () => {
  it.each([
    ["/", "/site"],
    ["/events", "/site/events"],
    ["/events/", "/site/events"],
    ["/events/ski-day-garmisch", "/site/events/ski-day-garmisch"],
    ["/calendar.ics", "/site/calendar.ics"],
    ["/events/ski-day-garmisch/calendar.ics", "/site/events/ski-day-garmisch/calendar.ics"],
    ["/together", "/site/together"],
    ["/esncard", "/site/esncard"],
    ["/partners", "/site/partners"],
    ["/get-involved", "/site/get-involved"],
    ["/about", "/site/about"],
    ["/contact", "/site/contact"],
    ["/faq", "/site/faq"],
    ["/code-of-conduct", "/site/code-of-conduct"],
    ["/satzung", "/site/satzung"],
    ["/impressum", "/site/impressum"],
    ["/datenschutz", "/site/datenschutz"],
    ["/robots.txt", "/site/robots.txt"],
    ["/sitemap.xml", "/site/sitemap.xml"],
  ])("%s → %s", (path, target) => {
    expect(route(PUBLIC, path)).toEqual({ site: true, route: { kind: "rewrite", pathname: target } });
  });

  it("filters of the events list become their static page", () => {
    expect(route(PUBLIC, "/events?family=party")).toEqual({ site: true, route: { kind: "rewrite", pathname: "/site/events-filter/party" } });
    expect(route(PUBLIC, "/events?family=trip&free=1")).toEqual({ site: true, route: { kind: "rewrite", pathname: "/site/events-filter/trip-free" } });
    expect(route(PUBLIC, "/events?free=1")).toEqual({ site: true, route: { kind: "rewrite", pathname: "/site/events-filter/all-free" } });
    expect(route(PUBLIC, "/events?family=<script>")).toEqual({ site: true, route: { kind: "rewrite", pathname: "/site/events-filter/all" } });
  });

  it("matches the host case-insensitively and with a port", () => {
    expect(route("MESA.esn-germany.de:443", "/about").route).toEqual({ kind: "rewrite", pathname: "/site/about" });
    expect(route("site.localhost:3102", "/").route).toEqual({ kind: "rewrite", pathname: "/site" });
  });
});

describe("public host: deny by default", () => {
  it.each([
    "/login",
    "/auth/callback",
    "/api/jobs/run",
    "/api/calendar/abc",
    "/api/esn",
    "/admin",
    "/calendar",
    "/me",
    "/team/finance",
    "/event/some-token",
    "/confidentiality",
    "/kiosk/1",
    "/staging",
    "/privacy",
    "/terms",
    "/feedback",
    "/events/1234/attendance",
    "/events/Ski_Day",
    "/events/a/b",
    "/events-filter/party",
    "/site",
    "/site/events",
    "/site/../login",
    "/%2e%2e/login",
    "/.env",
    "/esncard/extra",
  ])("%s is a 404", (path) => {
    expect(route(PUBLIC, path)).toEqual({ site: true, route: { kind: "not-found" } });
  });

  it("only reads: no POST, PUT or DELETE (server actions included)", () => {
    expect(route(PUBLIC, "/", "POST").route.kind).toBe("method-not-allowed");
    expect(route(PUBLIC, "/events", "DELETE").route.kind).toBe("method-not-allowed");
    expect(route(PUBLIC, "/login", "POST").route.kind).toBe("method-not-allowed");
    expect(route(PUBLIC, "/", "HEAD").route.kind).toBe("rewrite");
  });

  it("passes Next.js internals, generated OG images and photos under /site unchanged", () => {
    expect(route(PUBLIC, "/_next/static/chunks/a.js").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/og.png").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/opengraph-image").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/opengraph-image-1a2b3c").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/events/ski-day/opengraph-image-9f8e7d").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/photos/hero.jpg").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/photos/README.md").route.kind).toBe("not-found");
    expect(route(PUBLIC, "/site/hero.jpg").route.kind).toBe("not-found");
    expect(route(PUBLIC, "/_next/image").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/partners/backstage.svg").route.kind).toBe("pass");
    expect(route(PUBLIC, "/site/partners/a/b.svg").route.kind).toBe("not-found");
    expect(route(PUBLIC, "/site/photos/x.svg").route.kind).toBe("not-found");
    expect(route(PUBLIC, "/site/events/ski-day").route.kind).toBe("not-found");
  });

  it("every response on the public host is the website (its CSP, no session)", () => {
    for (const p of ["/", "/login", "/api/jobs/run", "/_next/static/x.js"]) expect(route(PUBLIC, p).site).toBe(true);
  });
});

describe("app host", () => {
  it("is the internal app", () => {
    for (const p of ["/", "/events/123", "/login", "/api/jobs/run", "/impressum"]) expect(route(APP, p)).toEqual({ site: false, route: { kind: "app" } });
  });

  it("serves the website's preview under /site when enabled", () => {
    expect(route(APP, "/site")).toEqual({ site: true, route: { kind: "pass" } });
    expect(route(APP, "/site/events/ski-day")).toEqual({ site: true, route: { kind: "pass" } });
    expect(route(APP, "/site/events?family=sport")).toEqual({ site: true, route: { kind: "rewrite", pathname: "/site/events-filter/sport" } });
    expect(route(APP, "/site", "POST").route.kind).toBe("method-not-allowed");
  });

  it("redirects /site to the public host when the preview is off, else 404", () => {
    expect(route(APP, "/site/events?family=party", "GET", { ...CFG, preview: false })).toEqual({
      site: false,
      route: { kind: "redirect", location: "https://mesa.esn-germany.de/events?family=party" },
    });
    expect(route(APP, "/site", "GET", { ...CFG, preview: false }).route).toEqual({ kind: "redirect", location: "https://mesa.esn-germany.de/" });
    expect(route(APP, "/site", "GET", { publicHosts: [], preview: false }).route.kind).toBe("not-found");
  });

  it("without PUBLIC_SITE_HOSTS no host is public", () => {
    expect(route(PUBLIC, "/", "GET", { publicHosts: [], preview: true })).toEqual({ site: false, route: { kind: "app" } });
  });
});

describe("helpers", () => {
  it("hostnameOf strips port and case", () => {
    expect(hostnameOf("Site.Localhost:3102")).toBe("site.localhost");
    expect(hostnameOf("[::1]:3000")).toBe("::1");
    expect(hostnameOf(null)).toBe("");
    expect(isPublicHost("", ["mesa.esn-germany.de"])).toBe(false);
  });

  it("filter keys round-trip", () => {
    expect(allEventsFilterKeys()).toHaveLength(12);
    for (const key of allEventsFilterKeys()) {
      const f = parseEventsFilterKey(key);
      const q = new URLSearchParams();
      if (f.family) q.set("family", f.family);
      if (f.free) q.set("free", "1");
      expect(eventsFilterKey(q)).toBe(key);
    }
  });

  it("sitePathFor rejects unknown pages", () => {
    expect(sitePathFor("/unknown")).toBeNull();
    expect(sitePathFor("/events/UPPER")).toBeNull();
  });

  it("reads the configuration from the environment", () => {
    expect(publicSiteHosts({ PUBLIC_SITE_HOSTS: " https://Mesa.esn-germany.de/ , site.localhost:3102,," })).toEqual(["mesa.esn-germany.de", "site.localhost"]);
    expect(publicSiteUrl({ PUBLIC_SITE_HOSTS: "mesa.esn-germany.de" })).toBe("https://mesa.esn-germany.de");
    expect(publicSiteUrl({ PUBLIC_SITE_HOSTS: "site.localhost" })).toBe("http://site.localhost");
    expect(publicSiteUrl({ PUBLIC_SITE_URL: "http://site.localhost:3102/" })).toBe("http://site.localhost:3102");
    expect(appUrl({ APP_BASE_URL: "https://events.esnmesa.org/" })).toBe("https://events.esnmesa.org");
    expect(sitePreviewEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(sitePreviewEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(sitePreviewEnabled({ NODE_ENV: "production", NEXT_PUBLIC_APP_ENV: "staging" })).toBe(true);
    expect(sitePreviewEnabled({ NODE_ENV: "production", PUBLIC_SITE_PREVIEW: "on" })).toBe(true);
    expect(sitePreviewEnabled({ NODE_ENV: "development", PUBLIC_SITE_PREVIEW: "off" })).toBe(false);
  });
});

describe("the website's Content Security Policy", () => {
  const csp = publicSiteContentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", https: true });

  it("loads nothing from third parties and allows no eval, plugins or framing", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("img-src 'self' data: blob: https://abc.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toMatch(/https?:\/\/(?!abc\.supabase\.co)/);
  });

  it("headers: no framing, no sniffing, noindex when asked", () => {
    const h = publicSiteHeaders({ https: true, noindex: true });
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Strict-Transport-Security"]).toContain("max-age=");
    expect(h["X-Robots-Tag"]).toBe("noindex, nofollow");
    expect(publicSiteHeaders({})["X-Robots-Tag"]).toBeUndefined();
  });
});
