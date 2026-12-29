// The rules that keep MESA Academy short and true (docs/academy/README.md):
// every step works for every member, a part stays small, every link leads
// somewhere, and every label in **bold** is one the app really shows. When a
// button is renamed in the app, "names only what the app shows" fails here
// and says which text to change.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LANES, PHASES, SIDE_TRACKS, STEPS, phases, stepsIn } from "../../lib/academy/bigPicture";
import { GLOSSARY } from "../../lib/academy/glossary";
import { MISSIONS, missionItems } from "../../lib/academy/missions";
import { BIG_PICTURE, missionProgress, overall } from "../../lib/academy/progress";
import { LOOKUP } from "../../lib/academy/quickReference";
import shots from "../../lib/academy/shots.json";
import { ticketQuestion } from "../../lib/academy/ticket";
import { SPEC_RULES } from "../../lib/reimbursement";
import { YOUR_EVENT, YOUR_EVENT_QUESTIONS } from "../../lib/academy/yourEvent";

const APP = "app/(internal)/(app)";
const PARTS = MISSIONS.flatMap((m) => m.parts.map((p) => ({ m, p, key: `${m.id}#${p.id}` })));
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Every string in a piece of content. */
function strings(x: unknown): string[] {
  if (typeof x === "string") return [x];
  return x && typeof x === "object" ? Object.values(x).flatMap(strings) : [];
}

/** The app's own code, without the Academy. */
function source(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.name !== "academy" && f.name !== "staging")
    .map((f) => (f.isDirectory() ? source(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? readFileSync(join(dir, f.name), "utf8") : ""))
    .join("\n");
}

describe("the Academy's content", () => {
  it("names only what the app shows: every **bold** label is in the app's code", () => {
    const plain = (s: string) => s.replace(/&apos;|’/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
    // Comments don't count: they often remember a button's old name.
    const code = plain(
      ["app", "components", "lib"]
        .map(source)
        .join("\n")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, ""),
    );
    // As a text of its own – in quotes, between tags or on its own line – not somewhere inside a sentence.
    const shown = (label: string) => new RegExp(`["'\`>}] ?${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} ?["'\`<{]`).test(code);
    const labels = new Set(strings([MISSIONS, YOUR_EVENT, YOUR_EVENT_QUESTIONS, LOOKUP]).flatMap((s) => [...s.matchAll(/\*\*(.+?)\*\*/g)].map((x) => x[1])));
    expect(labels.size).toBeGreaterThan(30);
    expect([...labels].filter((l) => !shown(plain(l)))).toEqual([]);
  });

  it("asks nothing that needs an event, an open form or a free slot", () => {
    // Not /sugar/new: from another page it opens as a dialog, which covers the guide.
    // These pages open for every member, whatever they are on.
    const open = ["/", "/calendar", "/ideas", "/volunteer", "/volunteer/duties", "/me/reimbursements", "/sugar"];
    for (const { p, key } of PARTS) for (const t of p.tasks) if (t.href) expect(open, `${key} ${t.id}`).toContain(t.href);
    // My events and an event's team pages are for members who have one: yourEvent.ts.
    for (const { p, key } of PARTS) for (const t of p.tasks) expect(t.text, key).not.toMatch(/\b(your|my) (next )?events?\b/i);
  });

  it("stays short", () => {
    for (const { p, key } of PARTS) {
      expect(p.steps.length, key).toBeLessThanOrEqual(4);
      expect(p.tasks.length, key).toBeLessThanOrEqual(1);
      expect(words([p.purpose, ...p.steps].join(" ")), key).toBeLessThanOrEqual(80);
    }
    for (const m of MISSIONS) expect(m.parts.length, m.id).toBeLessThanOrEqual(5);
  });

  it("asks fair questions: one right answer, every answer explained, not always in the same place", () => {
    for (const { p, key } of PARTS) {
      expect(p.check.choices.filter((c) => c.correct), key).toHaveLength(1);
      for (const c of p.check.choices) expect(c.feedback.length, key).toBeGreaterThan(10);
    }
    expect(new Set(PARTS.map(({ p }) => p.check.choices.findIndex((c) => c.correct))).size).toBe(3);
    // Every task is a question too, never a mere tick. The calculator's is worked out from the rules.
    for (const { p, key } of PARTS)
      for (const t of p.tasks) {
        if (p.calculator) continue;
        if (t.ask?.kind !== "choice") throw new Error(`${key} ${t.id} has no question`);
        expect(t.ask.choices.some((c) => c.correct), key).toBe(true);
        for (const c of t.ask.choices) expect(c.feedback.length, key).toBeGreaterThan(10);
      }
  });

  it("works the calculator's answer out from the rules in force", () => {
    const rate = (bp: number) => SPEC_RULES.map((r) => (r.expense_kind === "ticket" ? { ...r, helper_rate_bp: bp, helper_cap_cents: null } : r));
    expect(ticketQuestion(SPEC_RULES)).toMatchObject({ kind: "number", answer: 7.25 });
    expect(ticketQuestion(rate(8000))).toMatchObject({ answer: 11.6 });
  });

  it("links only to pages and parts that exist", () => {
    const hrefs = [
      ...PARTS.flatMap(({ p }) => [...p.tasks.map((t) => t.href), p.forReal?.href]),
      ...MISSIONS.map((m) => m.note?.href),
      ...[...LANES, ...SIDE_TRACKS].map((t) => t.page?.href),
      ...LOOKUP.flatMap((g) => g.rows.map((r) => r.href)),
    ].filter((h) => h !== undefined);
    for (const h of hrefs) expect(existsSync(join(APP, h.split("#")[0], "page.tsx")), h).toBe(true);
    for (const s of STEPS) if (s.learn) expect(PARTS.map((x) => x.key), s.id).toContain(`${s.learn.mission}#${s.learn.part}`);
  });

  it("draws the whole month: every step has its place, every team and phase has steps, the days are the ones set", () => {
    const placed = LANES.flatMap((l) => PHASES.flatMap((p) => stepsIn(l.id, p.id)));
    expect(placed).toHaveLength(STEPS.length);
    for (const l of LANES) expect(STEPS.some((s) => s.lane === l.id), l.id).toBe(true);
    for (const p of PHASES) expect(STEPS.some((s) => s.phase === p.id), p.id).toBe(true);
    // No days in the texts: they would stay behind when the setting changes.
    for (const s of STEPS) expect(s.detail, s.id).not.toMatch(/\d/);
    expect(phases({ ideasDue: 1, formOpens: 2, formCloses: 11, descriptionsDue: 23 }).map((p) => p.when).slice(0, 4)).toEqual(["by the 1st", "2nd – 11th", "about the 13th", "by the 23rd"]);
  });

  it("has every picture it shows, and shows every picture it has", () => {
    const used = PARTS.flatMap(({ p }) => (p.shot ? [p.shot] : []));
    expect(used.sort()).toEqual(Object.keys(shots).sort());
    const files = Object.values(shots).flatMap((s) => [s.src, s.srcSm].map((f) => f.replace("/academy/", "")));
    expect(readdirSync("public/academy").sort()).toEqual(files.sort());
  });

  it("shows one picture in every part, always the same shape, and explains each of its markers in a step", () => {
    for (const { p, key } of PARTS) {
      expect(Boolean(p.shot), key).toBe(!p.calculator);
      if (!p.shot) continue;
      const s = shots[p.shot];
      expect(s.width / s.height, key).toBeCloseTo(1.6, 2);
      expect(s.marks.length, key).toBeGreaterThanOrEqual(2);
      expect(s.marks.length, key).toBeLessThanOrEqual(p.steps.length);
      // Every marker is inside the picture.
      for (const m of s.marks) expect(m.x >= 0 && m.y >= 0 && m.x + m.w <= 100.5 && m.y + m.h <= 100.5 && m.h > 0, `${key} ${JSON.stringify(m)}`).toBe(true);
    }
  });

  it("keeps the glossary in order", () => {
    const terms = GLOSSARY.map((g) => g.term);
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, "en")));
  });
});

