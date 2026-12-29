// Screenshots for MESA Academy (docs/academy/README.md): the real app with
// the staging demo data (fictional members only), at 1440 and 390 px, into
// public/academy/, and where each annotation sits in lib/academy/shots.json
// (percent of the image, so the numbered markers follow the picture at any
// width). Retake them after a redesign:
//   npm run seed:staging            # the demo data (local stack only)
//   npm run dev:local -- -p 3111
//   node scripts/academy-screenshots.mjs [base URL]
// ACADEMY_SHOTS_ONLY=home,expenses limits it. Read-only: it opens pages and
// folds, never submits a form or presses an action button.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { PEOPLE, sessionCookies, sessionFor } from "./academy-crawl.mjs";

const base = (process.argv[2] || "http://localhost:3111").replace(/\/+$/, "");
const OUT = join(process.cwd(), "public/academy");
const JSON_OUT = join(process.cwd(), "lib/academy/shots.json");
const ONLY = process.env.ACADEMY_SHOTS_ONLY ? new Set(process.env.ACADEMY_SHOTS_ONLY.split(",")) : null;
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

const heading = (name) => (page) => page.getByRole("heading", { name, exact: false }).first();
const text = (t) => (page) => page.getByText(t, { exact: false }).first();
const tid = (id) => (page) => page.getByTestId(id).first();
const link = (name) => (page) => page.getByRole("link", { name, exact: false }).first();
const button = (name) => (page) => page.getByRole("button", { name, exact: false }).first();
const mainEl = (page) => page.locator("main").first();

/** The first event page linked from `path` whose link text matches. */
async function eventFrom(page, path, match) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  const hrefs = await page.locator("main a[href^='/events/']").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href"), text: a.innerText })));
  const hit = hrefs.find((h) => match.test(h.text)) ?? hrefs[0];
  if (!hit) throw new Error(`no event link on ${path}`);
  return hit.href.split("?")[0];
}

// Each shot: who, where, the clip (from the top of an element, so tall), the marks.
const SHOTS = [
  {
    key: "home",
    who: "member",
    path: "/",
    clip: { from: "top", height: 980 },
    marks: [
      { label: "Your priorities: what waits for you", locate: tid("home-needs-you") },
      { label: "Help wanted: free places anyone can take", locate: heading("Help wanted") },
      { label: "Feedback: tell IT what to improve", locate: button("Feedback") },
    ],
  },
  {
    key: "event-open-slot",
    who: "member",
    path: async (page) => eventFrom(page, "/", /Board Game|Ice Skating|View and claim/),
    clip: { from: "main", height: 470 },
    marks: [
      { label: "When, where, how much", locate: (p) => p.locator("main h1").first() },
      { label: "Open slots, with a button to claim one", locate: button("Claim a helper slot") },
      { label: "Team: the OC and the helpers", locate: (p) => p.getByRole("heading", { name: "Team" }).or(p.getByText("Team", { exact: true })).first() },
    ],
  },
  {
    key: "event-oc",
    who: "oc",
    path: async (page) => eventFrom(page, "/me", /Language Café/),
    clip: { from: "main", height: 600 },
    marks: [
      { label: "The event's pages", locate: (p) => p.getByRole("navigation", { name: "Event", exact: true }) },
      { label: "The link to its Chat space", locate: link("Chat space") },
      { label: "Status: what's done and what comes next", locate: tid("event-status-list") },
    ],
  },
  {
    key: "volunteer",
    who: "member",
    path: "/volunteer",
    clip: { from: "main", height: 900 },
    marks: [
      { label: "Three ways to volunteer", locate: (p) => p.getByRole("link", { name: "Office hours & Stammtisch" }).first() },
      { label: "The month and its deadline", locate: text("Open until") },
      { label: "For each event: how much you'd like to be OC or helper", locate: text("Top choice") },
    ],
  },
  {
    key: "expenses",
    who: "oc",
    path: "/me/reimbursements",
    clip: { from: "main", height: 960 },
    marks: [
      { label: "Your turn: paper receipts you still have to hand in", locate: text("Your turn") },
      { label: "Each receipt with its next step", locate: text("Hand the paper receipt to Finance") },
      { label: "For anything that isn't for an event", locate: text("Expense not for an event") },
    ],
  },
  {
    key: "attendance",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/attendance`,
    clip: { from: "main", height: 880 },
    marks: [
      { label: "The Attendance page", locate: (p) => p.getByRole("link", { name: /Attendance/ }).first() },
      { label: "The QR code participants scan", locate: text("Attendance QR code") },
      { label: "How many have signed in", locate: text("Sign-ins") },
    ],
  },
  {
    key: "handin",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/hand-in`,
    clip: { from: "main", height: 760 },
    marks: [
      { label: "The Hand-in page", locate: (p) => p.getByRole("link", { name: /Hand-in/ }).first() },
      { label: "Every step and where it stands", locate: tid("handin-steps") },
    ],
  },
  {
    key: "sugar-new",
    who: "member",
    path: "/sugar/new",
    clip: { from: "main", height: 900 },
    marks: [
      { label: "To: a member or a whole team", locate: (p) => p.getByText(/^To$/i).first() },
      { label: "Your message", locate: tid("compose-message") },
      { label: "Public or private. The line below says who sees it", locate: text("Public on board") },
    ],
  },
];

