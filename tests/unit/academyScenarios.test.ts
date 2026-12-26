// MESA Academy round 2026-12-21: the scenarios are fair and point at real
// mission parts; badges earned before the scenarios existed stay earned; the
// first-30-days steps link to pages that exist.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCENARIOS, scenarioKey } from "../../lib/academy/scenarios";
import { MISSIONS, maxXp, missionItems, missionSections } from "../../lib/academy/missions";
import { earnedBadges, missionProgress, overall } from "../../lib/academy/progress";
import { FIRST_30 } from "../../lib/academy/first30";
import shots from "../../lib/academy/shots.json";

describe("scenarios", () => {
  it("cover every mission and the six situations of the brief", () => {
    for (const m of MISSIONS) expect(SCENARIOS.some((s) => s.mission === m.id), m.id).toBe(true);
    expect(new Set(SCENARIOS.map((s) => s.kind))).toEqual(new Set(["choice", "order", "match", "hotspot"]));
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  it("link every answer back to a real part of their mission", () => {
    for (const s of SCENARIOS) {
      const m = MISSIONS.find((x) => x.id === s.mission)!;
      expect(m.workflows.map((w) => w.id), s.id).toContain(s.learn);
      expect(s.why.length, s.id).toBeGreaterThan(20);
    }
  });

  it("are fair: one right choice, every wrong one explained", () => {
    for (const s of SCENARIOS) {
      if (s.kind === "choice") {
        expect(s.choices.filter((c) => c.correct), s.id).toHaveLength(1);
        for (const c of s.choices) expect(c.feedback.length).toBeGreaterThan(5);
      }
      if (s.kind === "order") expect(s.items.length).toBeGreaterThanOrEqual(3);
      if (s.kind === "match") expect(new Set(s.pairs.map((p) => p.left)).size).toBe(s.pairs.length);
      if (s.kind === "hotspot") {
        const marks = shots[s.shot].marks.map((m) => m.n);
        expect(marks, s.id).toContain(s.answer);
        for (const n of marks.filter((n) => n !== s.answer)) expect(s.feedback[n], `${s.id} marker ${n}`).toBeTruthy();
      }
    }
  });

  it("count for their mission, its XP and its navigation", () => {
    const m = MISSIONS.find((x) => x.id === "teamwork")!;
    const ids = SCENARIOS.filter((s) => s.mission === "teamwork").map(scenarioKey);
    expect(missionItems(m).scenarios).toEqual(ids);
    expect(missionSections(m).find((s) => s.id === "scenarios")!.items).toEqual(ids);
    expect(maxXp(m)).toBeGreaterThan(ids.length * 20);
  });
});

describe("progress saved before the scenarios", () => {
  const basecamp = MISSIONS[0];
  const { tasks, checks, scenarios } = missionItems(basecamp);
  const old = { done: [...tasks, ...checks] };

  it("keeps the badge earned back then", () => {
    expect(earnedBadges(old)).toEqual(["basecamp"]);
    const p = missionProgress(old, basecamp);
    expect(p.complete).toBe(true);
    expect(p.allDone).toBe(false);
    expect(overall(old).completed).toBe(1);
  });

  it("new progress needs the scenarios too – and stored badges stay", () => {
    expect(missionProgress({ done: [...tasks, ...checks], earned: [] }, basecamp).complete).toBe(false);
    expect(missionProgress({ done: [...tasks, ...checks, ...scenarios], earned: [] }, basecamp).complete).toBe(true);
    expect(missionProgress({ done: [], earned: ["basecamp"] }, basecamp).complete).toBe(true);
  });

  it("estimates the minutes left", () => {
    expect(overall({ done: [] }).minutesLeft).toBe(MISSIONS.reduce((n, m) => n + m.minutes, 0));
    expect(missionProgress({ done: [...tasks, ...checks, ...scenarios] }, basecamp).minutesLeft).toBe(0);
  });
});

describe("your first 30 days", () => {
  it("links only to pages that exist", () => {
    const app = "app/(internal)/(app)";
    for (const s of FIRST_30.flatMap((x) => x.steps)) {
      if (!s.href) continue;
      const path = s.href === "/" ? `${app}/page.tsx` : `${app}${s.href}/page.tsx`;
      const mission = s.href.match(/^\/academy\/([a-z]+)$/)?.[1];
      const ok = existsSync(path) || (mission && MISSIONS.some((m) => m.id === mission)) || (s.href.startsWith("/academy/paths/") && existsSync(`${app}/academy/paths/[path]/page.tsx`));
      expect(ok, s.href).toBeTruthy();
    }
  });
});

describe("role paths", () => {
  it("link to the mission parts instead of repeating them – and every link exists", async () => {
    const { PATHS } = await import("../../lib/academy/paths");
    const recaps = PATHS.flatMap((p) => p.topics.flatMap((t) => t.recap ?? []));
    expect(recaps.length).toBeGreaterThan(5);
    for (const r of recaps) expect(MISSIONS.find((m) => m.id === r.mission)?.workflows.map((w) => w.id), `${r.mission}#${r.part}`).toContain(r.part);
  });
});

describe("the order of an event's life", () => {
  it("runs from the idea to the thank-you", () => {
    const parts = MISSIONS.flatMap((m) => m.workflows.map((w) => `${m.id}#${w.id}`));
    const life = ["events#idea", "events#browse", "events#form", "events#claim", "teamwork#description", "teamwork#event-day", "teamwork#hand-in", "money#register", "money#follow", "community#sugar", "community#feedback"];
    expect(life.map((p) => parts.indexOf(p))).toEqual(life.map((p) => parts.indexOf(p)).sort((a, b) => a - b));
    for (const p of life) expect(parts, p).toContain(p);
  });

  it("the big picture links to parts that exist", async () => {
    const { LIFECYCLE } = await import("../../lib/academy/bigPicture");
    for (const s of LIFECYCLE) if (s.learn?.part) expect(MISSIONS.find((m) => m.id === s.learn!.mission)?.workflows.map((w) => w.id), s.id).toContain(s.learn.part);
  });

  it("a badge from before the new parts stays", () => {
    const events = MISSIONS.find((m) => m.id === "events")!;
    const { tasks, checks } = missionItems(events);
    expect(earnedBadges({ done: [...tasks, ...checks].filter((id) => !id.startsWith("events:idea:")) })).toEqual(["events"]);
  });
});
