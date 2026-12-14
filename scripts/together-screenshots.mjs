// Screenshots of the appreciation's Together screens (Quilt, list,
// Constellation, show mode setup and slides, Wrapped) at 375 and 1440 px,
// and every show slide at 1920×1080, into
// docs/appreciation/screenshots/together/. Against a running dev server on
// the local Supabase stack: `npm run dev:local -- -p 3113`, then
//   node scripts/together-screenshots.mjs [base URL]
// Signs in as a seeded member the way tests/e2e/fixtures.ts does (a real
// Auth session put into the app's cookies). TOGETHER_SHOTS_ONLY=quilt,show
// takes a subset.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { LOCAL_ENV } from "./local-supabase.mjs";

const base = (process.argv[2] || "http://localhost:3113").replace(/\/+$/, "");
const OUT = join(process.cwd(), "docs/appreciation/screenshots/together");
const ONLY = process.env.TOGETHER_SHOTS_ONLY ? new Set(process.env.TOGETHER_SHOTS_ONLY.split(",")) : null;
const EMAIL = process.env.TOGETHER_SHOTS_USER || "executive@esnmesa.org";

const anon = createClient(LOCAL_ENV.NEXT_PUBLIC_SUPABASE_URL, LOCAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data, error } = await anon.auth.signInWithPassword({ email: EMAIL, password: "local-test-password" });
if (error || !data.session) throw error ?? new Error("no session");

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
} finally {
  await browser.close();
}