async function boxOf(page, locate) {
  const loc = locate(page);
  await loc.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
  const b = await loc.boundingBox({ timeout: 5000 }).catch(() => null);
  if (!b) return null;
  const sy = await page.evaluate(() => window.scrollY);
  return { x: b.x, y: b.y + sy, w: b.width, h: b.height };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  let existing = {};
  try {
    existing = JSON.parse(readFileSync(JSON_OUT, "utf8"));
  } catch {
    // First run.
  }
  const browser = await chromium.launch();
  const sessions = {};
  // A picture no shot names any more goes, from the file too.
  const result = Object.fromEntries(Object.entries(existing).filter(([k]) => SHOTS.some((s) => s.key === k)));
  for (const shot of SHOTS) {
    if (ONLY && !ONLY.has(shot.key)) continue;
    const vp = VIEWPORTS[shot.viewport ?? "desktop"];
    const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, reducedMotion: "reduce" });
    sessions[shot.who] ??= await sessionFor(PEOPLE[shot.who]);
    await context.addCookies(sessionCookies(sessions[shot.who], base));
    const page = await context.newPage();
    const path = typeof shot.path === "function" ? await shot.path(page) : shot.path;
    await page.goto(base + path, { waitUntil: "networkidle" });
    if (shot.before) await shot.before(page);
    // No toasts, no Next.js dev badge, no caret in the pictures.
    await page.addStyleTag({ content: "nextjs-portal,[data-nextjs-toast],[data-sonner-toaster]{display:none!important}*{caret-color:transparent!important}" });
    await page.waitForTimeout(400);

    const full = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
    let top = 0;
    let left = 0;
    let width = vp.width;
    if (shot.clip.from !== "top") {
      const anchor = shot.clip.from === "main" ? mainEl : shot.clip.from;
      const b = await boxOf(page, anchor);
      top = Math.max(0, (b?.y ?? 0) - (shot.clip.above ?? 0));
      if (shot.viewport !== "mobile") {
        const m = await boxOf(page, mainEl);
        left = Math.max(0, Math.floor(m.x));
        width = Math.min(vp.width - left, Math.ceil(m.w));
      }
    }
    const height = Math.min(shot.clip.height, full.h - top);
    const marks = [];
    for (const [i, m] of shot.marks.entries()) {
      const b = await boxOf(page, m.locate);
      if (!b) {
        console.warn(`  ${shot.key}: mark ${i + 1} not found – ${m.label}`);
        continue;
      }
      // Clamp into the clip; marks outside it are dropped.
      const y1 = Math.max(b.y, top);
      const y2 = Math.min(b.y + b.h, top + height);
      if (y2 <= y1) {
        console.warn(`  ${shot.key}: mark ${i + 1} outside the picture – ${m.label}`);
        continue;
      }
      const pct = (v, of) => Math.round((v / of) * 1000) / 10;
      marks.push({ n: marks.length + 1, label: m.label, x: pct(Math.max(b.x, left) - left, width), y: pct(y1 - top, height), w: pct(Math.min(b.w, width), width), h: pct(y2 - y1, height) });
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const png = await page.screenshot({ fullPage: true, clip: { x: left, y: top, width, height } });
    const file = `${shot.key}.webp`;
    const img = sharp(png).resize({ width: Math.min(width * 2, shot.viewport === "mobile" ? 780 : 2000) }).webp({ quality: 78 });
    const meta = await img.toFile(join(OUT, file));
    // A half-size copy for phones (srcset); the pictures are served as files, behind the sign-in like every member page.
    const small = `${shot.key}-sm.webp`;
    await sharp(png).resize({ width: Math.round(meta.width / 2) }).webp({ quality: 78 }).toFile(join(OUT, small));
    result[shot.key] = { src: `/academy/${file}`, srcSm: `/academy/${small}`, width: meta.width, height: meta.height, viewport: shot.viewport ?? "desktop", marks };
    console.log(`${shot.key}: ${meta.width}×${meta.height}, ${marks.length}/${shot.marks.length} marks`);
    await context.close();
  }
  await browser.close();
  writeFileSync(JSON_OUT, JSON.stringify(result, null, 2) + "\n");
}

await main();
