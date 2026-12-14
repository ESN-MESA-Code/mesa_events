// Screenshots of the appreciation's Together screens (Quilt, list,
// Constellation, show mode setup and slides, Wrapped) at 375 and 1440 px,
// and every show slide at 1920×1080, into
// docs/appreciation/screenshots/together/. Against a running dev server on
// the local Supabase stack: `npm run dev:local -- -p 3113`, then
//   node scripts/together-screenshots.mjs [base URL]
// Signs in as a seeded member the way tests/e2e/fixtures.ts does (a real
// Auth session put into the app's cookies). TOGETHER_SHOTS_ONLY=quilt,show
// takes a subset (quilt, list, constellation, show-setup, wrapped,
// wrapped-archive, show, video). Last semester's Wrapped gets a few events
// of its own for the shots (created_by = the test tag, deleted at the end).
// Short WebM clips of each piece (motion on) go next to the PNGs.
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { LOCAL_ENV } from "./local-supabase.mjs";
import { TEST_TAG } from "./clean-test-data.mjs";

const base = (process.argv[2] || "http://localhost:3113").replace(/\/+$/, "");
const OUT = join(process.cwd(), "docs/appreciation/screenshots/together");
const ONLY = process.env.TOGETHER_SHOTS_ONLY ? new Set(process.env.TOGETHER_SHOTS_ONLY.split(",")) : null;
const EMAIL = process.env.TOGETHER_SHOTS_USER || "executive@esnmesa.org";

const anon = createClient(LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL, LOCAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data, error } = await anon.auth.signInWithPassword({ email: EMAIL, password: "local-test-password" });
if (error || !data.session) throw error ?? new Error("no session");

