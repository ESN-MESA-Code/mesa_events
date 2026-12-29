// Screenshots for MESA Academy (docs/academy/README.md): the real app with
// the staging demo data (fictional members only), into public/academy/, and
// where the markers sit in lib/academy/shots.json (percent of the picture).
// One picture per mission part, all in the same shape. Marker 1 shows what the
// part's first step says, marker 2 the second (lib/academy/missions.ts), so a
// picture needs no words of its own. Each is cut around its markers. Retake
// them after a redesign:
//   npm run seed:staging            # the demo data (local stack only)
//   npm run dev:local -- -p 3111
//   node scripts/academy-screenshots.mjs [base URL]
// ACADEMY_SHOTS_ONLY=home,expenses limits it. Read-only: it opens pages, menus
// and dialogs, never submits a form or presses an action button (only
// through a demo person's first start).
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { PEOPLE, sessionCookies, sessionFor } from "./academy-crawl.mjs";

const base = (process.argv[2] || "http://localhost:3111").replace(/\/+$/, "");
const OUT = join(process.cwd(), "public/academy");
const JSON_OUT = join(process.cwd(), "lib/academy/shots.json");
const ONLY = process.env.ACADEMY_SHOTS_ONLY ? new Set(process.env.ACADEMY_SHOTS_ONLY.split(",")) : null;
/** Every picture is 16:10. */
const RATIO = 10 / 16;
/** The app's header, in pixels. */
const HEADER = 56;

const heading = (name) => (page) => page.getByRole("heading", { name, exact: false }).first();
const text = (t) => (page) => page.getByText(t, { exact: false }).first();
const tid = (id) => (page) => page.getByTestId(id).first();
const link = (name) => (page) => page.getByRole("link", { name, exact: false }).first();
const button = (name) => (page) => page.getByRole("button", { name, exact: false }).first();

/** The first event page linked from `path` whose link text matches. */
async function eventFrom(page, path, match) {
  await page.goto(base + path, { waitUntil: "networkidle" });
  const hrefs = await page.locator("main a[href^='/events/']").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href"), text: a.innerText })));
  const hit = hrefs.find((h) => match.test(h.text)) ?? hrefs[0];
  if (!hit) throw new Error(`no event link on ${path}`);
  return hit.href.split("?")[0];
}

const cafe = (page) => eventFrom(page, "/me", /Language Café/);

