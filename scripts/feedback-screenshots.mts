// Screenshots of the participant feedback screens (appreciation M2) at 375
// and 1440 px into docs/appreciation/screenshots/feedback/: /feedback
// (recognised, done, caught up, unrecognised, name pick), the check-in
// success screen, the event's Feedback tab and the cover photo upload.
// Creates its own demo events (removed again at the end). Against a running
// dev server on the local Supabase stack:
//   npm run dev:local -- -p 3112
//   node scripts/feedback-screenshots.mts [base URL, default http://localhost:3112]
import crypto from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
// @ts-expect-error -- Node runs this file directly (type stripping), so the import names the .ts file.
import { TEST_TAG, USERS, admin, createEvent, hoursFromNow, passwordSession, sessionCookies } from "../tests/helpers/local.ts";

const base = (process.argv[2] || "http://localhost:3112").replace(/\/+$/, "");
const OUT = join(process.cwd(), "docs/appreciation/screenshots/feedback");
mkdirSync(OUT, { recursive: true });
const uid = () => crypto.randomUUID();
const ids: string[] = [];
const files: string[] = [];

function check<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
}

async function event(title: string, startsInHours: number, extra: Record<string, unknown> = {}) {
  const e = await createEvent({ title, starts_at: hoursFromNow(startsInHours), status: "confirmed", oc: USERS.oc, helpers: [USERS.helper] });
  ids.push(e.id);
  if (Object.keys(extra).length) check(await admin.from("events").update(extra as never).eq("id", e.id), "event extra");
  return e;
}

async function attendee(eventId: string, first: string, last: string, key: string | null) {
  return check(
    await admin.from("participants").insert({ event_id: eventId, first_name: first, last_name: last, notice_version: "2026-12-13", terms_version: "2026-10-23", attendee_key: key }).select("id").single(),
    "participant"
  );
}

const submit = async (args: Record<string, unknown>) => check(await admin.rpc("feedback_submit" as never, { ip_hash: `shots-${uid()}`, ...args } as never), "feedback_submit");

async function shot(page: Page, name: string, width: number) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  await page.waitForTimeout(250);
  const file = join(OUT, `${name}-${width}.png`);
  await sharp(await page.screenshot({ fullPage: true })).png({ palette: true, quality: 90, effort: 8 }).toFile(file);
  console.log(`${name} @${width}`);
}

async function context(browser: Awaited<ReturnType<typeof chromium.launch>>, width: number, opts: { key?: string; firstName?: string; member?: (typeof USERS)[keyof typeof USERS] } = {}): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  if (opts.key) await ctx.addCookies([{ name: "mesa_attendee_key", value: opts.key, url: base, sameSite: "Lax" }]);
  if (opts.firstName) {
    const details = { savedAt: Date.now(), details: { first_name: opts.firstName, last_name: "Rossi", nationality: "", university: "", exchange_program: "", esn_card: "" } };
    await ctx.addInitScript((v) => localStorage.setItem("mesa_attendance_details", v), JSON.stringify(details));
  }
  if (opts.member) await ctx.addCookies(sessionCookies(await passwordSession(opts.member), base));
  return ctx;
}

