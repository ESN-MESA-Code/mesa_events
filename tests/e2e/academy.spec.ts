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

test("the mission guide: it explains, asks and checks, shows where things are, and the Academy keeps the ticks", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/basecamp");
  await page.getByTestId("do-in-mesa-read-home").click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  const bar = page.getByTestId("mission-bar");
  await expect(bar).toContainText("Mission 01 · Read your Home in 30 seconds");

  // First what the part is for, then the tasks.
  await expect(page.getByTestId("mission-bar-intro")).toContainText("Home gathers what needs you");
  await page.getByTestId("mission-bar-start").click();
  await expect(page.getByTestId("mission-bar-count")).toHaveText("1 of 3");
  await expect(page.getByTestId("mission-bar-task")).toContainText("Read your three figures");

  // Show me highlights the spot on the page.
  await page.getByTestId("mission-bar-show").click();
  await expect(page.getByTestId("mission-spotlight")).toBeVisible();
  // Around the element itself (the card's blur must not shift it).
  const [ring, stats] = [await page.getByTestId("mission-spotlight").boundingBox(), await page.getByTestId("home-stats").boundingBox()];
  expect(Math.abs(ring!.x + 4 - stats!.x)).toBeLessThan(3);
  expect(Math.abs(ring!.y + 4 - stats!.y)).toBeLessThan(3);

  // An answer in your own words, then what to compare it with.
  await page.getByTestId("mission-bar-input").fill("1");
  await page.getByTestId("mission-bar-check").click();
  await expect(page.getByTestId("mission-bar-feedback")).toContainText("Compare:");
  await page.getByTestId("mission-bar-next").click();
  await expect(page.getByTestId("mission-bar-count")).toHaveText("2 of 3");

  // It comes along to other pages.
  await page.goto("/calendar");
  await expect(page.getByTestId("mission-bar-task")).toContainText("Find your next deadline");
  for (let i = 0; i < 2; i++) {
    await page.getByTestId("mission-bar-input").fill("Thursday");
    await page.getByTestId("mission-bar-check").click();
    await page.getByTestId("mission-bar-next").click();
  }
  await expect(page.getByTestId("mission-bar-end")).toContainText("What happens next");

  // Back in the Academy: the ticks are there, and the guide isn't.
  await page.getByTestId("mission-bar-back").click();
  await expect(page).toHaveURL(/\/academy\/basecamp#read-home$/);
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  for (const box of await page.getByTestId("workflow-read-home").locator("input[type=checkbox]").all()) await expect(box).toBeChecked();

  // Choices: a wrong one explains itself and doesn't count; the right one does.
  await page.getByTestId("do-in-mesa-news").click();
  await page.getByTestId("mission-bar-start").click();
  await page.getByTestId("mission-bar-choice").filter({ hasText: "You have new messages in MESA" }).click();
  await expect(page.getByTestId("mission-bar-feedback")).toContainText("MESA has no inbox");
  await expect(page.getByTestId("mission-bar-next")).toHaveCount(0);
  await page.getByTestId("mission-bar-choice").filter({ hasText: "The volunteer form waits" }).click();
  await page.getByTestId("mission-bar-next").click();
  // A plain task: Done, then a tip, then Next.
  await page.getByTestId("mission-bar-done").click();
  await expect(page.getByTestId("mission-bar-tell")).toContainText("Google Chat");

  // Closed with ×, it stays closed.
  await page.getByRole("button", { name: "Close the mission bar" }).click();
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
});

test("the mission guide checks numbers: the receipt question", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/money");
  await page.getByTestId("do-in-mesa-rules").click();
  await page.getByTestId("mission-bar-start").click();
  await page.getByTestId("mission-bar-input").fill("8");
  await page.getByTestId("mission-bar-check").click();
  await expect(page.getByTestId("mission-bar-feedback")).toContainText("Not quite");
  await page.getByTestId("mission-bar-input").fill("7,25");
  await page.getByTestId("mission-bar-check").click();
  await expect(page.getByTestId("mission-bar-feedback")).toContainText("Right: helpers get 50 %");
});

test("every spot the mission guide shows exists on Home", async ({ as }) => {
  const { GUIDE } = await import("../../lib/academy/guide");
  const page = await as(USERS.member);
  await page.goto("/");
  for (const spot of new Set(Object.values(GUIDE).flatMap((g) => (g.spot ? [g.spot] : [])))) await expect(page.locator(spot).first(), spot).toBeVisible();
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
