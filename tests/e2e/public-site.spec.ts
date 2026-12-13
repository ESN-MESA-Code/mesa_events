// The public website on its own host (PUBLIC_SITE_HOSTS=site.localhost in
// playwright.config.ts), without signing in: every page answers, has one
// h1 and its Open Graph / Twitter tags, /together and the Code of Conduct
// stay out of search, no internal address or member e-mail reaches the
// HTML, and nothing of the app is reachable on that host (deny by default).
// Chromium resolves *.localhost to this machine, so pages go through `page`.
import { expect, test } from "./fixtures";

const PORT = 3100;
const SITE = `http://site.localhost:${PORT}`;
const APP = `http://localhost:${PORT}`;

const PAGES = ["/", "/events", "/together", "/esncard", "/get-involved", "/about", "/contact", "/faq", "/code-of-conduct", "/satzung", "/impressum", "/datenschutz"];
const NOINDEX = new Set(["/together", "/code-of-conduct"]);
// Links of the public pages into the app: only these two (footer).
const APP_LINKS = new Set([`${APP}/feedback`, `${APP}/login`]);
const SITE_PATHS = /^\/(?:|events(?:\/[a-z0-9-]+(?:\/calendar\.ics)?)?|together|esncard|get-involved|about|contact|faq|code-of-conduct|satzung|impressum|datenschutz)$/;

test.describe("public website", () => {
  for (const path of PAGES) {
    test(`${path} – 200, h1, metadata, no internal data`, async ({ page }) => {
      const res = await page.goto(SITE + path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();

      const meta = (sel: string) => page.locator(sel).first().getAttribute("content");
      expect(await meta('meta[property="og:title"]')).toBeTruthy();
      expect(await meta('meta[property="og:site_name"]')).toBeTruthy();
      expect(await meta('meta[property="og:image"]')).toMatch(/^http:\/\/site\.localhost:3100\/site\/og\.png/);
      expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
      const robotsTags = await page.locator('meta[name="robots"]').evaluateAll((els) => els.map((e) => e.getAttribute("content") ?? ""));
      const robots = robotsTags.join(",");
      if (NOINDEX.has(path)) expect(robots).toContain("noindex");
      else expect(robots).not.toContain("noindex");

      // Headers: the website's own CSP, no session cookie.
      const h = res!.headers();
      expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(h["content-security-policy"]).toContain("connect-src 'self'");
      expect(h["set-cookie"]).toBeUndefined();

      // No member addresses (mailboxes are written as name[at]esnmesa.org), no internal routes.
      const html = await page.content();
      expect(html).not.toContain("@esnmesa.org");
      expect(html).not.toMatch(/\/(?:admin|team|kiosk|checkin-screen|auth|api)\//);
      const hrefs = await page.locator("a[href]").evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
      for (const href of hrefs) {
        const u = new URL(href);
        if (u.protocol === "mailto:" || u.protocol === "tel:") continue;
        if (u.origin === SITE) expect(u.pathname, href).toMatch(SITE_PATHS);
        else if (u.origin === APP) expect(APP_LINKS.has(`${u.origin}${u.pathname}`), href).toBe(true);
        else expect(u.protocol, href).toBe("https:");
      }
      // External links open in a new tab without access to this page.
      for (const rel of await page.locator('a[target="_blank"]').evaluateAll((els) => els.map((e) => e.getAttribute("rel") ?? ""))) {
        expect(rel).toContain("noopener");
      }
    });
  }

  test("an event page: 200, its own OG image, no organisers in metadata, calendar file", async ({ page }) => {
    const sitemap = await (await page.goto(`${SITE}/sitemap.xml`))!.text();
    const eventUrl = /<loc>(http:\/\/site\.localhost:3100\/events\/[a-z0-9-]+)<\/loc>/.exec(sitemap)?.[1];
    test.skip(!eventUrl, "no upcoming event in the database");
    const res = await page.goto(eventUrl!);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('meta[property="og:image"]').first().getAttribute("content")).toMatch(/\/events\/[a-z0-9-]+\/opengraph-image/);
    const organisers = await page.locator('[aria-labelledby="organisers"] li').allInnerTexts();
    const head = await page.locator("head").innerHTML();
    for (const name of organisers) expect(head).not.toContain(name.trim());
    const ics = await page.goto(`${eventUrl}/calendar.ics`);
    expect(ics?.status()).toBe(200);
    expect(ics?.headers()["content-type"]).toContain("text/calendar");
  });

  test("filters work without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    const res = await page.goto(`${SITE}/events?family=party&free=1`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('a[aria-current="page"]', { hasText: "Party" })).toBeVisible();
    await context.close();
  });

  test("deny by default: nothing of the app on the public host", async ({ page }) => {
    for (const path of ["/login", "/admin", "/team", "/api/jobs/run", "/feedback", "/site/events", "/events/does-not-exist", "/legal/impressum.md"]) {
      const res = await page.goto(SITE + path);
      expect(res?.status(), path).toBe(404);
      expect(res?.headers()["set-cookie"], path).toBeUndefined();
    }
    const post = await page.request.post(`${SITE}/`, { failOnStatusCode: false }).catch(() => null);
    if (post) expect(post.status()).toBe(405);
  });

  test("robots and sitemap keep /together out of search", async ({ page }) => {
    const robots = await (await page.goto(`${SITE}/robots.txt`))!.text();
    expect(robots).toContain("Disallow: /together");
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await (await page.goto(`${SITE}/sitemap.xml`))!.text();
    expect(sitemap).toContain(`<loc>${SITE}/esncard</loc>`);
    expect(sitemap).not.toContain("/together");
    expect(sitemap).not.toContain("/code-of-conduct");
  });

  test("photos and covers come from this site only", async ({ page }) => {
    await page.goto(SITE + "/");
    const srcs = await page.locator("img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src));
    for (const src of srcs) {
      if (src.startsWith("data:")) continue;
      expect(new URL(src).origin, src).toBe(SITE);
    }
    for (const alt of await page.locator("img:not([aria-hidden=true])").evaluateAll((els) => els.map((e) => e.getAttribute("alt")))) {
      expect(alt).not.toBeNull();
    }
  });
});
