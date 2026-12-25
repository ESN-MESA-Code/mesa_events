// Windows between a phone and a full desktop (2026-12-24): menus inside cards
// must wrap or stay reachable, never be cut off without a trace. And the
// attendance page, whose QR code and sign-off share that layout.
import type { Locator, Page } from "@playwright/test";
import { USERS, admin, createEvent, hoursFromNow } from "../helpers/local";
import { expect, test } from "./fixtures";

const created: string[] = [];
test.afterAll(async () => {
  if (created.length) await admin.from("events").delete().in("id", created);
});

async function event(title: string, startsInHours: number, extra: Record<string, unknown> = {}) {
  const ev = await createEvent({ title: `${title} ${Date.now()}`, starts_at: hoursFromNow(startsInHours), oc: USERS.oc, helpers: [USERS.helper], ...extra });
  created.push(ev.id);
  return ev.id;
}

/** SHOTS=<folder>: also saves what each check saw. */
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
};

/** Every entry of the menu is inside the window and its own menu – nothing past a hidden scrollbar. */
async function allShown(page: Page, menu: Locator, entries: number) {
  const width = page.viewportSize()!.width;
  const items = menu.locator("a, button");
  // The page streams in: wait for the menu before measuring it.
  await expect(items.nth(entries - 1)).toBeVisible();
  const box = (await menu.boundingBox())!;
  for (const item of await items.all()) {
    if (!(await item.isVisible())) continue;
    const b = (await item.boundingBox())!;
    const what = `"${(await item.innerText()).trim()}" at ${width} px`;
    expect(b.width, what).toBeGreaterThan(0);
    expect(b.x, what).toBeGreaterThanOrEqual(Math.max(0, box.x) - 1);
    expect(b.x + b.width, what).toBeLessThanOrEqual(Math.min(width, box.x + box.width) + 1);
  }
}

for (const width of [640, 768, 900, 1024, 1279]) {
  test(`the event's menus are all there at ${width} px`, async ({ as }) => {
    const id = await event("Mid width", 100);
    await admin.from("descriptions").insert({ event_id: id, fields: { title: "Mid width" } });
    const page = await as(USERS.oc);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/events/${id}/description`);
    const tabs = page.getByRole("navigation", { name: "Event", exact: true });
    await allShown(page, tabs, 5);
    await allShown(page, page.getByTestId("stage-bar"), 7);
    await shot(page, `description-${width}`);
    await page.goto(`/events/${id}/hand-in`);
    await allShown(page, tabs, 5);
    await allShown(page, page.getByTestId("handin-steps"), 3);
    await shot(page, `hand-in-${width}`);
    // Before sign-ins open the QR code is there already, to print it.
    await page.goto(`/events/${id}/attendance`);
    await expect(page.getByTestId("list-state")).toHaveText("Not open yet");
    const qr = page.getByTestId("qr-code");
    await expect(qr).toBeVisible();
    expect((await qr.boundingBox())!.width).toBeGreaterThan(150);
    await shot(page, `attendance-upcoming-${width}`);
    // Nothing makes the page scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("the month's steps, the academy and the team pages wrap at 900 px", async ({ as }) => {
  const page = await as(USERS.events);
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/academy");
  await allShown(page, page.getByRole("navigation", { name: "MESA Academy" }), 5);
  await shot(page, "academy-900");
  await page.goto("/team/shared");
  await allShown(page, page.getByRole("navigation", { name: "Team dashboard" }), 2);
});

test("the QR code is part of the page and opens full screen", async ({ as, browser, baseURL }) => {
  const id = await event("Scan me", 0);
  const page = await as(USERS.oc);
  await page.goto(`/events/${id}/attendance`);
  await page.getByRole("button", { name: "Show QR full screen" }).click();
  const big = page.getByTestId("qr-full").getByTestId("qr-code");
  await expect(big).toBeVisible();
  expect((await big.boundingBox())!.width).toBeGreaterThan(400);
  await page.getByRole("button", { name: "Close (Esc)" }).click();
  // The server already sends it: it does not depend on a script that runs afterwards.
  const plain = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState(), baseURL });
  const noScript = await plain.newPage();
  await noScript.goto(`/events/${id}/attendance`);
  expect(await noScript.getByTestId("qr-code").locator("path").last().getAttribute("d")).toMatch(/^M\d+ \d+h/);
  await plain.close();
});

for (const phone of [false, true]) {
  test(`the sign-off comes right after the state once it is due${phone ? " (phone)" : ""}`, async ({ as }) => {
    const page = await as(USERS.oc);
    if (phone) await page.setViewportSize({ width: 390, height: 800 });
    // Running: only a small button.
    const running = await event("Running", -1, { ends_at: hoursFromNow(2) });
    await page.goto(`/events/${running}/attendance`);
    await expect(page.getByRole("button", { name: "Sign off now" })).toBeVisible();
    await expect(page.getByTestId("finish-card")).toHaveCount(0);
    // Over, sign-ins still open: the card is there, above the QR code.
    const over = await event("Over", -4, { ends_at: hoursFromNow(-1) });
    await page.goto(`/events/${over}/attendance`);
    const card = page.getByTestId("finish-card");
    await expect(card).toBeVisible();
    await expect(card.getByRole("spinbutton")).toBeVisible();
    const [c, q] = [(await card.boundingBox())!, (await page.getByTestId("qr-code").boundingBox())!];
    if (phone) expect(c.y).toBeLessThan(q.y);
    await shot(page, `signoff-over${phone ? "-phone" : ""}`);
    // Closed: in view without scrolling.
    const closed = await event("Closed", -30, { ends_at: hoursFromNow(-27) });
    await page.goto(`/events/${closed}/attendance`);
    await expect(card.getByRole("button", { name: "Sign the list off" })).toBeInViewport();
    await shot(page, `signoff-closed${phone ? "-phone" : ""}`);
    await card.getByRole("spinbutton").fill("21");
    await card.getByRole("button", { name: "Sign the list off" }).click();
    await page.getByTestId("confirm-yes").click();
    await expect(page.getByTestId("list-state")).toHaveText("✓ Signed off");
  });
}

test("the risk notice: written in the description, shown on the form, fixed after a sign-in", async ({ as }) => {
  const id = await event("Hike", 0);
  await admin.from("descriptions").insert({ event_id: id, fields: { title: "Hike" } });
  const page = await as(USERS.oc);
  await page.goto(`/events/${id}/description?stage=extras`);
  await page.getByLabel(/^Risk notice/).fill("Steep paths, 4 hours.\nBring hiking boots.");
  await expect(page.getByTestId("save-state")).toHaveText("Saved");
  await expect(page.getByTestId("risk-notice")).toContainText("Steep paths, 4 hours.");
  await expect(page.getByTestId("preview")).not.toContainText("Steep paths");
  await page.goto(`/events/${id}/attendance`);
  await expect(page.getByTestId("risk-notice")).toContainText("Bring hiking boots.");
  await expect(page.getByRole("link", { name: "Change it in the description" })).toBeVisible();
  const { data: list } = await admin.from("attendance_lists").select("public_token").eq("event_id", id).single();
  await page.goto(`/event/${list!.public_token}`);
  await expect(page.getByText("Risk notice for this event")).toBeVisible();
  await admin.from("participants").insert({ event_id: id, first_name: "A", last_name: "B", notice_version: "2026-10-23", terms_version: "2026-10-23" });
  await page.goto(`/events/${id}/description?stage=extras`);
  await expect(page.getByLabel(/^Risk notice/)).toBeDisabled();
});
