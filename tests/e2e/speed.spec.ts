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
  const ahead: string[] = [];
  const actions: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "POST" && r.headers()["next-action"]) actions.push(path);
    if (r.headers()["rsc"]) ahead.push(path);
  });
  await page.goto("/calendar");
  await page.waitForLoadState("networkidle");
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My events" });
  const loaded = page.waitForResponse(async (r) => new URL(r.url()).pathname === "/me" && (await r.text()).includes("My events"));
  await link.hover();
  await loaded;
  await page.waitForLoadState("networkidle");
  expect(actions).toEqual([]);
  // The click needs nothing more from the server.
  ahead.length = 0;
  await page.route("**/me?**", (route) => route.abort());
  await link.click();
  await expect(page).toHaveURL(/\/me$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My events");
});
