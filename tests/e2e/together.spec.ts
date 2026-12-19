// Together after round 2026-12-19: a page of the public website only
// (numbers and notes, public-site.spec.ts) – no Quilt, no Constellation, no
// show mode. The app has no Together page and no slideshow; the profile
// keeps one choice: whether notes to or from you may appear on the website.
import { USERS, admin } from "../helpers/local";
import { expect, test } from "./fixtures";

let flagBefore: unknown = false;

test.beforeAll(async () => {
  flagBefore = (await admin.from("app_settings").select("value").eq("key", "appreciation").maybeSingle()).data?.value ?? false;
  await admin.from("app_settings").upsert({ key: "appreciation", value: true });
});

test.afterAll(async () => {
  await admin.from("app_settings").upsert({ key: "appreciation", value: flagBefore as never });
});

test("Together is not in the app, and there is no show mode any more", async ({ page, as }) => {
  await as(USERS.executive);
  expect((await page.goto("/together"))?.status()).toBe(404);
  expect((await page.goto("/show/setup"))?.status()).toBe(404);
  expect((await page.goto("/show"))?.status()).toBe(404);
  await page.goto("/sugar");
  await expect(page.getByTestId("present-together")).toHaveCount(0);
});

test("the profile asks only about notes on the website", async ({ page, as }) => {
  await as(USERS.member);
  await page.goto("/profile#visibility");
  await expect(page.getByTestId("visibility-screens")).toBeVisible();
  await expect(page.getByTestId("visibility-quilt")).toHaveCount(0);
  await expect(page.getByTestId("visibility-constellation")).toHaveCount(0);
});
