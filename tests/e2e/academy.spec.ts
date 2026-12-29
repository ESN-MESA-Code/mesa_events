// MESA Academy (docs/academy/README.md): every page opens for every member,
// every mission can be finished without an event of one's own, progress stays
// in the browser, the calculators run MESA's own rules, and every page fits a
// phone. Read-only: nothing here writes to the database.
import type { Page } from "@playwright/test";
import { expect, test, USERS } from "./fixtures";
import { MISSIONS } from "../../lib/academy/missions";

const PAGES = ["/academy", ...MISSIONS.map((m) => `/academy/${m.id}`), "/academy/big-picture", "/academy/glossary", "/academy/guide", "/academy/workshop", "/academy/cards", "/academy/present"];

test.use({ actionTimeout: 10_000 });

/** Puts progress into this browser, as if from an earlier visit. */
async function stored(page: Page, state: object) {
  await page.goto("/academy/glossary");
  await page.evaluate((s) => localStorage.setItem("mesa-academy-v1", JSON.stringify(s)), state);
}

/** Unfolds a part, if it isn't open yet. */
async function openPart(page: Page, id: string) {
  const toggle = page.getByTestId(`part-toggle-${id}`);
  // On arrival the page itself unfolds the next open part, a moment after it shows.
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
}

test("the Academy is reachable from the profile menu and every page opens", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/");
  await page.getByTestId("profile-button").click();
  await page.getByTestId("academy-link").click();
  await expect(page).toHaveURL(/\/academy$/);
  await expect(page.getByRole("heading", { name: /^Welcome to MESA, /, level: 1 })).toBeVisible();
  await expect(page.getByTestId("academy-start")).toContainText("Start with the big picture");
  for (const path of PAGES) expect((await page.goto(path))?.status(), path).toBe(200);
  expect((await page.goto("/academy/no-such-mission"))?.status()).toBe(404);
});

test("pages that were merged lead to their new place", async ({ as }) => {
  const page = await as(USERS.member);
  for (const [from, to] of [["first-30-days", ""], ["complete", ""], ["paths", "/big-picture"], ["paths/organizer", "/guide#your-event"], ["paths/helper", "/guide#your-event"], ["paths/finance", "/big-picture"]]) {
    await page.goto(`/academy/${from}`);
    await expect(page, from).toHaveURL(new RegExp(`/academy${to}$`));
  }
});

test("a member without an event finishes all five missions: every task's page opens", async ({ as }) => {
  test.slow();
  const page = await as(USERS.member);
  await page.goto("/academy");
  // The big picture comes first, then it leads on.
  await page.getByTestId("academy-start").click();
  await expect(page).toHaveURL(/\/academy\/big-picture$/);
  await page.getByTestId("to-first-mission").click();
  for (const [i, m] of MISSIONS.entries()) {
    await expect(page).toHaveURL(new RegExp(`/academy/${m.id}$`));
    for (const part of m.parts) {
      await openPart(page, part.id);
      const section = page.getByTestId(`part-${part.id}`);
      for (const t of part.tasks) {
        if (!t.href) {
          await section.getByRole("checkbox", { name: t.text }).check();
          continue;
        }
        // Into MESA, tick it there, and back.
        await section.getByTestId(`open-${t.id}`).click();
        await expect(page).toHaveURL((url) => url.pathname === t.href);
        await expect(page.locator("main").getByRole("heading").first()).toBeVisible();
        await page.getByTestId("mission-bar").getByRole("checkbox", { name: t.text }).check();
        await page.getByTestId("mission-bar-back").click();
        await expect(page).toHaveURL(new RegExp(`/academy/${m.id}#${part.id}$`));
        await openPart(page, part.id);
        await expect(section.getByRole("checkbox", { name: t.text })).toBeChecked();
      }
      const right = part.check.choices.find((c) => c.correct)!;
      await section.getByText(right.text, { exact: true }).click();
      await expect(section.getByTestId("check-feedback")).toHaveText(right.feedback);
    }
    await expect(page.getByTestId("mission-end")).toContainText(`Badge earned: ${m.badge.name}`);
    if (i < MISSIONS.length - 1) await page.getByTestId("next-mission").click();
  }
  await page.goto("/academy");
  await expect(page.getByTestId("academy-welcome")).toContainText("You're MESA Ready");
});

test("a mission opens at the next open part; a wrong answer explains itself and counts nothing", async ({ as }) => {
  const page = await as(USERS.member);
  await stored(page, { done: ["basecamp:read-home:figures", "basecamp:m1-start"] });
  await page.goto("/academy/basecamp");
  await expect(page.getByTestId("mission-meter")).toContainText("2 of 6 steps");
  await expect(page.getByTestId("part-toggle-news")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("part-toggle-read-home")).toHaveAttribute("aria-expanded", "false");
  const wrong = MISSIONS[0].parts[1].check.choices.find((c) => !c.correct)!;
  await page.getByTestId("part-news").getByText(wrong.text, { exact: true }).click();
  await expect(page.getByTestId("part-news").getByTestId("check-feedback")).toContainText("Not quite.");
  await expect(page.getByTestId("mission-meter")).toContainText("2 of 6 steps");
  // What's still open, with links that unfold the part.
  await page.getByTestId("mission-end").getByRole("link", { name: MISSIONS[0].parts[2].title }).click();
  await expect(page.getByTestId("part-toggle-sign-in")).toHaveAttribute("aria-expanded", "true");
});

