// Shared steps for the end-to-end tests. (Fixture callbacks are called
// `provide` rather than Playwright's usual `use`, which React's lint rules
// would take for a hook.)
import { expect, test as base, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { JOBS_SECRET, TEST_TAG, USERS, admin, passwordSession, sessionCookies, type SeedUser } from "../helpers/local";

export { expect, USERS, admin };

const sessions = new Map<string, object>();

/** Signs a seeded member in (real Supabase Auth session) by setting the cookies the app reads. */
export async function signInAs(context: BrowserContext, baseURL: string, user: SeedUser) {
  let session = sessions.get(user.email);
  if (!session) {
    session = await passwordSession(user);
    sessions.set(user.email, session);
  }
  await context.clearCookies();
  await context.addCookies(sessionCookies(session, baseURL));
}

export const test = base.extend<{ as: (user: SeedUser) => Promise<Page> }>({
  // `await as(USERS.events)`: the page, signed in as that member.
  as: async ({ page, context, baseURL }, provide) => {
    await provide(async (user) => {
      await signInAs(context, baseURL!, user);
      return page;
    });
  },
});

/** Runs due jobs now (what pg_cron does every 30 seconds), through the protected route. */
/**
 * Drag and drop the way dnd-kit's pointer sensor sees it (it needs a few
 * small moves first). The target is measured before the drag when both are
 * on screen (dnd-kit scrolls the page while dragging, so a target measured
 * then may never settle); else it is scrolled to during the drag.
 */
export async function drag(page: Page, from: Locator, to: Locator) {
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const view = page.viewportSize()!;
  const early = await to.boundingBox();
  const visible = !!early && early.y >= 0 && early.y + early.height <= view.height;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 5 });
  if (!visible) await to.scrollIntoViewIfNeeded();
  const b = visible ? early! : (await to.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
}

export async function runJobs(baseURL: string) {
  const since = new Date(Date.now() - 1000).toISOString();
  for (let i = 0; i < 3; i++) {
    const res = await fetch(`${baseURL}/api/jobs/run`, { method: "POST", headers: { Authorization: `Bearer ${JOBS_SECRET}` } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { claimed: number; failed: number };
    if (body.failed) await expectNoTestJobFailed(since);
    if (!body.claimed) return;
  }
}

/**
 * The queue is shared with dev:local and the demo data: a job of someone
 * else's event can fail here (its fake Chat space already removed) without
 * saying anything about this test. Jobs of the tests' own events, and jobs
 * without an event, must not fail.
 */
async function expectNoTestJobFailed(since: string) {
  const { data: failed } = await admin.from("jobs").select("id, kind, event_id, last_error").in("status", ["failed", "dead"]).gte("updated_at", since);
  const eventIds = [...new Set((failed ?? []).map((j) => j.event_id).filter((id): id is string => !!id))];
  const { data: ours } = eventIds.length ? await admin.from("events").select("id").in("id", eventIds).eq("created_by", TEST_TAG) : { data: [] };
  const testEvents = new Set((ours ?? []).map((e) => e.id));
  const mine = (failed ?? []).filter((j) => !j.event_id || testEvents.has(j.event_id));
  const others = (failed ?? []).length - mine.length;
  if (others) console.warn(`runJobs: ${others} job(s) of events outside this test failed (ignored).`);
  expect(mine.map((j) => `${j.kind} #${j.id}: ${j.last_error}`)).toEqual([]);
}

let months = Math.floor(Math.random() * 600);
/** A month no other test of the run uses, as "YYYY-MM": 2040–2089, seven months on each time, so that a test may take the year after it as well. */
export function freshMonth() {
  months = (months + 7) % 600;
  return `${2040 + Math.floor(months / 12)}-${String(1 + (months % 12)).padStart(2, "0")}`;
}

/** Waits until the editor's autosave reports all changes saved. */
export async function waitSaved(page: Page) {
  await expect(page.getByTestId("save-state")).toHaveText("Saved");
}

/**
 * Answers the app's confirm dialog (components/Feedback.tsx, usability review
 * #8 – it replaced the browser's confirm()) and returns its text.
 */
export async function answerConfirm(page: Page, accept = true): Promise<string> {
  const dialog = page.getByTestId("confirm-dialog");
  await expect(dialog).toBeVisible();
  const text = await dialog.innerText();
  await (accept ? dialog.getByTestId("confirm-yes") : dialog.getByRole("button", { name: /Cancel|Keep it|No/ }).first()).click();
  return text;
}

/**
 * The attendance form's funding questions, required since round 2026-12-19:
 * nationality, university, exchange programme, ESNcard.
 */
export async function answerFundingQuestions(page: Page, country = "Italy") {
  const questions = page.getByTestId("funding-questions");
  await questions.getByRole("combobox").fill(country.slice(0, 4));
  await page.getByRole("option", { name: country }).click();
  await questions.getByRole("radiogroup", { name: "University" }).getByRole("radio", { name: "TUM" }).check();
  await questions.getByRole("radiogroup", { name: "Exchange programme" }).getByRole("radio", { name: "Erasmus+" }).check();
  await questions.getByRole("radiogroup", { name: "ESNcard" }).getByRole("radio", { name: "Yes" }).check();
}

/**
 * A new description first asks how to start (round 2026-12-19): from a
 * previous event, or empty. Tests that write one from scratch answer "empty";
 * nothing happens when the editor is already there.
 */
export async function startEmptyDescription(page: Page) {
  const skip = page.getByTestId("template-skip");
  await expect(skip.or(page.getByTestId("save-state")).first()).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(page.getByTestId("save-state")).toBeVisible();
}
