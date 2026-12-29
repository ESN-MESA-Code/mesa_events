// Operation MESA's presentation (lib/academy/presentation.ts): 40 minutes,
// every mission in order, next/back through the big picture's phases, and
// facilitator steps only for the teams the demo sign-in offers.
import { describe, expect, it } from "vitest";
import { PHASES } from "../../lib/academy/bigPicture";
import { MISSIONS } from "../../lib/academy/missions";
import { WORKSHOP_MINUTES } from "../../lib/academy/workshop";
import { CASES, STAGES, TOTAL_MINUTES, caseAt, move, stageAt } from "../../lib/academy/presentation";
import { PERSONAS } from "../../lib/staging/people";

describe("Operation MESA presentation", () => {
  it("takes 40 minutes – the kit's schedule is the same script", () => {
    expect(TOTAL_MINUTES).toBe(40);
    expect(WORKSHOP_MINUTES).toBe(TOTAL_MINUTES);
  });

  it("has the five missions in order, each with tasks, after the big picture", () => {
    const missions = STAGES.filter((s) => s.mission);
    expect([...new Set(missions.map((s) => s.mission))]).toEqual(MISSIONS.map((m) => m.id));
    for (const s of missions) expect(s.tasks.length).toBeGreaterThan(0);
    expect(STAGES.findIndex((s) => s.key === "flow")).toBeLessThan(STAGES.findIndex((s) => s.mission));
    expect(new Set(STAGES.map((s) => s.key)).size).toBe(STAGES.length);
  });

  it("steps through the big picture's phases, then on; stops at both ends", () => {
    const flow = STAGES.findIndex((s) => s.key === "flow");
    expect(move({ stage: flow - 1, step: 0 }, 1)).toEqual({ stage: flow, step: 0 });
    expect(move({ stage: flow, step: 0 }, 1)).toEqual({ stage: flow, step: 1 });
    expect(move({ stage: flow, step: PHASES.length - 1 }, 1)).toEqual({ stage: flow + 1, step: 0 });
    expect(move({ stage: flow + 1, step: 0 }, -1)).toEqual({ stage: flow, step: PHASES.length - 1 });
    expect(move({ stage: 0, step: 0 }, -1)).toBeNull();
    expect(move({ stage: STAGES.length - 1, step: 0 }, 1)).toBeNull();
    expect(stageAt(99).key).toBe("end");
  });

  it("ends the missions with the situations: each one, then its answer", () => {
    const at = STAGES.findIndex((s) => s.key === "cases");
    expect(STAGES[at - 1].mission).toBe("community");
    expect(STAGES[at + 1].key).toBe("debrief");
    expect(STAGES[at].steps).toBe(CASES.length * 2);
    expect(caseAt(0)).toMatchObject({ index: 0, case: CASES[0], answered: false });
    expect(caseAt(3)).toMatchObject({ index: 1, case: CASES[1], answered: true });
  });

  it("asks the facilitator to play only roles the demo sign-in offers", () => {
    const played = STAGES.filter((s) => s.play).map((s) => [s.key, s.play!.as]);
    expect(played).toEqual([
      ["m2", "Events team"],
      ["m3", "Events team"],
      ["day", "OC (organiser)"],
      ["m4", "Finance team"],
    ]);
    // The demo sign-in's labels (lib/staging/people.ts).
    const labels = PERSONAS.map((p) => p.label);
    for (const [, as] of played) expect(labels).toContain(as);
  });

  it("covers the event day and the hand-in: attendance, cash box, feedback, report", () => {
    const day = STAGES.find((s) => s.key === "day")!;
    const all = [...day.tasks, ...day.say, ...day.play!.steps].join(" ");
    for (const w of ["attendance", "cash box", "Feedback", "Report", "hand-in"]) expect(all.toLowerCase()).toContain(w.toLowerCase());
  });
});
