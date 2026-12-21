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
      { label: "Navigation: your own pages first – Home, My events, Expenses, Volunteer, Ideas, Calendar, Sugar", locate: (p) => p.locator("header nav").first() },
      { label: "Your figures: to-dos, open volunteer slots, your upcoming events", locate: tid("home-stats") },
      { label: "Your priorities: what needs you, most urgent first", locate: tid("home-needs-you") },
      { label: "Help wanted: open slots anyone can claim", locate: heading("Help wanted") },
      { label: "Feedback: tell IT what is hard to find or broken", locate: button("Feedback") },
    ],
  },
  {
    key: "home-mobile",
    who: "member",
    path: "/",
    viewport: "mobile",
    clip: { from: "top", height: 844 },
    marks: [
      { label: "Your figures and priorities come first on a phone", locate: tid("home-stats") },
      { label: "Tab bar: Home, My events, Calendar, Sugar – Menu opens every page", locate: (p) => p.locator("nav").filter({ hasText: "Menu" }).last() },
    ],
  },
  {
    key: "my-events",
    who: "member",
    path: "/me",
    clip: { from: "main", height: 760 },
    marks: [
      { label: "Today and Coming up: every event and duty where you are OC or helper", locate: text("Coming up") },
      { label: "Your role and the event's time", locate: text("· Helper") },
      { label: "The next step for you, in one line", locate: text("Help at the event") },
    ],
  },
  {
    key: "calendar",
    who: "member",
    path: "/calendar",
    clip: { from: "main", height: 720 },
    marks: [
      { label: "Filter: everything, ESN events, internal, or only yours", locate: (p) => p.getByRole("link", { name: "Mine", exact: true }).or(p.getByRole("button", { name: "Mine", exact: true })).first() },
      { label: "Month grid or a list", locate: (p) => p.getByRole("link", { name: "List", exact: true }).or(p.getByRole("button", { name: "List", exact: true })).first() },
      { label: "Subscribe: your personal calendar feed for Google Calendar or your phone", locate: button("Subscribe") },
    ],
  },
  {
    key: "event-open-slot",
    who: "member",
    path: async (page) => eventFrom(page, "/", /Board Game|Ice Skating|View and claim/),
    clip: { from: "main", height: 470 },
    marks: [
      { label: "Date, place, price and status of the event", locate: (p) => p.locator("main h1").first() },
      { label: "Open slots: claim the OC or a helper slot – it asks you to confirm first", locate: button("Claim a helper slot") },
      { label: "Team: who is OC and who helps", locate: (p) => p.getByRole("heading", { name: "Team" }).or(p.getByText("Team", { exact: true })).first() },
    ],
  },
  {
    key: "event-oc",
    who: "oc",
    path: async (page) => eventFrom(page, "/me", /Language Café/),
    clip: { from: "main", height: 600 },
    marks: [
      { label: "The event's tabs: Overview, Description, Playbook, Attendance, Cash, Hand-in, Feedback", locate: (p) => p.getByRole("link", { name: "Hand-in", exact: true }).first() },
      { label: "Team and the event's Google Chat space", locate: link("Chat space") },
      { label: "Status: before, on the day, after – each step links to where it is done", locate: text("BEFORE") },
    ],
  },
  {
    key: "volunteer",
    who: "member",
    path: "/volunteer",
    clip: { from: "main", height: 900 },
    marks: [
      { label: "Three kinds of volunteering: the month's form, office hours & Stammtisch, trips & big events", locate: (p) => p.getByRole("link", { name: "Office hours & Stammtisch" }).first() },
      { label: "The month and its deadline", locate: text("Open until") },
      { label: "For each event: how keen you are to be OC or helper", locate: text("Top choice") },
    ],
  },
  {
    key: "duties",
    who: "member",
    path: "/volunteer/duties",
    clip: { from: "main", height: 700 },
    marks: [
      { label: "Office hours and Stammtisch: no form – put yourself down directly", locate: text("Put yourself down") },
      { label: "Help: take an open slot. Full: nothing to take", locate: button("Help") },
    ],
  },
  {
    key: "expenses",
    who: "oc",
    path: "/me/reimbursements",
    clip: { from: "main", height: 960 },
    marks: [
      { label: "Open, Your turn, Paid back: where your money is", locate: text("Your turn") },
      { label: "Each claim: what, how much MESA pays back, and the next step", locate: text("Hand the paper receipt to Finance") },
      { label: "Expense not for an event: things MESA needs outside an event", locate: text("Expense not for an event") },
    ],
  },
  {
    key: "hand-in-receipts",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/hand-in`,
    before: async (page) => {
      await page.getByRole("button", { name: /^Receipts/ }).first().click();
      await page.getByText("Amount paid").first().waitFor();
    },
    clip: { from: (p) => p.getByRole("button", { name: /^Receipts/ }).first(), height: 640, above: 24 },
    marks: [
      { label: "Receipts fold on the event's Hand-in tab", locate: (p) => p.getByRole("button", { name: /^Receipts/ }).first() },
      { label: "Kind of expense, amount, shop, date – MESA suggests what it pays back", locate: text("Amount paid") },
      { label: "Register receipt – then hand the paper receipt to Finance", locate: button("Register receipt") },
    ],
  },
  {
    key: "attendance",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/attendance`,
    clip: { from: "main", height: 880 },
    marks: [
      { label: "Attendance tab: participants sign in from the QR code", locate: (p) => p.getByRole("link", { name: /Attendance/ }).first() },
      { label: "QR code – and Sign in on this device for people without a phone", locate: text("Attendance QR code") },
      { label: "Live: how many signed in so far", locate: text("Sign-ins") },
    ],
  },
  {
    key: "cash",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/cash`,
    clip: { from: "main", height: 700 },
    marks: [
      { label: "Cash tab: only when the team sells something on the day", locate: (p) => p.getByRole("link", { name: /Cash/ }).first() },
      { label: "Start count → running → end count → signed off by the OC → checked by Finance", locate: text("Start count") },
    ],
  },
  {
    key: "handin",
    who: "oc",
    path: async (page) => `${await eventFrom(page, "/me", /Language Café/)}/hand-in`,
    clip: { from: "main", height: 760 },
    marks: [
      { label: "Hand-in tab: opens on the event's day", locate: (p) => p.getByRole("link", { name: /Hand-in/ }).first() },
      { label: "Every step and where it stands: attendance, photos, report, receipts", locate: tid("handin-steps") },
    ],
  },
  {
    // Kwame is OC of the demo's next Board Game Night; its last run left a playbook (lib/staging/playbooks.ts).
    key: "playbook",
    who: "helper",
    path: async (page) => `${await eventFrom(page, "/me", /Board Game/)}/playbook`,
    // The sticky save bar would sit mid-picture in a full-page shot.
    before: async (page) => page.addStyleTag({ content: "[data-testid=playbook-save]{position:static!important}" }),
    clip: { from: "main", height: 1100 },
    marks: [
      { label: "Playbook tab: what earlier runs left for the next team", locate: (p) => p.getByRole("link", { name: /Playbook/ }).first() },
      { label: "Lessons from the last run: do this next time, what went wrong and well", locate: tid("last-run") },
      { label: "Take over the lists: the last run's prep work and materials become yours", locate: button("Take over the lists") },
    ],
  },
  {
    key: "ideas",
    who: "member",
    path: "/ideas",
    clip: { from: "main", height: 900 },
    marks: [
      { label: "Propose an idea – and the date ideas for next month are due", locate: text("Propose an idea") },
      { label: "Your ideas and where they stand", locate: text("Your ideas") },
      { label: "Get inspired: previous events to borrow from", locate: text("Get inspired") },
    ],
  },
  {
    key: "sugar",
    who: "oc",
    path: "/sugar",
    clip: { from: "main", height: 800 },
    marks: [
      { label: "Thank someone: write a sugar note", locate: link("Thank someone") },
      { label: "Your board: public notes, and private ones only you see", locate: text("Private · only you") },
    ],
  },
  {
    key: "sugar-new",
    who: "member",
    path: "/sugar/new",
    clip: { from: "main", height: 900 },
    marks: [
      { label: "To: a member or a whole team", locate: (p) => p.getByText(/^To$/i).first() },
      { label: "Your message, and a drawing if you like", locate: tid("compose-message") },
      { label: "Public or private, signed or anonymous – the text below says who sees it", locate: text("Public on board") },
    ],
  },
  {
    key: "finance-todo",
    who: "finance",
    path: "/team/finance",
    clip: { from: "main", height: 640 },
    marks: [{ label: "Finance's to-do list: budgets, claims with the paper receipt in, cash boxes", locate: text("claims to check") }],
  },
  {
    key: "comms",
    who: "comms",
    path: "/team/comms",
    clip: { from: "main", height: 760 },
    marks: [{ label: "Every event of the month by stage, from description to report", locate: text("Needs Comms") }],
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
  const result = { ...existing };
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
