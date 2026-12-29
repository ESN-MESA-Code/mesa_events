// MESA Academy (docs/academy/README.md): every page opens for every member,
// every mission can be finished without an event of one's own, progress stays
// in the browser, the calculators run MESA's own rules, and every page fits a
// phone. Read-only: nothing here writes to the database.
import type { Page } from "@playwright/test";
import { expect, test, USERS } from "./fixtures";
import { LANES } from "../../lib/academy/bigPicture";
import { MISSIONS } from "../../lib/academy/missions";
import { CASES } from "../../lib/academy/presentation";
import type { Choice } from "../../lib/academy/types";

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
      const bar = page.getByTestId("mission-bar");
      const answer = async (choices: Choice[]) => {
        const right = choices.find((c) => c.correct)!;
        await bar.getByRole("button", { name: right.text, exact: true }).click();
        await expect(bar.getByTestId("mission-bar-feedback")).toHaveText(right.feedback);
      };
      // Nothing to tick or answer on the page itself: the guide does it all.
      await expect(section.getByRole("radio")).toHaveCount(0);
      await section.getByTestId(`start-${part.id}`).click();
      for (const t of part.tasks) {
        if (t.href) {
          await expect(page).toHaveURL((url) => url.pathname === t.href);
          await expect(page.locator("main").getByRole("heading").first()).toBeVisible();
        }
        await expect(bar.getByTestId("mission-bar-task")).toHaveText(t.text);
        if (t.ask?.kind === "choice") await answer(t.ask.choices);
        else {
          // The calculator's question: the number it shows, worked out from the rules in force.
          await bar.getByTestId("mission-bar-input").fill("3");
          await bar.getByTestId("mission-bar-check").click();
          await expect(bar.getByTestId("mission-bar-feedback")).toContainText("Not quite.");
          await expect(bar.getByTestId("mission-bar-next")).toHaveCount(0);
          const shown = await page.getByTestId("receipt-result").getByText(/^€\d/).textContent();
          await bar.getByTestId("mission-bar-input").fill(shown!.replace("€", "").replace(".", ","));
          await bar.getByTestId("mission-bar-check").click();
          await expect(bar.getByTestId("mission-bar-feedback")).toContainText("Right.");
        }
        await bar.getByTestId("mission-bar-next").click();
      }
      await expect(bar.getByTestId("mission-bar-question")).toHaveText(part.check.question);
      await answer(part.check.choices);
      await bar.getByTestId("mission-bar-next").click();
      const next = m.parts[m.parts.indexOf(part) + 1];
      await bar.getByTestId("mission-bar-continue").click();
      await expect(page).toHaveURL(new RegExp(`/academy/${m.id}#${next?.id ?? "end"}$`));
      await expect(bar).toHaveCount(0);
      if (next) await expect(page.getByTestId(`part-toggle-${next.id}`)).toHaveAttribute("aria-expanded", "true");
    }
    await expect(page.getByTestId("mission-end")).toContainText(`Mission ${m.number} done`);
    if (i < MISSIONS.length - 1) await page.getByTestId("next-mission").click();
  }
  await page.goto("/academy");
  await expect(page.getByTestId("academy-welcome")).toContainText("Well done");
});

test("a mission opens at the next open part; a wrong answer explains itself and counts nothing", async ({ as }) => {
  const page = await as(USERS.member);
  await stored(page, { done: ["basecamp:read-home:figures", "basecamp:m1-start"] });
  await page.goto("/academy/basecamp");
  await expect(page.getByTestId("mission-meter")).toContainText("2 of 6 steps");
  await expect(page.getByTestId("part-toggle-news")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("part-toggle-read-home")).toHaveAttribute("aria-expanded", "false");
  const wrong = MISSIONS[0].parts[1].check.choices.find((c) => !c.correct)!;
  // It goes on where the member stopped: after the task comes the question.
  await page.getByTestId("start-news").click();
  const bar = page.getByTestId("mission-bar");
  await bar.getByRole("button", { name: "Not yet" }).click();
  await expect(page.getByTestId("mission-meter")).toContainText("3 of 6 steps");
  await bar.getByTestId("mission-bar-next").click();
  await bar.getByRole("button", { name: wrong.text, exact: true }).click();
  await expect(bar.getByTestId("mission-bar-feedback")).toContainText("Not quite.");
  await expect(bar.getByTestId("mission-bar-next")).toHaveCount(0);
  await expect(page.getByTestId("mission-meter")).toContainText("3 of 6 steps");
  // What's still open, with links that unfold the part.
  await page.getByTestId("mission-end").getByRole("link", { name: MISSIONS[0].parts[2].title }).click();
  await expect(page.getByTestId("part-toggle-sign-in")).toHaveAttribute("aria-expanded", "true");
});

