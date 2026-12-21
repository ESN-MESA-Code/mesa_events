// The mission guide's questions (lib/academy/guide.ts): each belongs to a real
// practice task, a choice question has exactly one right answer, and every
// answer explains itself.
import { describe, expect, it } from "vitest";
import { GUIDE, guided } from "../../lib/academy/guide";
import { MISSIONS } from "../../lib/academy/missions";

const tasks = MISSIONS.flatMap((m) => m.workflows.flatMap((w) => w.practice.tasks.map((t) => ({ key: `${m.id}:${w.id}:${t.id}`, m, w, t }))));

describe("the mission guide", () => {
  it("only guides tasks that exist", () => {
    const keys = new Set(tasks.map((t) => t.key));
    for (const key of Object.keys(GUIDE)) expect(keys, key).toContain(key);
  });

  it("has something to say for most tasks", () => {
    const covered = tasks.filter((t) => GUIDE[t.key]?.ask || GUIDE[t.key]?.tell).length;
    expect(covered / tasks.length).toBeGreaterThan(0.9);
  });

  it("asks fair questions", () => {
    for (const [key, g] of Object.entries(GUIDE)) {
      if (g.ask?.kind === "choice") {
        expect(g.ask.choices.filter((c) => c.correct), key).toHaveLength(1);
        expect(g.ask.choices.length, key).toBeGreaterThanOrEqual(3);
        for (const c of g.ask.choices) expect(c.feedback.length, key).toBeGreaterThan(5);
        // The right answer isn't always in the same place.
      }
      if (g.ask?.kind === "number") expect(Number.isFinite(g.ask.answer)).toBe(true);
    }
    const places = Object.values(GUIDE).flatMap((g) => (g.ask?.kind === "choice" ? [g.ask.choices.findIndex((c) => c.correct)] : []));
    expect(new Set(places).size).toBeGreaterThan(1);
  });

  it("keeps the task and adds the guide", () => {
    const t = tasks.find((x) => x.key === "money:rules:calc")!;
    expect(guided(t.m.id, t.w.id, t.t)).toMatchObject({ id: "calc", ask: { kind: "number", answer: 7.25 } });
  });
});
