// The app answers at once (2026-12-29): a click shows the outline of the next
// page while the server works, long lists follow after the page, and an
// action builds the page once. The server's answers stay exact (404 and
// redirects: security.spec.ts).
import { USERS } from "../helpers/local";
import { expect, test } from "./fixtures";

/** Holds back the server's page data. */
const slowly = (ms: number) => async (route: import("@playwright/test").Route) => {
  if (route.request().headers()["rsc"] && !route.request().headers()["next-router-prefetch"]) await new Promise((r) => setTimeout(r, ms));
  await route.continue();
};

test("a click on the menu shows the next page's outline until it is there", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/calendar");
  await page.route("**/me?**", slowly(1500));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My events" }).click();
  await expect(page.getByTestId("page-loading")).toBeVisible({ timeout: 1000 });
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByTestId("page-loading")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the previous events come after the page, only for signed-in members, and are not kept on disk", async ({ as, request }) => {
  for (const path of ["/api/past-events", "/api/series-texts"]) expect((await request.get(path)).status(), path).toBe(401);
  const page = await as(USERS.member);
  await page.goto("/ideas");
  await expect(page.getByTestId("inspiration-count")).not.toContainText("Loading");
  const res = await page.request.get("/api/past-events?texts=1");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("private, no-store");
});

test("resting on a menu link loads its page ahead; passing over it does not, and nothing is marked as done", async ({ as }) => {
  const page = await as(USERS.member);
  // The whole page, asked for ahead: Next.js' own small prefetches carry a header of their own.
  const whole: string[] = [];
  const actions: string[] = [];
  let answered = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.headers()["next-action"]) actions.push(r.url());
    if (r.headers()["rsc"] && !r.headers()["next-router-prefetch"]) whole.push(new URL(r.url()).pathname);
  });
  // Next.js may close the connection itself once it has the page: both count as answered (the body cannot be read then).
  const done = (r: import("@playwright/test").Request) => {
    if (r.headers()["rsc"] && !r.headers()["next-router-prefetch"] && new URL(r.url()).pathname === "/me") answered++;
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  await page.goto("/calendar");
  await page.waitForLoadState("networkidle");
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My events" });

  // In and out within one task of the browser: no machine is too slow for that.
  await link.evaluate((el) => {
    const at = (type: string) => new PointerEvent(type, { bubbles: true, pointerType: "mouse", relatedTarget: document.body });
    el.dispatchEvent(at("pointerover"));
    el.dispatchEvent(at("pointerout"));
  });
  await page.waitForTimeout(300);
  expect(whole).toEqual([]);

  await link.hover();
  await expect.poll(() => answered).toBe(1);
  expect(whole).toEqual(["/me"]);
  expect(actions).toEqual([]);
  // From here on the server gives nothing: the click shows the page that is already there.
  await page.route("**/me?**", (route) => route.abort());
  await link.click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My events");
});

test("opening a page asks the server for this page only, not for every link on it", async ({ as }) => {
  const page = await as(USERS.events);
  const ahead: string[] = [];
  page.on("request", (r) => r.headers()["rsc"] && ahead.push(new URL(r.url()).pathname));
  for (const path of ["/", "/calendar", "/team/events"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(300);
  }
  expect(ahead).toEqual([]);
});

test("resting on a link to an event loads it ahead; its click needs the server no more", async ({ as }) => {
  const page = await as(USERS.events);
  const whole: string[] = [];
  let answered = 0;
  // Next.js asks for the page's structure around it, one after the other: small, and marked by a header.
  const isWhole = (r: import("@playwright/test").Request) => r.headers()["rsc"] && !r.headers()["next-router-prefetch"];
  const done = (r: import("@playwright/test").Request) => isWhole(r) && answered++;
  page.on("request", (r) => isWhole(r) && whole.push(new URL(r.url()).pathname));
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  await page.goto("/calendar?view=list");
  await page.waitForLoadState("networkidle");
  const link = page.locator('main a[href^="/events/"]').first();
  const path = new URL((await link.getAttribute("href"))!, page.url()).pathname;
  await link.hover();
  await expect.poll(() => answered).toBe(1);
  expect(whole).toEqual([path]);
  await page.route(`**${path}?**`, (route) => route.abort());
  await link.click();
  await expect(page).toHaveURL((u) => u.pathname === path);
  await expect(page.getByRole("navigation", { name: "Event" })).toBeVisible();
});

test("going back after a slow page shows the page again, not its outline", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/calendar");
  await page.route("**/me?**", slowly(1000));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My events" }).click();
  await expect(page.getByTestId("page-loading")).toBeVisible();
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByTestId("page-loading")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
  await expect(page.getByTestId("page-loading")).toHaveCount(0);
  // And forward again.
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1, name: "My events" })).toBeVisible();
  await expect(page.getByTestId("page-loading")).toHaveCount(0);
});
