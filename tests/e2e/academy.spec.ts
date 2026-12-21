// MESA Academy (docs/academy/README.md): the onboarding pages open for every
// member, progress is kept in the browser, knowledge checks give feedback,
// the practice studios run MESA's own rules and save nothing, and every page
// fits a phone. Read-only: nothing here writes to the database.
import { expect, test, USERS } from "./fixtures";

const MISSIONS = ["basecamp", "events", "teamwork", "money", "community"];
const PAGES = ["/academy", "/academy/big-picture", ...MISSIONS.map((m) => `/academy/${m}`), "/academy/paths", "/academy/paths/organizer", "/academy/glossary", "/academy/guide", "/academy/workshop", "/academy/cards", "/academy/present"];

test("the Academy is reachable from the profile menu and every page opens", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/");
  await page.getByTestId("profile-button").click();
  await page.getByTestId("academy-link").click();
  await expect(page).toHaveURL(/\/academy$/);
  await expect(page.getByRole("heading", { name: "MESA Academy", level: 1 })).toBeVisible();
  await expect(page.getByText("Your mission. Your team. Your MESA.")).toBeVisible();
  await expect(page.getByText(/Couldn.t make it to the workshop\? No problem\./)).toBeVisible();
  for (const path of PAGES) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
  }
  expect((await page.goto("/academy/no-such-mission"))?.status()).toBe(404);
});

test("progress: tasks and checks complete a mission, kept across visits", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy");
  await page.getByTestId("academy-start").click();
  await expect(page).toHaveURL(/\/academy\/basecamp$/);

  // A wrong answer explains itself and counts nothing; the right one counts.
  const check = page.getByTestId("check-m1-inbox");
  await check.getByText("In MESA's notification inbox").click();
  await expect(check.getByTestId("check-feedback")).toContainText("Not quite");
  await check.getByText("In the event's Google Chat space").click();
  await expect(check.getByTestId("check-feedback")).toContainText("Correct");

  await page.getByTestId("check-home-where").getByText("In Your priorities").click();
  await page.getByTestId("check-m1-start").getByText("Home → Your priorities").click();
  for (const box of await page.locator('[data-testid^="workflow-"] input[type=checkbox]').all()) await box.check();
  await expect(page.getByTestId("mission-accomplished")).toContainText("Mission accomplished!");

  // Back on the landing page (a new visit): the badge and Continue remember it.
  await page.goto("/academy");
  await expect(page.getByTestId("mission-card-basecamp").getByLabel("Completed")).toBeVisible();
  await expect(page.getByTestId("academy-start")).toContainText("Mission 02");
});

test("the mission bar: a part's tasks come along into MESA, Done ticks them, the Academy keeps the ticks", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/basecamp");
  await page.getByTestId("do-in-mesa-read-home").click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  const bar = page.getByTestId("mission-bar");
  await expect(bar).toContainText("Mission 01 · Read your Home in 30 seconds");
  await expect(bar).toContainText("1 of 3");
  await expect(page.getByTestId("mission-bar-task")).toContainText("Read your three figures");

  // Done shows the next task – also after moving to another page.
  await page.getByTestId("mission-bar-done").click();
  await expect(page.getByTestId("mission-bar-task")).toContainText("Find your next deadline");
  await page.goto("/calendar");
  await expect(bar).toContainText("2 of 3");
  await page.getByTestId("mission-bar-done").click();
  await page.getByTestId("mission-bar-done").click();
  await expect(page.getByTestId("mission-bar-task")).toContainText("All tasks of this part done");

  // Back in the Academy: the ticks are there, and the bar isn't.
  await page.getByTestId("mission-bar-back").click();
  await expect(page).toHaveURL(/\/academy\/basecamp#read-home$/);
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  for (const box of await page.getByTestId("workflow-read-home").locator("input[type=checkbox]").all()) await expect(box).toBeChecked();
  await expect(page.getByTestId("do-in-mesa-read-home")).toHaveCount(0);

  // Closed with ×, it stays closed.
  await page.getByTestId("do-in-mesa-news").click();
  await expect(page.getByTestId("mission-bar")).toBeVisible();
  await page.getByRole("button", { name: "Close the mission bar" }).click();
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
});

