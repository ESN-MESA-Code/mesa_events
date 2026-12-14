// Screenshots of the Sugar Board screens (appreciation M1) at 375 and 1440 px
// into docs/appreciation/screenshots/sugar/ (device scale 1, palette PNGs).
// Against a running dev server on the local stack:
//   npm run dev:local -- -p 3111
//   node scripts/sugar-screenshots.mjs [base URL] [suffix]
// It adds a few demo notes to the seeded test members (removed again at the
// end), signs in the way tests/e2e/fixtures.ts does (a real session in the
// cookies) and visits every screen. SUGAR_SHOTS_ONLY=home,board limits it.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const base = (process.argv[2] || "http://localhost:3111").replace(/\/+$/, "");
const suffix = process.argv[3] ? `-${process.argv[3]}` : "";
const OUT = process.env.SUGAR_SHOTS_OUT || join(process.cwd(), "docs/appreciation/screenshots/sugar");
const ONLY = process.env.SUGAR_SHOTS_ONLY ? new Set(process.env.SUGAR_SHOTS_ONLY.split(",")) : null;
// SUGAR_SHOTS_PLAIN=1 (with the suffix "before"): the first, functional pass
// without the polish – flat white cards, no paper, tilt, tints or illustration.
const PLAIN = process.env.SUGAR_SHOTS_PLAIN === "1";
const PLAIN_CSS = `.sugar-paper{transform:none!important;background:#fff!important;box-shadow:none!important;border:1px solid #e5e7eb!important}
.sugar-paper::before,.sugar-paper::after{display:none!important}
[data-testid=board-empty] svg{display:none!important}`;
const SUPABASE_URL = "http://127.0.0.1:54421";
// The fixed demo keys of every local Supabase stack (tests/helpers/local.ts).
const ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const SERVICE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const PASSWORD = "local-test-password";
const U = {
  member: { id: "a0000000-0000-4000-8000-000000000001", email: "member@esnmesa.org" },
  oc: { id: "a0000000-0000-4000-8000-000000000002", email: "oc@esnmesa.org" },
  helper: { id: "a0000000-0000-4000-8000-000000000003", email: "helper@esnmesa.org" },
  events: { id: "a0000000-0000-4000-8000-000000000004", email: "events@esnmesa.org" },
  comms: { id: "a0000000-0000-4000-8000-000000000005", email: "comms@esnmesa.org" },
  executive: { id: "a0000000-0000-4000-8000-000000000008", email: "executive@esnmesa.org" },
  volunteer1: { id: "a0000000-0000-4000-8000-00000000000a", email: "volunteer1@esnmesa.org" },
  hr: { id: "a0000000-0000-4000-8000-00000000000e", email: "hr@esnmesa.org" },
  vp: { id: "a0000000-0000-4000-8000-00000000000f", email: "vp@esnmesa.org" },
};

const admin = createClient(SUPABASE_URL, SERVICE, { auth: { persistSession: false } });
const path = (stroke, d) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (...paths) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 150">${paths.join("")}</svg>`;
const HEART = svg(
  path("#EC008C", "M 60 110 C 20 80 18 50 40 42 C 54 37 62 48 64 58 C 66 48 76 37 90 42 C 112 50 108 80 60 110"),
  path("#00AEEF", "M 130 100 Q 160 60 190 100 T 250 100"),
  path("#F47B20", "M 300 40 Q 318 40 318 58 Q 318 76 300 76 Q 282 76 282 58 Q 282 40 300 40"),
  path("#7AC143", "M 20 135 Q 180 120 340 135")
);
const SUN = svg(
  path("#F47B20", "M 180 50 Q 200 50 200 70 Q 200 90 180 90 Q 160 90 160 70 Q 160 50 180 50"),
  path("#F47B20", "M 180 20 L 180 34"),
  path("#F47B20", "M 180 106 L 180 120"),
  path("#F47B20", "M 130 70 L 144 70"),
  path("#F47B20", "M 216 70 L 230 70"),
  path("#1D1B3A", "M 40 130 Q 120 110 180 130 T 320 128")
);

