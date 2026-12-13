// Screenshots of every public website page at 375, 768 and 1440 px (device
// scale 1, full page) into docs/website/screenshots/. Against a running dev
// server: `npm run dev:local -- -p 3102`, then
//   node scripts/site-screenshots.mjs [base URL] [extra paths…]
// Base URL default http://site.localhost:3102 (the public host locally).
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = (process.argv[2] || "http://site.localhost:3102").replace(/\/+$/, "");
const extra = process.argv.slice(3);
// SITE_SHOTS_OUT: another folder (drafts); SITE_SHOTS_ONLY=home,esncard and SITE_SHOTS_WIDTHS=375,1440: a subset.
const OUT = process.env.SITE_SHOTS_OUT || join(process.cwd(), "docs/website/screenshots");
const WIDTHS = process.env.SITE_SHOTS_WIDTHS ? process.env.SITE_SHOTS_WIDTHS.split(",").map(Number) : [375, 768, 1440];
const ONLY = process.env.SITE_SHOTS_ONLY ? new Set(process.env.SITE_SHOTS_ONLY.split(",")) : null;
const PAGES = [
  ["home", "/"],
  ["events", "/events"],
  ["events-filter", "/events?family=party&free=1"],
  ["together", "/together"],
  ["esncard", "/esncard"],
  ["get-involved", "/get-involved"],
  ["about", "/about"],
  ["contact", "/contact"],
  ["faq", "/faq"],
  ["code-of-conduct", "/code-of-conduct"],
  ["satzung", "/satzung"],
  ["impressum", "/impressum"],
  ["datenschutz", "/datenschutz"],
  ["not-found", "/does-not-exist"],
  ...extra.map((p) => [p.replace(/^\/+/, "").replace(/[^a-z0-9]+/gi, "-"), p]),
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: width < 768 ? 812 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const [name, path] of PAGES) {
      if (ONLY && !ONLY.has(name)) continue;
      const res = await page.goto(base + path, { waitUntil: "networkidle", timeout: 180_000 });
      await page.evaluate(() => document.fonts.ready);
      // Lazy images and count-ups: scroll through once, then back to the top.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 40));
        }
        window.scrollTo(0, 0);
      });
      // The dev server's Next.js indicator is not part of the page.
      await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((n) => n.remove()));
      await page.waitForTimeout(300);
      const file = join(OUT, `${name}-${width}.png`);
      // Flat colours: a 256-colour palette keeps the files small without visible loss.
      await sharp(await page.screenshot({ fullPage: true })).png({ palette: true, quality: 90, effort: 8 }).toFile(file);
      console.log(`${res?.status()} ${path} @${width} → ${file}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
