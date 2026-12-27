// The public website on its own host (PUBLIC_SITE_HOSTS=site.localhost in
// playwright.config.ts), without signing in: every page answers, has one
// h1 and its Open Graph / Twitter tags, /together and the Code of Conduct
// stay out of search, no internal address or member e-mail reaches the
// HTML, and nothing of the app is reachable on that host (deny by default).
// Chromium resolves *.localhost to this machine, so pages go through `page`.
import { TEST_TAG, USERS, createEvent, daysFromNow } from "../helpers/local";
import { unlockSite } from "../helpers/siteAccess";
import { admin, expect, test } from "./fixtures";

const PORT = Number(process.env.E2E_PORT || 3100);
const SITE = `http://site.localhost:${PORT}`;
const APP = `http://localhost:${PORT}`;

const PAGES = ["/", "/events", "/together", "/esncard", "/partners", "/get-involved", "/about", "/contact", "/faq", "/code-of-conduct", "/satzung", "/impressum", "/datenschutz"];
const NOINDEX = new Set(["/together", "/code-of-conduct"]);
// Links of the public pages into the app: only these two (footer).
const APP_LINKS = new Set([`${APP}/feedback`, `${APP}/login`]);
const SITE_PATHS = /^\/(?:|events(?:\/[a-z0-9-]+(?:\/calendar\.ics)?)?|together|esncard|partners|get-involved|about|contact|faq|code-of-conduct|satzung|impressum|datenschutz)$/;

