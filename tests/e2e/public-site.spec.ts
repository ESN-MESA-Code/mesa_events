// The public website on its own host (PUBLIC_SITE_HOSTS=site.localhost in
// playwright.config.ts), without signing in: every page answers, has one
// h1 and its Open Graph / Twitter tags, /together and the Code of Conduct
// stay out of search, no internal address or member e-mail reaches the
// HTML, and nothing of the app is reachable on that host (deny by default).
// Chromium resolves *.localhost to this machine, so pages go through `page`.
import { TEST_TAG, USERS, createEvent, daysFromNow } from "../helpers/local";
import { admin, expect, test } from "./fixtures";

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
    // A download, so fetched from the page instead of opened.
    const ics = await page.evaluate(async (url) => {
      const r = await fetch(url);
      return { status: r.status, type: r.headers.get("content-type") };
    }, `${eventUrl}/calendar.ics`);
    expect(ics.status).toBe(200);
    expect(ics.type).toContain("text/calendar");
  });

  test("filters work without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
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
    await expect(page).toHaveURL(`${SITE}/esncard#partners`);
    await expect(page.locator("#partners")).toBeInViewport();
    await header.getByRole("link", { name: "FAQ", exact: true }).click();
    await expect(page).toHaveURL(`${SITE}/faq`);
  });

  test("the calendar shows the month and what comes next; on phones a day lists its events", async ({ page }) => {
    await page.goto(`${SITE}/events`);
    const title = page.locator("#month-title");
    await expect(title).toHaveText(/^[A-Z][a-z]+ 20\d\d$/);
    const agenda = page.getByTestId("month-agenda");
    await expect(agenda.getByRole("heading")).toBeVisible();
    const before = await title.innerText();
    const back = page.getByRole("button", { name: "Previous month" });
    if (await back.isEnabled()) {
      await back.click();
      await expect(title).not.toHaveText(before);
      await page.getByRole("button", { name: "Next month" }).click();
      await expect(title).toHaveText(before);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const day = page.getByTestId("month-day").first();
    if (await day.count()) {
      const count = Number(/: (\d+) event/.exec((await day.getAttribute("aria-label")) ?? "")?.[1]);
      await day.click();
      await expect(agenda.getByRole("listitem")).toHaveCount(count);
      await agenda.getByRole("button", { name: "Show all" }).click();
      await expect(agenda.getByRole("button", { name: "Show all" })).toHaveCount(0);
    }
  });

  test("an event's description is laid out from its fields and the ticket button opens its pretix page", async ({ page }) => {
    const tag = Math.random().toString(36).slice(2, 7);
    const pretix = `https://pretix.eu/esnmesa/e2e-${tag}/`;
    const fields = { hook: "Ready for the lake?", intro: "A day at the lake.", program: "10:00 Meet at the station\nSwim", bring: "Towel, Sun cream", importantHeading: "Good to know", important: "Swim at your own risk", closing: "See you there", esnGoal: "internal goal, never public" };
    const event = await createEvent({ title: `Site lake day ${tag}`, starts_at: daysFromNow(6), oc: USERS.oc });
    let postId = "";
    try {
      expect((await admin.from("descriptions").upsert({ event_id: event.id, status: "published", fields, approved_fields: fields, approved_text: "Ready for the lake?", published_at: new Date().toISOString() })).error).toBeNull();
      const post = await admin.from("publication_posts").insert({ channel: "pretix", scheduled_for: new Date().toISOString(), status: "published", link: pretix, published_at: new Date().toISOString() }).select("id").single();
      expect(post.error).toBeNull();
      postId = post.data!.id;
      expect((await admin.from("publication_post_events").insert({ post_id: postId, event_id: event.id })).error).toBeNull();
      const { data: row } = await admin.from("events").select("slug").eq("id", event.id).single();

      const res = await page.goto(`${SITE}/events/${row!.slug}`);
      expect(res?.status()).toBe(200);
      await expect(page.getByText("Ready for the lake?")).toBeVisible();
      const text = page.getByTestId("event-description");
      await expect(text.getByRole("listitem").filter({ hasText: "Meet at the station" })).toBeVisible();
      await expect(text.getByRole("listitem").filter({ hasText: "Towel" })).toBeVisible();
      await expect(text.getByRole("heading", { name: "Good to know" })).toBeVisible();
      expect(await page.content()).not.toContain("internal goal");
      await expect(page.getByTestId("get-tickets")).toHaveAttribute("href", pretix);
    } finally {
      if (postId) await admin.from("publication_posts").delete().eq("id", postId);
      await admin.from("events").delete().eq("id", event.id).eq("created_by", TEST_TAG);
    }
  });

  test("Together: numbers, Constellation, notes, then the Quilt with its dots", async ({ page }) => {
    await page.goto(`${SITE}/together`);
    const tops = await page.locator("#numbers-title, #sky-title, #wall-title, #quilt-title").evaluateAll((els) => els.map((e) => e.id));
    expect(tops).toEqual(["numbers-title", "sky-title", "wall-title", "quilt-title"]);
    for (const patch of (await page.getByTestId("quilt-patch").all()).slice(0, 10)) {
      const dots = Number(await patch.getAttribute("data-oc")) + Number(await patch.getAttribute("data-helpers"));
      await expect(patch.locator("[data-dot]")).toHaveCount(dots);
    }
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