const browser = await chromium.launch();
try {
  // ── Demo data ──────────────────────────────────────────────────────────────
  const trip = await event("Salzburg Day Trip", -50, { location: "Salzburg" });
  const quiz = await event("Pub Quiz Night", -20, { location: "Irish Pub" });
  await admin.from("assignments").insert({ event_id: trip.id, profile_id: USERS.volunteer1.id, role: "oc", source: "manual" });
  check(await admin.from("descriptions").upsert({ event_id: trip.id, status: "approved", approved_text: "A day in Salzburg.", approved_at: new Date().toISOString(), fields: {} }), "description");
  const maria = uid();
  await attendee(trip.id, "Maria", "Rossi", maria);
  await attendee(quiz.id, "Maria", "Rossi", maria);
  // Others rated the trip (≥ 3: the summary shows the average) and thanked the OC.
  const people = [
    ["Jonas", "Weber", 5, "More time in the old town, please!"],
    ["Aiko", "Tanaka", 4, null],
    ["Lucas", "Martin", 5, "The bus was a bit cold."],
    ["Sofia", "García", 3, null],
  ] as const;
  for (const [first, last, rating, improve] of people) {
    const k = uid();
    await attendee(trip.id, first, last, k);
    await submit({ event: trip.id, attendee: k, rating, improve });
  }
  const jonas = uid();
  await attendee(trip.id, "Elena", "Petrova", jonas);
  await submit({ event: trip.id, attendee: jonas, rating: 5, thanks: "Thank you for organising everything so well – best day of my exchange!", sign_as: "Elena" });
  // Caught up: a browser that rated its only event.
  const done = uid();
  await attendee(quiz.id, "Tom", "Becker", done);
  await submit({ event: quiz.id, attendee: done, rating: 4 });
  // The trip's cover (a generated placeholder photo).
  const cover = await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#7cb7e0" } })
    .composite([{ input: Buffer.from('<svg width="800" height="1000"><polygon points="0,1000 0,640 220,380 420,620 560,450 800,700 800,1000" fill="#3f6b4f"/><polygon points="220,380 270,440 170,440" fill="#fff"/><circle cx="640" cy="200" r="80" fill="#ffd66b"/></svg>') }])
    .jpeg({ quality: 80 })
    .toBuffer();
  const coverPath = `${trip.id}/${uid()}.jpg`;
  check(await admin.storage.from("event-covers").upload(coverPath, cover, { contentType: "image/jpeg" }), "cover upload");
  files.push(coverPath);
  check(await admin.from("events").update({ cover_image_path: coverPath }).eq("id", trip.id), "cover");
  // An open list for the check-in success screen.
  const live = await event("Board Game Evening", -1);
  const { data: list } = await admin.from("attendance_lists").select("public_token").eq("event_id", live.id).single();

  for (const width of [375, 1440]) {
    // Recognised browser: both events, unrated.
    let ctx = await context(browser, width, { key: maria, firstName: "Maria" });
    let page = await ctx.newPage();
    await page.goto(`${base}/feedback`, { waitUntil: "networkidle" });
    await shot(page, "feedback-recognised", width);
    // One tap, then the extras open; sent → done.
    const card = page.getByTestId("feedback-card").filter({ hasText: "Pub Quiz Night" });
    await card.getByRole("radio", { name: "Amazing" }).click();
    await card.getByText("Saved:").waitFor();
    await card.getByLabel("Your thank-you").fill("Such a fun night, thank you!");
    await shot(page, "feedback-rated-open", width);
    await card.getByRole("button", { name: "Send" }).click();
    await card.getByTestId("feedback-done").waitFor();
    await shot(page, "feedback-done", width);
    await ctx.close();
    // Reset for the next width.
    await admin.from("sugar_notes").delete().eq("event_id", quiz.id).eq("source", "participant");
    await admin.from("event_feedback").delete().eq("event_id", quiz.id).eq("attendee_key", maria);

    // Caught up.
    ctx = await context(browser, width, { key: done });
    page = await ctx.newPage();
    await page.goto(`${base}/feedback`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "You're all caught up" }).waitFor();
    await shot(page, "feedback-caught-up", width);
    await ctx.close();

    // Unrecognised: pick the event, then the name.
    ctx = await context(browser, width);
    page = await ctx.newPage();
    await page.goto(`${base}/feedback`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Were you at one of these?" }).waitFor();
    await shot(page, "feedback-unrecognised", width);
    await page.getByRole("button", { name: /Salzburg Day Trip/ }).first().click();
    await page.getByLabel("Your first name").fill("Lu");
    await page.getByRole("button", { name: /That's me: Lucas M\./ }).waitFor();
    await shot(page, "feedback-name-pick", width);
    await ctx.close();

    // Check-in success screen.
    ctx = await context(browser, width);
    page = await ctx.newPage();
    await page.goto(`${base}/event/${list!.public_token}`, { waitUntil: "networkidle" });
    await page.locator('input[name="first_name"]').fill("Maria");
    await page.locator('input[name="last_name"]').fill(`Rossi${width}`);
    await page.getByRole("checkbox", { name: /I accept the participation terms/ }).check();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: "You're checked in!" }).waitFor();
    await shot(page, "checkin-success", width);
    await ctx.close();

    // The OC: the Feedback tab and the cover photo on the overview.
    ctx = await context(browser, width, { member: USERS.oc });
    page = await ctx.newPage();
    await page.goto(`${base}/events/${trip.id}/feedback`, { waitUntil: "networkidle" });
    await page.getByTestId("feedback-summary").waitFor();
    await shot(page, "event-feedback", width);
    await page.goto(`${base}/events/${trip.id}`, { waitUntil: "networkidle" });
    await page.getByTestId("event-cover-image").waitFor();
    await page.locator("#cover").scrollIntoViewIfNeeded();
    const file = join(OUT, `event-cover-${width}.png`);
    await sharp(await page.locator("#cover").screenshot()).png({ palette: true, quality: 90, effort: 8 }).toFile(file);
    console.log(`event-cover @${width}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  if (ids.length) {
    await admin.from("sugar_notes").delete().in("event_id", ids);
    await admin.from("events").delete().in("id", ids).eq("created_by", TEST_TAG);
  }
  if (files.length) await admin.storage.from("event-covers").remove(files);
}