test("progress from before the overhaul: badges stay, and Start over clears everything", async ({ as }) => {
  const page = await as(USERS.member);
  await stored(page, { done: ["community:idea:pitch", "teamwork:playbook:playbook-tab"], earned: ["basecamp"], doing: { mission: "teamwork", part: "playbook", steps: [] } });
  await page.goto("/");
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  await page.goto("/academy");
  await expect(page.getByTestId("mission-card-basecamp")).toContainText("Badge earned: Basecamp");
  await expect(page.getByTestId("academy-start")).toContainText("Continue with Mission 02");
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, clear it" }).click();
  await expect(page.getByTestId("academy-start")).toContainText("Start with the big picture");
});

test("a mission opened first points to the big picture, until it was seen", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/events");
  await page.getByTestId("big-picture-first").getByRole("link").click();
  await expect(page).toHaveURL(/\/academy\/big-picture$/);
  await page.goto("/academy/events");
  await expect(page.getByTestId("mission-meter")).toBeVisible();
  await expect(page.getByTestId("big-picture-first")).toHaveCount(0);
  await page.goto("/academy");
  await expect(page.getByTestId("big-picture-card")).toContainText("Seen");
});

test("the mission bar goes along until it is closed", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/basecamp");
  await page.getByTestId("open-figures").click();
  await expect(page.getByTestId("mission-bar")).toContainText("Mission 01");
  await page.goto("/calendar");
  await expect(page.getByTestId("mission-bar")).toBeVisible();
  await page.getByRole("button", { name: "Close the mission bar" }).click();
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  await page.goto("/");
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
});

test("the calculator uses the rules in force", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/money#rules");
  const receipt = page.getByTestId("studio-receipt");
  await receipt.getByRole("button", { name: "Helper: €14.50 bouldering ticket" }).click();
  await expect(receipt.getByTestId("receipt-result")).toContainText("€7.25");
  await receipt.getByRole("button", { name: "Museum on a weekend trip" }).click();
  await expect(receipt.getByTestId("receipt-result")).toContainText("€0.00");
});

test("the big picture: a stage leads to the part that explains it; the month is folded", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/big-picture");
  await page.getByTestId("stage-handin").click();
  await page.getByTestId("stage-learn").last().click();
  await expect(page).toHaveURL(/\/academy\/teamwork#hand-in$/);
  await expect(page.getByTestId("part-toggle-hand-in")).toHaveAttribute("aria-expanded", "true");
  await page.goto("/academy/big-picture");
  await expect(page.getByRole("rowheader").first()).toBeHidden();
  await page.getByText("The whole month, team by team").click();
  for (const team of ["Every member", "Events team", "OC & helpers", "Comms", "Finance", "Executive board"]) {
    await expect(page.getByRole("rowheader", { name: new RegExp(team) }).first()).toBeVisible();
  }
});

test("who does what: a link to the team's page only for its members", async ({ as }) => {
  const finance = await as(USERS.finance);
  await finance.goto("/academy/big-picture");
  await finance.getByTestId("team-finance").getByRole("link").click();
  await expect(finance).toHaveURL(/\/team\/finance$/);
  const member = await as(USERS.member);
  await member.goto("/academy/big-picture");
  await expect(member.getByTestId("team-finance")).toBeVisible();
  await expect(member.getByTestId("who-does-what").getByRole("link")).toHaveCount(0);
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
  await page.getByRole("button", { name: /Mission 02 – From Idea to Team/ }).click();
  await expect(stage).toHaveAttribute("data-stage", "m2");
  await expect(page.getByTestId("play")).toContainText("Run allocation");
  await page.getByRole("button", { name: "Show" }).first().click();
  await expect(slides.getByTestId("challenge")).toBeVisible();
  await page.getByRole("button", { name: "Close the challenge" }).click();
  await expect(slides.getByTestId("challenge")).toHaveCount(0);
});

test("the Quick Reference has three pages, a checklist for your event, a QR code and nothing left to fill in", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/guide");
  await expect(page.locator('[data-testid^="guide-page-"]')).toHaveCount(3);
  await expect(page.locator("#your-event")).toContainText("Submit for Comms review");
  await expect(page.getByTestId("guide-qr").locator("svg")).toBeVisible();
  await expect(page.getByTestId("guide-page-1")).toContainText("it@esnmesa.org");
  await expect(page.getByTestId("to-fill-in")).toHaveCount(0);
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