// ── Last semester's Wrapped: five events for the signed-in member ──────────
const admin = createClient(LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL, LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const FIXTURE = "Together Shots";
async function addWrappedFixture() {
  const me = data.user.id;
  const { data: cats } = await admin.from("event_categories").select("id, family");
  const byFamily = (f) => cats.find((c) => c.family === f)?.id ?? null;
  const { data: others } = await admin.from("profiles").select("id").neq("id", me).limit(8);
  const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
  const plan = [
    ["Summer Welcome BBQ", -205, "social", "helper"],
    ["Day Trip to Hallstatt", -180, "trip", "helper"],
    ["Open Air Cinema", -150, "culture", "oc"],
    ["Beach Volleyball Cup", -125, "sport", "helper"],
    ["Farewell Party", -100, "party", "oc"],
  ];
  for (const [i, [title, d, family, role]] of plan.entries()) {
    const { data: e, error: err } = await admin
      .from("events")
      .insert({ title: `${FIXTURE}: ${title}`, type: "standard", status: "completed", starts_at: day(d), helpers_needed: 2, location: "Salzburg", created_by: TEST_TAG, category_id: byFamily(family) })
      .select("id")
      .single();
    if (err) throw err;
    const rows = [{ event_id: e.id, profile_id: me, role, source: "manual" }];
    for (const o of others.slice(i, i + 3)) rows.push({ event_id: e.id, profile_id: o.id, role: rows.some((r) => r.role === "oc") ? "helper" : "oc", source: "manual" });
    const { error: aerr } = await admin.from("assignments").insert(rows);
    if (aerr) throw aerr;
  }
}
async function removeWrappedFixture() {
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", `${FIXTURE}:%`);
}

function cookies(session) {
  const name = `sb-${new URL(LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const CHUNK = 3180;
  const parts = value.length <= CHUNK ? [{ name, value }] : Array.from({ length: Math.ceil(value.length / CHUNK) }, (_, i) => ({ name: `${name}.${i}`, value: value.slice(i * CHUNK, (i + 1) * CHUNK) }));
  return parts.map((p) => ({ ...p, url: base, sameSite: "Lax" }));
}

const PAGES = [
  ["quilt", "/together"],
  ["list", "/together?view=list"],
  ["constellation", "/together?view=sky"],
  ["show-setup", "/show/setup"],
  ["wrapped", "/wrapped"],
  ["wrapped-archive", "/wrapped?semester=2026-1"],
];

async function shot(page, file, fullPage = true) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
  await page.waitForTimeout(300);
  await sharp(await page.screenshot({ fullPage })).png({ palette: true, quality: 90, effort: 8 }).toFile(file);
  console.log(`→ ${file}`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
await removeWrappedFixture();
await addWrappedFixture();
try {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await context.addCookies(cookies(data.session));
    const page = await context.newPage();
    for (const [name, path] of PAGES) {
      if (ONLY && !ONLY.has(name)) continue;
      const res = await page.goto(base + path, { waitUntil: "networkidle", timeout: 180_000 });
      console.log(res?.status(), path, width);
      await shot(page, join(OUT, `${name}-${width}.png`));
      if (name === "quilt" && width === 375) {
        // The bottom sheet of a patch.
        await page.getByTestId("quilt-patch").last().click();
        await page.waitForTimeout(300);
        await shot(page, join(OUT, `quilt-sheet-375.png`), false);
      }
      if (name === "constellation" && width === 1440) {
        await page.getByTestId("sky-star").first().click();
        await shot(page, join(OUT, `constellation-star-1440.png`));
      }
    }
    await context.close();
  }

  if (!ONLY || ONLY.has("show")) {
    // Every slide of the player at 1920×1080: members audience, reduced motion (final states).
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    await context.addCookies(cookies(data.session));
    const page = await context.newPage();
    await page.goto(`${base}/show?audience=members&window=semester&speed=1`, { waitUntil: "networkidle", timeout: 180_000 });
    await page.keyboard.press("Space"); // pause
    const total = Number(await page.getByTestId("show-stage").getAttribute("data-slides"));
    for (let i = 0; i < total; i++) {
      const kind = await page.getByTestId("show-stage").getAttribute("data-kind");
      await page.mouse.move(10, 10);
      await shot(page, join(OUT, `show-${String(i + 1).padStart(2, "0")}-${kind}-1920.png`), false);
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(200);
    }
    await context.close();
  }

  if (!ONLY || ONLY.has("wrapped-archive")) {
    // The shared image, as the server renders it.
    const res = await fetch(`${base}/wrapped/image?semester=2026-1`, { headers: { cookie: cookies(data.session).map((c) => `${c.name}=${c.value}`).join("; ") } });
    console.log(res.status, "/wrapped/image");
    if (res.ok) {
      const file = join(OUT, "wrapped-image-1080x1920.png");
      writeFileSync(file, await sharp(Buffer.from(await res.arrayBuffer())).png({ palette: true, quality: 90 }).toBuffer());
      console.log(`→ ${file}`);
    }
  }

  if (!ONLY || ONLY.has("video")) {
    // Short clips with motion on: Quilt, Constellation, show mode, Wrapped story.
    const clip = async (name, viewport, run) => {
      const dir = join(OUT, ".video");
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, recordVideo: { dir, size: viewport } });
      await context.addCookies(cookies(data.session));
      const page = await context.newPage();
      await run(page);
      await context.close();
      const file = join(OUT, `${name}.webm`);
      rmSync(file, { force: true });
      renameSync(await page.video().path(), file);
      rmSync(dir, { recursive: true, force: true });
      console.log(`→ ${file}`);
    };
    const go = (page, path) => page.goto(base + path, { waitUntil: "networkidle", timeout: 180_000 });
    await clip("quilt-1440", { width: 1280, height: 800 }, async (page) => {
      await go(page, "/together");
      await page.waitForTimeout(2500);
      const patches = page.getByTestId("quilt-patch");
      for (const i of [0, 3, 6]) {
        await patches.nth(i).hover().catch(() => {});
        await page.waitForTimeout(700);
      }
      await patches.nth(4).click().catch(() => {});
      await page.waitForTimeout(1500);
    });
    await clip("constellation-1440", { width: 1280, height: 800 }, async (page) => {
      await go(page, "/together?view=sky");
      await page.getByRole("button", { name: "Play the semester" }).click();
      await page.waitForTimeout(9000);
      await page.getByTestId("sky-star").nth(3).click();
      await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Show whole sky" }).first().click();
      await page.waitForTimeout(1000);
      await page.mouse.move(640, 420);
      for (let i = 0; i < 4; i++) {
        await page.mouse.wheel(0, -240);
        await page.waitForTimeout(250);
      }
      await page.waitForTimeout(1500);
    });
    await clip("show-1920", { width: 1280, height: 720 }, async (page) => {
      await go(page, "/show?audience=members&window=semester&speed=1");
      await page.waitForTimeout(7000);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(i === 2 ? 7000 : 4500);
      }
    });
    await clip("wrapped-375", { width: 375, height: 760 }, async (page) => {
      await go(page, "/wrapped?semester=2026-1");
      await page.waitForTimeout(19000);
    });
  }
} finally {
  await browser.close();
  await removeWrappedFixture();
}