async function seed() {
  // The members shown have seen the first-start step (as in tests/e2e/global-setup.ts).
  await admin.from("profiles").update({ onboarding_completed_at: new Date().toISOString() }).in("id", [U.member.id, U.executive.id]).is("onboarding_completed_at", null);
  const { data: s } = await admin.rpc("semester_of", { at_time: new Date().toISOString() });
  const semester = s ?? "2026-2";
  const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
  const note = (n) => ({ semester, source: "member", visibility: "public", status: "visible", is_anonymous: false, ...n });
  const rows = [
    note({ author_member_id: U.oc.id, recipient_member_id: U.member.id, body: "You stayed until 2am cleaning up after the Welcome Party and still smiled the whole time. Legend.", created_at: ago(2), drawing_svg: HEART, drawing_alt: "A heart, a wave and a little sun" }),
    note({ author_member_id: U.helper.id, recipient_member_id: U.member.id, is_anonymous: true, body: "Your tandem table idea made me finally speak German without panicking.", created_at: ago(20) }),
    note({ author_member_id: U.events.id, recipient_member_id: U.member.id, body: "Thanks for jumping in as OC last minute. I know it was a lot on top of exams.", created_at: ago(30), drawing_svg: SUN }),
    note({ author_member_id: U.volunteer1.id, recipient_member_id: U.member.id, body: "Best co-OC I could have asked for. Ski trip together?", created_at: ago(50) }),
    note({ author_member_id: U.comms.id, recipient_member_id: U.member.id, body: "The photos from the hike are so good – we used three of them for the next post!", created_at: ago(80) }),
    note({ author_member_id: U.vp.id, recipient_member_id: U.member.id, body: "You were the first person who talked to me at my first ESN meeting. I almost didn't come back, but I did because of you.", created_at: ago(26), visibility: "private", is_anonymous: true, drawing_svg: HEART }),
    note({ author_member_id: U.oc.id, recipient_member_id: U.member.id, body: "Thank you for always answering my questions in the chat, even late at night.", created_at: ago(70), visibility: "private" }),
    note({ author_member_id: U.events.id, recipient_member_id: U.member.id, is_anonymous: true, status: "pending", body: "I never told you, but your welcome speech made me feel at home here.", created_at: ago(1) }),
    note({ author_member_id: U.member.id, recipient_member_id: U.oc.id, body: "The Salzburg trip was the best weekend of my whole exchange. Thank you for every tiny detail!", created_at: ago(0.5), drawing_svg: SUN }),
    note({ author_member_id: U.helper.id, recipient_member_id: U.oc.id, body: "This note is rude on purpose to show the queue.", created_at: ago(5), status: "reported", status_before_report: "visible", is_anonymous: true }),
  ];
  const { data, error } = await admin.from("sugar_notes").insert(rows).select("id, body");
  if (error) throw error;
  const ids = data.map((r) => r.id);
  const reported = data.find((r) => r.body.startsWith("This note is rude"));
  await admin.from("sugar_reports").insert({ note_id: reported.id, reporter_member_id: U.oc.id, reason: "Feels like a joke at my expense." });
  const react = [];
  for (const [i, who] of [U.oc, U.helper, U.events, U.comms, U.executive].entries()) {
    react.push({ note_id: ids[0], member_id: who.id, kind: "heart" });
    if (i < 3) react.push({ note_id: ids[0], member_id: who.id, kind: "clap" });
    if (i < 2) react.push({ note_id: ids[2], member_id: who.id, kind: "sparkle" });
    react.push({ note_id: ids[8], member_id: who.id, kind: "heart" });
  }
  const r = await admin.from("sugar_reactions").insert(react);
  if (r.error) throw r.error;
  return ids;
}

async function cookiesFor(user) {
  const anon = createClient(SUPABASE_URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: user.email, password: PASSWORD });
  if (error) throw error;
  const name = "sb-127-auth-token";
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  const CHUNK = 3180;
  const parts = value.length <= CHUNK ? [{ name, value }] : Array.from({ length: Math.ceil(value.length / CHUNK) }, (_, i) => ({ name: `${name}.${i}`, value: value.slice(i * CHUNK, (i + 1) * CHUNK) }));
  return parts.map((p) => ({ ...p, url: base, sameSite: "Lax" }));
}