test.describe("public website", () => {
  // Behind its password until launch (site-access.spec.ts tests the lock): this browser knows it.
  test.beforeEach(async ({ context }) => unlockSite(context, SITE));

  for (const path of PAGES) {
    test(`${path} – 200, h1, metadata, no internal data`, async ({ page }) => {
      const res = await page.goto(SITE + path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();

      const meta = (sel: string) => page.locator(sel).first().getAttribute("content");
      expect(await meta('meta[property="og:title"]')).toBeTruthy();
      expect(await meta('meta[property="og:site_name"]')).toBeTruthy();
      expect(await meta('meta[property="og:image"]')).toMatch(new RegExp(`^http://site\\.localhost:${PORT}/site/og\\.png`));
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
        // The subscribable feed of all public events: only the website's own.
        if (u.protocol === "webcal:") {
          expect(href).toBe(`${SITE.replace(/^https?:/, "webcal:")}/calendar.ics`);
          continue;
        }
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
    const eventUrl = new RegExp(`<loc>(http://site\\.localhost:${PORT}/events/[a-z0-9-]+)</loc>`).exec(sitemap)?.[1];
    test.skip(!eventUrl, "no upcoming event in the database");
    const res = await page.goto(eventUrl!);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('meta[property="og:image"]').first().getAttribute("content")).toMatch(/\/events\/[a-z0-9-]+\/opengraph-image/);
    const organisers = await page.locator('[aria-labelledby="organisers"] li').allInnerTexts();
    const head = await page.locator("head").innerHTML();
    for (const name of organisers) expect(head).not.toContain(name.trim());
    // A download, so fetched from the page instead of opened.
    const ics = await page.evaluate(async (url) => {
      const r = await fetch(url);
      return { status: r.status, type: r.headers.get("content-type") };
    }, `${eventUrl}/calendar.ics`);
    expect(ics.status).toBe(200);
    expect(ics.type).toContain("text/calendar");
  });

  test("all events as a calendar to subscribe to, linked on the events page", async ({ page }) => {
    await page.goto(`${SITE}/events`);
    await expect(page.getByTestId("subscribe-events").getByRole("link", { name: /Apple Calendar/ })).toHaveAttribute("href", /^webcal:\/\/.+\/calendar\.ics$/);
    const ics = await page.evaluate(async (url) => {
      const r = await fetch(url);
      return { status: r.status, type: r.headers.get("content-type"), text: await r.text() };
    }, `${SITE}/calendar.ics`);
    expect(ics.status).toBe(200);
    expect(ics.type).toContain("text/calendar");
    expect(ics.text).toContain("X-WR-CALNAME:ESN MESA events");
  });

  test("filters work without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await unlockSite(context, SITE);
    const page = await context.newPage();
    const res = await page.goto(`${SITE}/events?family=party&free=1`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('a[aria-current="true"]', { hasText: "Party" })).toBeVisible();
    await context.close();
  });

  test("the menu leads straight to the partners and the FAQ", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(SITE + "/");
    const header = page.locator("header").first();
    await header.getByRole("link", { name: "Partners", exact: true }).click();
    await expect(page).toHaveURL(`${SITE}/partners`);
    await expect(page.getByRole("heading", { level: 1, name: "Our partners" })).toBeVisible();
    await header.getByRole("link", { name: "FAQ", exact: true }).click();
    await expect(page).toHaveURL(`${SITE}/faq`);
  });

  test("the calendar: a small month to navigate, the month's events day by day, each once", async ({ page }) => {
    await page.goto(`${SITE}/events`);
    const title = page.locator("#month-title");
    await expect(title).toHaveText(/^[A-Z][a-z]+ 20\d\d$/);
    // One view only (round 2026-12-19): no agenda beside a second list of the same events.
    const shown = page.getByTestId("agenda-event");
    // Weekly events share a title, so compare the event pages they link to.
    const links = await shown.locator("h4 a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(new Set(links).size).toBe(links.length);
    const before = await title.innerText();
    const back = page.getByRole("button", { name: "Previous month" });
    if (await back.isEnabled()) {
      await back.click();
      await expect(title).not.toHaveText(before);
      await page.getByRole("button", { name: "Next month", exact: true }).click();
      await expect(title).toHaveText(before);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const day = page.getByTestId("month-day").last();
    if (await day.count()) {
      await day.click();
      await expect(day).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("agenda-day").filter({ visible: true }).first()).toBeVisible();
    }
  });

  test("an event's description is laid out from its fields and the ticket button opens its pretix page", async ({ page }) => {
    const tag = Math.random().toString(36).slice(2, 7);
    const pretix = `https://pretix.eu/esnmesa/e2e-${tag}/`;
    const fields = { hook: "Ready for the lake?", intro: "A day at the lake.", program: "10:00 Meet at the station\nSwim", bring: "Towel, Sun cream", links: "Reserve a boat | https://boats.example.com/reserve", importantHeading: "Good to know", important: "Swim at your own risk", closing: "See you there", esnGoal: "internal goal, never public" };
    const event = await createEvent({ title: `Site lake day ${tag}`, starts_at: daysFromNow(6), oc: USERS.oc });
    try {
      expect((await admin.from("descriptions").upsert({ event_id: event.id, status: "published", fields, approved_fields: fields, approved_text: "Ready for the lake?", published_at: new Date().toISOString() })).error).toBeNull();
      // The pretix link is a field on the event (round 2026-12-19).
      expect((await admin.from("events").update({ pretix_url: pretix, pretix_slug: `e2e-${tag}` }).eq("id", event.id)).error).toBeNull();
      const { data: row } = await admin.from("events").select("slug").eq("id", event.id).single();

      const res = await page.goto(`${SITE}/events/${row!.slug}`);
      expect(res?.status()).toBe(200);
      await expect(page.getByText("Ready for the lake?")).toBeVisible();
      const text = page.getByTestId("event-description");
      await expect(text.getByRole("listitem").filter({ hasText: "Meet at the station" })).toBeVisible();
      await expect(text.getByRole("listitem").filter({ hasText: "Towel" })).toBeVisible();
      await expect(text.getByRole("heading", { name: "Good to know" })).toBeVisible();
      await expect(text.getByRole("link", { name: /Reserve a boat/ })).toHaveAttribute("href", "https://boats.example.com/reserve");
      expect(await page.content()).not.toContain("internal goal");
      await expect(page.getByTestId("get-tickets")).toHaveAttribute("href", pretix);
    } finally {
      await admin.from("events").delete().eq("id", event.id).eq("created_by", TEST_TAG);
    }
  });

  test("Together: the semester's numbers, then the notes (no Quilt or Constellation since round 2026-12-19)", async ({ page }) => {
    await page.goto(`${SITE}/together`);
    const tops = await page.locator("#numbers-title, #wall-title, #sky-title, #quilt-title").evaluateAll((els) => els.map((e) => e.id));
    expect(tops).toEqual(["numbers-title", "wall-title"]);
    // Never how often someone helped.
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/\b\d+\s*(events?|times)\s+(helped|organised)/i);
    expect(text).not.toMatch(/\brank(ed|ing)?\b|leaderboard|top helper/i);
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