test("the receipt studio uses the rules in force; the description studio MESA's checks", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/money");
  const receipt = page.getByTestId("studio-receipt");
  await receipt.getByRole("button", { name: "Helper: €14.50 bouldering ticket" }).click();
  await expect(receipt.getByTestId("receipt-result")).toContainText("€7.25");
  await receipt.getByRole("button", { name: "Museum on a weekend trip" }).click();
  await expect(receipt.getByTestId("receipt-result")).toContainText("€0.00");
  await receipt.getByLabel("The Treasurer pre-approved it").check();
  await expect(receipt.getByTestId("receipt-result")).toContainText("€9.00");

  await page.goto("/academy/paths/organizer");
  const studio = page.getByTestId("studio-description");
  await expect(studio).toContainText("The venue is missing.");
  await studio.getByRole("button", { name: "Show a strong example" }).click();
  await expect(studio).toContainText("All of MESA's checks pass");
  await expect(studio.getByTestId("description-preview")).toContainText("BOWLING NIGHT AT ISAR BOWLING");
});

test("the big picture: every team in the month, each step leads to its mission", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy");
  await page.getByTestId("big-picture-card").click();
  await expect(page).toHaveURL(/\/academy\/big-picture$/);
  for (const team of ["Every member", "Events team", "OC & helpers", "Comms", "Finance & Treasurer", "Executive board"]) {
    await expect(page.getByRole("rowheader", { name: new RegExp(team) }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: /Answer the volunteer form/ }).first().click();
  await page.getByRole("link", { name: /Mission 02/ }).last().click();
  await expect(page).toHaveURL(/\/academy\/events$/);
});

test("presentation mode: the slides window follows the presenter view, and the other way round", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/present");
  await page.getByRole("button", { name: "Start over" }).click();
  const [slides] = await Promise.all([page.context().waitForEvent("page"), page.getByTestId("open-slides").click()]);
  const stage = slides.getByTestId("slide");
  await expect(stage).toHaveAttribute("data-stage", "welcome");
  await expect(slides.getByRole("img", { name: /QR code for .*\/academy$/ })).toBeVisible();
  await page.getByTestId("present-next").click();
  await expect(stage).toHaveAttribute("data-stage", "brief");
  await slides.keyboard.press("ArrowRight"); // a clicker on the projector window
  await expect(page.getByTestId("slide")).toHaveAttribute("data-stage", "flow");
  await page.getByRole("button", { name: /Mission 02 – Event Explorer/ }).click();
  await expect(stage).toHaveAttribute("data-stage", "m2");
  await expect(page.getByTestId("play")).toContainText("Run allocation");
  await page.getByRole("button", { name: "Show" }).first().click();
  await expect(slides.getByTestId("challenge")).toBeVisible();
  await page.getByRole("button", { name: "Close the challenge" }).click();
  await expect(slides.getByTestId("challenge")).toHaveCount(0);
});

test("the Quick Reference has three pages, a QR code and marked placeholders", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/guide");
  for (const n of [1, 2, 3]) await expect(page.getByTestId(`guide-page-${n}`)).toBeVisible();
  await expect(page.getByTestId("guide-qr").locator("svg")).toBeVisible();
  // Nothing the ESN team still has to fill in passes for real information.
  await expect(page.getByTestId("to-fill-in").first()).toContainText("To fill in");
});

test.describe("phone width (375 px)", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test("every Academy page fits", async ({ as }) => {
    const page = await as(USERS.member);
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} scrolls sideways`).toBeLessThanOrEqual(375);
    }
  });
});