test("progress from before the overhaul: finished missions stay finished, and Start over clears everything", async ({ as }) => {
  const page = await as(USERS.member);
  await stored(page, { done: ["community:idea:pitch", "teamwork:playbook:playbook-tab"], earned: ["basecamp"], doing: { mission: "teamwork", part: "playbook", steps: [] } });
  await page.goto("/");
  await expect(page.getByTestId("mission-bar")).toHaveCount(0);
  await page.goto("/academy");
  await expect(page.getByTestId("mission-card-basecamp")).toContainText("Done");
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

test("the guide goes along from page to page, folds, shows the spot, and closes", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/basecamp");
  await page.getByTestId("start-read-home").click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  const bar = page.getByTestId("mission-bar");
  await bar.getByTestId("mission-bar-show").click();
  await expect(page.getByTestId("mission-spotlight")).toBeVisible();
  // On another page it says where the task is.
  await page.goto("/calendar");
  await expect(bar.getByTestId("mission-bar-go")).toHaveAttribute("href", "/");
  // Folded stays folded.
  await bar.getByTestId("mission-bar-minimise").click();
  await page.goto("/ideas");
  await expect(page.getByTestId("mission-bar-pill")).toContainText("2 left");
  await expect(bar).toHaveCount(0);
  await page.getByTestId("mission-bar-pill").click();
  // Back to read up, and still there; on other Academy pages it is out of the way.
  await bar.getByTestId("mission-bar-back").click();
  await expect(page).toHaveURL(/\/academy\/basecamp#read-home$/);
  await expect(bar).toBeVisible();
  await page.goto("/academy/guide");
  await expect(page.locator("main")).toBeVisible();
  await expect(bar).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: "Close the guide" }).click();
  await expect(bar).toHaveCount(0);
  await page.reload();
  await expect(page.locator("main")).toBeVisible();
  await expect(bar).toHaveCount(0);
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

test("the big picture is the month's matrix: a step opens under its row and leads to the part that explains it", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/academy/big-picture");
  for (const l of LANES) await expect(page.getByRole("rowheader", { name: new RegExp(l.name) })).toBeVisible();
  await page.getByTestId("flow-step-budget").click();
  await expect(page.getByTestId("flow-details").first()).toContainText("Finance approves the price");
  await page.getByTestId("flow-step-handin").click();
  await page.getByRole("table").getByTestId("flow-learn").click();
  await expect(page).toHaveURL(/\/academy\/teamwork#hand-in$/);
  await expect(page.getByTestId("part-toggle-hand-in")).toHaveAttribute("aria-expanded", "true");
});

test("the big picture links a team's page only for its members", async ({ as }) => {
  const finance = await as(USERS.finance);
  await finance.goto("/academy/big-picture");
  await finance.getByTestId("team-page-finance").first().click();
  await expect(finance).toHaveURL(/\/team\/finance$/);
  const member = await as(USERS.member);
  await member.goto("/academy/big-picture");
  await expect(member.getByRole("table")).toBeVisible();
  await expect(member.locator('main a[href^="/team"], main a[href="/admin"]')).toHaveCount(0);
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
  // The situations: the presenter knows the answer, the room sees it with the next step.
  await page.getByRole("button", { name: /What would you do\?/ }).click();
  await expect(slides.getByTestId("case")).toContainText(CASES[0].question);
  await expect(page.getByTestId("case-notes")).toContainText(CASES[0].answer);
  await expect(slides.getByTestId("case-answer")).toBeHidden();
  await page.getByTestId("present-next").click();
  await expect(slides.getByTestId("case-answer")).toBeVisible();
  await page.getByTestId("present-next").click();
  await expect(slides.getByTestId("case")).toContainText(CASES[1].question);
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
  test("the guide stands above the tab bar and a page's own bottom button", async ({ as }) => {
    const page = await as(USERS.member);
    await page.goto("/academy/community");
    await page.getByTestId("start-sugar").click();
    const bar = page.getByTestId("mission-bar");
    await expect(bar).toBeVisible();
    await expect(async () => {
      const card = (await bar.boundingBox())!;
      const button = (await page.getByTestId("sticky-thank").boundingBox())!;
      expect(card.y).toBeGreaterThan(0);
      expect(card.y + card.height).toBeLessThanOrEqual(button.y);
    }).toPass();
  });

  test("the big picture is a list by phase, and a step opens in place", async ({ as }) => {
    const page = await as(USERS.member);
    await page.goto("/academy/big-picture");
    await expect(page.getByRole("table")).toBeHidden();
    await page.getByTestId("phone-flow-step-money").click();
    await page.getByTestId("flow-learn").filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/academy\/money#register$/);
  });

  test("every Academy page fits", async ({ as }) => {
    const page = await as(USERS.member);
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} scrolls sideways`).toBeLessThanOrEqual(375);
    }
  });
});