// Who, where, what to open first, and what each step points at. `from`: where
// the picture starts, when the middle of the markers would cut a line (`above`: how far over it). `vw`: the
// window's width (below 1024 the app is one column, which reads best small);
// `width`: how much of it the picture shows.
const SHOTS = [
  {
    key: "home",
    who: "member",
    path: "/",
    vw: 1184,
    from: tid("home-stats"),
    above: 20,
    marks: [heading("Your priorities"), heading("Help wanted"), heading("Coming up in MESA")],
  },
  {
    key: "news",
    who: "helper",
    path: cafe,
    vw: 1184,
    marks: [(p) => p.locator('header a[href="/volunteer"]').first(), tid("event-chat")],
  },
  {
    key: "account",
    who: "events",
    path: "/",
    vw: 1184,
    width: 640,
    before: (p) => p.getByTestId("profile-button").click(),
    marks: [(p) => p.getByTestId("profile-menu").locator("p").nth(2), tid("profile-link")],
  },
  {
    key: "ideas",
    who: "member",
    path: "/ideas",
    marks: [(p) => p.getByRole("link", { name: "Propose an idea" }).or(p.getByRole("button", { name: "Propose an idea" })).first(), tid("ideas-deadline")],
  },
  {
    key: "event",
    who: "member",
    path: (page) => eventFrom(page, "/", /Board Game|Ice Skating|View and claim/),
    marks: [(p) => p.locator("main h1").first(), tid("open-slots"), (p) => p.getByRole("navigation", { name: "Event", exact: true }).getByRole("link", { name: /Description/ })],
  },
  {
    key: "volunteer",
    who: "member",
    path: "/volunteer",
    marks: [text("Open until"), text("Top choice")],
  },
  {
    key: "duties",
    who: "member",
    path: "/volunteer/duties",
    from: link("ESN events"),
    marks: [button("Help"), link("Trips & big events")],
  },
  {
    key: "team",
    who: "oc",
    path: cafe,
    vw: 1184,
    from: (p) => p.locator("main h1").first(),
    marks: [tid("roster"), tid("event-status-list")],
  },
  {
    key: "description",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Photo Walk/)}/description`,
    from: (p) => p.locator("main h1").first(),
    marks: [tid("stage-bar"), tid("description-status")],
  },
  {
    key: "attendance",
    who: "oc",
    path: async (page) => `${await cafe(page)}/attendance`,
    // The address under the QR code is this computer's.
    before: (p) => p.getByText(/^https?:\/\/\S+\/event\//).first().evaluate((el) => (el.style.visibility = "hidden")),
    marks: [text("Attendance QR code"), link("Sign in on this device")],
  },
  {
    key: "handin",
    who: "oc",
    path: async (page) => `${await cafe(page)}/hand-in`,
    from: (p) => p.locator("main h1").first(),
    marks: [button("Photos"), button("Receipts"), button("Report")],
  },
  {
    key: "drop-out",
    who: "helper",
    // Not one that is on already: nobody can drop out of that.
    path: (page) => eventFrom(page, "/me", /Photo Walk/),
    before: (p) => p.getByRole("button", { name: "Drop out" }).first().click(),
    from: heading("Team"),
    marks: [(p) => p.getByRole("button", { name: /^Drop out/ }).first(), (p) => p.getByPlaceholder("Reason (optional)").first()],
  },
  {
    key: "expenses",
    who: "helper",
    path: "/me/reimbursements",
    marks: [text("Expense not for an event"), heading("Payout details"), text("Paper receipt received")],
  },
  {
    key: "sugar",
    who: "member",
    path: "/sugar",
    vw: 1184,
    before: (p) => p.getByRole("link", { name: "Thank someone" }).first().click(),
    marks: [tid("compose-message"), text("Public on board"), tid("signature-signed")],
  },
  {
    key: "feedback",
    who: "member",
    path: "/",
    width: 640,
    before: (p) => p.getByTestId("app-feedback-button").click(),
    marks: [tid("app-feedback-kind-idea"), tid("app-feedback-message")],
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
    const vw = shot.vw ?? 840;
    const vp = { width: vw, height: 900 };
    const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, reducedMotion: "reduce" });
    sessions[shot.who] ??= await sessionFor(PEOPLE[shot.who]);
    await context.addCookies(sessionCookies(sessions[shot.who], base));
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    // Fresh demo data: the first-start steps come first, once per person.
    await page.goto(base, { waitUntil: "networkidle" });
    if (new URL(page.url()).pathname === "/welcome") {
      const start = page.getByTestId("start-app");
      const skip = page.getByTestId("onboarding-skip");
      if (await skip.isVisible()) await skip.click();
      await start.click();
      await page.waitForURL((u) => u.pathname !== "/welcome");
    }
    const path = typeof shot.path === "function" ? await shot.path(page) : shot.path;
    await page.goto(base + path, { waitUntil: "networkidle" });
    if (shot.before) await shot.before(page);
    // No toasts, no Next.js dev badge, no caret in the pictures.
    await page.addStyleTag({ content: "nextjs-portal,[data-nextjs-toast],[data-sonner-toaster]{display:none!important}nav[aria-label=Tabs]{visibility:hidden!important}*{caret-color:transparent!important}" });
    await page.waitForTimeout(600);

    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    const boxes = [];
    for (const [i, locate] of shot.marks.entries()) {
      const b = await boxOf(page, locate);
      if (!b) throw new Error(`${shot.key}: nothing found for step ${i + 1}`);
      boxes.push(b);
    }
    // The cut: around all markers, inside the page.
    const width = Math.min(shot.width ?? vw, vw);
    const height = Math.round(width * RATIO);
    const [x1, y1] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
    const [x2, y2] = [Math.max(...boxes.map((b) => b.x + b.w)), Math.max(...boxes.map((b) => b.y + b.h))];
    if (y2 - y1 > height || x2 - x1 > width) console.warn(`  ${shot.key}: the markers don't fit in one picture (${Math.round(x2 - x1)}×${Math.round(y2 - y1)} in ${width}×${height})`);
    // Never through the app's header: with all of it, or without.
    const within = (v, max, snap = 0) => (v < snap ? 0 : Math.max(0, Math.min(Math.round(v), max)));
    const left = within((x1 + x2 - width) / 2, vw - width);
    const start = shot.from && (await boxOf(page, shot.from));
    const top = within(start ? start.y - (shot.above ?? 32) : Math.min((y1 + y2 - height) / 2, y1 - 24), full - height, HEADER);
    if (y2 > top + height) console.warn(`  ${shot.key}: a marker is below the picture`);
    const pct = (v, of) => Math.round((v / of) * 1000) / 10;
    const marks = boxes.map((b) => ({ x: pct(b.x - left, width), y: pct(b.y - top, height), w: pct(b.w, width), h: pct(Math.min(b.h, top + height - b.y), height) }));
    await page.evaluate(() => window.scrollTo(0, 0));
    const png = await page.screenshot({ fullPage: true, clip: { x: left, y: top, width, height } });
    const file = `${shot.key}.webp`;
    const img = sharp(png).resize({ width: Math.min(width * 2, 1600) }).webp({ quality: 78 });
    const meta = await img.toFile(join(OUT, file));
    // A half-size copy for phones (srcset); the pictures are served as files, behind the sign-in like every member page.
    const small = `${shot.key}-sm.webp`;
    await sharp(png).resize({ width: Math.round(meta.width / 2) }).webp({ quality: 78 }).toFile(join(OUT, small));
    result[shot.key] = { src: `/academy/${file}`, srcSm: `/academy/${small}`, width: meta.width, height: meta.height, marks };
    console.log(`${shot.key}: ${meta.width}×${meta.height}, ${marks.length} markers`);
    await context.close();
  }
  await browser.close();
  // Pictures nobody shows any more go.
  const kept = new Set(Object.values(result).flatMap((r) => [r.src, r.srcSm]));
  for (const f of readdirSync(OUT)) if (f.endsWith(".webp") && !kept.has(`/academy/${f}`)) rmSync(join(OUT, f));
  writeFileSync(JSON_OUT, JSON.stringify(result, null, 2) + "\n");
}

await main();