async function shot(page, name, width, { full = true } = {}) {
  if (ONLY && !ONLY.has(name)) return;
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  if (full) await page.evaluate(() => window.scrollTo(0, 0));
  if (PLAIN) await page.addStyleTag({ content: PLAIN_CSS });
  await page.waitForTimeout(900);
  const file = join(OUT, `${name}-${width}${suffix}.png`);
  await sharp(await page.screenshot({ fullPage: full })).png({ palette: true, quality: 90, effort: 8 }).toFile(file);
  console.log(`${name} @${width} → ${file}`);
}

async function draw(page) {
  const pad = page.getByTestId("drawing-canvas");
  await pad.scrollIntoViewIfNeeded();
  const b = await pad.boundingBox();
  const line = async (pts) => {
    await page.mouse.move(b.x + pts[0][0] * b.width, b.y + pts[0][1] * b.height);
    await page.mouse.down();
    for (const [x, y] of pts.slice(1)) await page.mouse.move(b.x + x * b.width, b.y + y * b.height, { steps: 4 });
    await page.mouse.up();
  };
  const heart = [];
  for (let t = 0; t <= Math.PI * 2; t += 0.2) heart.push([0.25 + 0.012 * 16 * Math.sin(t) ** 3, 0.5 - 0.02 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
  await line(heart);
  await page.locator('input[aria-label="Cyan"]').evaluate((e) => e.click());
  await line([[0.45, 0.7], [0.55, 0.35], [0.65, 0.7], [0.75, 0.35], [0.85, 0.7]]);
}

mkdirSync(OUT, { recursive: true });
const ids = await seed();
const browser = await chromium.launch();
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const page = await context.newPage();
    await context.addCookies(await cookiesFor(U.member));
    const go = (p) => page.goto(base + p, { waitUntil: "networkidle", timeout: 180_000 });

    await go("/");
    await shot(page, "home", width);
    await go("/sugar");
    await shot(page, "board-public", width);
    await go("/sugar?tab=private");
    await shot(page, "board-private", width);
    await go(`/sugar/u/${U.oc.id}`);
    await shot(page, "board-member", width);
    await go("/sugar/t/admin");
    await shot(page, "board-team-empty", width);
    await go("/sugar");
    await page.getByTestId("open-note").first().click();
    await shot(page, "note-open", width, { full: false });
    await page.keyboard.press("Escape");
    await go(`/sugar/new?to=member:${U.oc.id}`);
    await page.getByTestId("compose-message").fill("You made everyone feel at home at the market, even the people who came alone.");
    await draw(page);
    await page.getByTestId("signature-anonymous").click();
    await shot(page, "compose-page", width);
    if (width > 1000) {
      await go("/");
      await page.getByTestId("thank-someone").click();
      await page.getByTestId("compose-dialog").waitFor();
      await shot(page, "compose-dialog", width, { full: false });
    }
    await go("/profile#visibility");
    await shot(page, "profile", width);

    await context.clearCookies();
    await context.addCookies(await cookiesFor(U.executive));
    await go("/admin/sugar");
    await shot(page, "admin-queue", width);

    // The first-start step, for a member who has not seen it (put back afterwards).
    const { data: before } = await admin.from("profiles").select("onboarding_completed_at").eq("id", U.vp.id).single();
    await admin.from("profiles").update({ onboarding_completed_at: null }).eq("id", U.vp.id);
    try {
      await context.clearCookies();
      await context.addCookies(await cookiesFor(U.vp));
      await go("/");
      await shot(page, "onboarding", width);
    } finally {
      await admin.from("profiles").update({ onboarding_completed_at: before.onboarding_completed_at }).eq("id", U.vp.id);
    }
    await context.close();
  }
} finally {
  await browser.close();
  await admin.from("sugar_notes").delete().in("id", ids);
}
