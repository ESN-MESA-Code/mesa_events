// The public website behind its password until launch (lib/siteAccess.ts,
// proxy.ts, Admin → Public website). The global setup locks it with
// E2E_SITE_PASSWORD. Every unlock attempt sends its own X-Forwarded-For,
// so the attempt limiter of one test does not hold up the next (no proxy in
// front here: the header is the client's address).
import { randomInt } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { E2E_SITE_PASSWORD, siteAccessCookie, unlockSite } from "../helpers/siteAccess";
import { hashSitePassword, verifySitePassword } from "../../lib/siteAccess";
import { USERS, admin, expect, test } from "./fixtures";

const PORT = Number(process.env.E2E_PORT || 3100);
const SITE = `http://site.localhost:${PORT}`;
const ip = () => `198.51.${randomInt(256)}.${randomInt(1, 255)}`;

const unlock = (request: APIRequestContext, password: string, opts: { next?: string; from?: string } = {}) =>
  request.post(`${SITE}/site/unlock`, {
    form: { password, next: opts.next ?? "/" },
    headers: { "x-forwarded-for": opts.from ?? ip() },
    maxRedirects: 0,
    failOnStatusCode: false,
  });

test.describe("website password", () => {
  test("locked: every page asks for the password and shows nothing of the site", async ({ request }) => {
    for (const path of ["/", "/events", "/together", "/impressum", "/sitemap.xml", "/site/og.png", "/events/does-not-exist", "/no-such-page"]) {
      const res = await request.get(SITE + path, { failOnStatusCode: false, maxRedirects: 0 });
      expect(res.status(), path).toBe(401);
      const html = await res.text();
      expect(html, path).toContain("Coming soon");
      expect(html, path).toContain('name="password"');
      expect(html, path).not.toContain("<script");
      const h = res.headers();
      expect(h["x-robots-tag"], path).toContain("noindex");
      expect(h["cache-control"], path).toContain("no-store");
      expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(h["set-cookie"], path).toBeUndefined();
    }
    const robots = await request.get(`${SITE}/robots.txt`);
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toBe("User-agent: *\nDisallow: /\n");
    // The tab icon still answers; other methods stay refused.
    expect((await request.get(`${SITE}/favicon.ico`)).status()).toBe(200);
    expect((await request.post(`${SITE}/`, { failOnStatusCode: false })).status()).toBe(405);
  });

  test("the password opens the site and returns to the page; a wrong one does not", async ({ page }) => {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": ip() });
    const first = await page.goto(`${SITE}/faq`);
    expect(first?.status()).toBe(401);
    await page.getByLabel("Password").fill("not the password");
    await page.getByRole("button", { name: "Open the website" }).click();
    await expect(page.getByRole("alert")).toHaveText("That password is not right.");

    await page.getByLabel("Password").fill(E2E_SITE_PASSWORD);
    await page.getByRole("button", { name: "Open the website" }).click();
    await expect(page).toHaveURL(`${SITE}/faq`);
    await expect(page.locator("h1")).not.toHaveText("Coming soon");
    const cookie = (await page.context().cookies(SITE)).find((c) => c.name === "mesa_site_access");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    expect(cookie?.value).toBe(await siteAccessCookie());
    expect((await page.goto(`${SITE}/events`))?.status()).toBe(200);
  });

  test("a forged cookie does not open it", async ({ context, page }) => {
    await context.addCookies([{ name: "mesa_site_access", value: "forged", url: SITE }]);
    expect((await page.goto(`${SITE}/`))?.status()).toBe(401);
  });

  test("after 10 wrong passwords even the right one waits", async ({ request }) => {
    const from = ip();
    for (let i = 0; i < 10; i++) expect((await unlock(request, `wrong ${i}`, { from })).status()).toBe(401);
    const blocked = await unlock(request, E2E_SITE_PASSWORD, { from });
    expect(blocked.status()).toBe(429);
    expect(await blocked.text()).toContain("Too many attempts");
    expect(blocked.headers()["set-cookie"]).toBeUndefined();
    // Another client is not held up.
    expect((await unlock(request, E2E_SITE_PASSWORD)).status()).toBe(303);
  });

  test("after the password only pages of the site: no open redirect", async ({ request }) => {
    for (const next of ["//evil.example/", "https://evil.example/", "/\\evil.example", "/site/unlock"]) {
      const res = await unlock(request, E2E_SITE_PASSWORD, { next });
      expect(res.status(), next).toBe(303);
      expect(new URL(res.headers()["location"]!, SITE).href, next).toBe(`${SITE}/`);
    }
    const ok = await unlock(request, E2E_SITE_PASSWORD, { next: "/events?family=party" });
    expect(ok.headers()["location"]).toMatch(/\/events\?family=party$/);
    expect(ok.headers()["set-cookie"]).toMatch(/mesa_site_access=.+HttpOnly/i);
  });

  test("Admin → Public website: a new password, public, locked again", async ({ as, browser }) => {
    const { data: before } = await admin.from("site_access").select("enabled, password_hash").eq("id", true).single();
    const fresh = await browser.newContext();
    const visit = async () => (await fresh.request.get(`${SITE}/about`, { failOnStatusCode: false, maxRedirects: 0 })).status();
    try {
      const page = await as(USERS.admin);
      await page.goto("/admin");
      const card = page.getByTestId("site-access");
      await expect(card.getByTestId("site-access-status")).toHaveText("Password protected");

      // Too short: refused in the form and by the action.
      await card.getByLabel("New password").fill("short");
      await card.getByRole("button", { name: "Change password" }).click();
      expect(verifySitePassword(E2E_SITE_PASSWORD, (await admin.from("site_access").select("password_hash").eq("id", true).single()).data!.password_hash)).toBe(true);

      await card.getByLabel("New password").fill("admin-chosen-password-1");
      await card.getByRole("button", { name: "Change password" }).click();
      await expect(page.getByText("Password saved")).toBeVisible();
      const { data: changed } = await admin.from("site_access").select("password_hash, updated_by").eq("id", true).single();
      expect(verifySitePassword("admin-chosen-password-1", changed!.password_hash)).toBe(true);
      expect(changed!.updated_by).toBe(USERS.admin.email);
      // The proxy picks it up within its cache time.
      await expect.poll(async () => (await unlock(fresh.request, "admin-chosen-password-1")).status(), { timeout: 20_000, intervals: [1000] }).toBe(303);

      // The flag: public for everyone…
      await page.getByRole("button", { name: "Make the website public" }).click();
      await page.getByTestId("confirm-dialog").getByRole("button", { name: "Yes" }).click();
      await expect(card.getByTestId("site-access-status")).toHaveText("Public");
      await fresh.clearCookies();
      await expect.poll(visit, { timeout: 20_000, intervals: [1000] }).toBe(200);

      // …and locked again.
      await card.getByRole("button", { name: "Lock the website again" }).click();
      await expect(card.getByTestId("site-access-status")).toHaveText("Password protected");
      await fresh.clearCookies();
      await expect.poll(visit, { timeout: 20_000, intervals: [1000] }).toBe(401);
    } finally {
      await fresh.close();
      // Back to the E2E password (the same hash, so the other specs' cookie stays valid) once the proxy sees it.
      await admin.from("site_access").update({ enabled: true, password_hash: before?.password_hash ?? hashSitePassword(E2E_SITE_PASSWORD) }).eq("id", true);
      const check = await browser.newContext();
      await unlockSite(check, SITE);
      await expect.poll(async () => (await check.request.get(`${SITE}/about`, { failOnStatusCode: false })).status(), { timeout: 20_000, intervals: [1000] }).toBe(200);
      await check.close();
    }
  });
});