describe("the Academy's progress", () => {
  const [basecamp] = MISSIONS;

  it("finishes a mission with every task and question", () => {
    const items = missionItems(basecamp);
    expect(new Set(MISSIONS.flatMap(missionItems)).size).toBe(MISSIONS.flatMap(missionItems).length);
    expect(missionProgress({ done: items.slice(1) }, basecamp).complete).toBe(false);
    expect(missionProgress({ done: items }, basecamp).complete).toBe(true);
  });

  it("keeps missions finished that changed since, and ignores ticks of parts that are gone", () => {
    const old = { done: ["teamwork:playbook:playbook-tab", "basecamp:bonus"], earned: MISSIONS.map((m) => m.id) };
    expect(overall(old).ready).toBe(true);
    expect(missionProgress({ done: old.done }, basecamp).itemsDone).toBe(0);
  });

  it("starts with the big picture, but sends nobody back to it", () => {
    expect(overall({ done: [] }).bigPictureFirst).toBe(true);
    expect(overall({ done: [BIG_PICTURE] }).bigPictureFirst).toBe(false);
    expect(overall({ done: [], earned: ["basecamp"] }).bigPictureFirst).toBe(false);
  });

  it("continues where the member was, else with the first open mission", () => {
    expect(overall({ done: [] }).current?.id).toBe("basecamp");
    expect(overall({ done: [], last: "money" }).current?.id).toBe("basecamp");
    expect(overall({ done: ["money:m4-photo"], last: "money" }).current?.id).toBe("money");
    expect(overall({ done: [], last: "money", earned: ["money"] }).current?.id).toBe("basecamp");
  });
});
