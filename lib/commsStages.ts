// The Comms page by stage (brief 2026-10-29, C; round 2026-11-03): one track per event,
//   Description To write → In review → pretix page → Event happened → Report
// (round 2026-12-19: the advertising schedule is gone, so no "Advertised";
// round 2026-12-20: no "In the Chat space" either – the approved description
// goes there by itself, so the stage only repeated "In review" being done),
// the current stage with Comms' action, marks (late, missed), the filter it
// falls under and whether it needs Comms. "Publish" is the description in
// the Chat space; ESN Activities is the executive board's and has its own tab. Pure (tests/unit/month.test.ts).
import type { StepView } from "@/components/status";

export type StageId = "write" | "review" | "pretix" | "happened" | "report";

export const STAGES: Array<{ id: StageId; label: string }> = [
  { id: "write", label: "To write" },
  { id: "review", label: "In review" },
  { id: "pretix", label: "pretix page" },
  { id: "happened", label: "Event happened" },
  { id: "report", label: "Report" },
];

export type FilterId = "needs" | "write" | "review" | "pretix" | "waiting" | "report" | "done" | "all";

export const FILTERS: Array<{ id: Exclude<FilterId, "all" | "needs">; label: string }> = [
  { id: "write", label: "To write" },
  { id: "review", label: "In review" },
  { id: "pretix", label: "pretix to set up" },
  { id: "waiting", label: "Waiting for the event" },
  { id: "report", label: "Report missing" },
  { id: "done", label: "Done" },
];

export interface StageInput {
  /** Description status ("missing" when none). */
  description: string;
  startsAt: string;
  now: number;
  late: boolean;
  missed: boolean;
  reportIn: boolean;
  /** The pretix page is up (its link is on the event). */
  pretix: boolean;
}

export interface StageView {
  steps: StepView[];
  /** null: everything done (the report is in). */
  current: StageId | null;
  /** 1-based position of the current stage ("3 of 5"); 5 when done. */
  position: number;
  filter: Exclude<FilterId, "all" | "needs">;
  /** Comms has something to do: review, pretix, or chase a late description. */
  needsComms: boolean;
  marks: Array<"late" | "missed">;
}

const IN = ["submitted", "approved", "published"];
const APPROVED = ["approved", "published"];

export function eventStage(i: StageInput): StageView {
  const started = Date.parse(i.startsAt) <= i.now;
  const approved = APPROVED.includes(i.description);
  let current: StageId | null;
  if (!started && !approved) current = i.description === "submitted" ? "review" : "write";
  else if (!started && !i.pretix) current = "pretix";
  else if (!started) current = "happened";
  else if (!i.reportIn) current = "report";
  else current = null;

  // Stages behind the current one are done – except a description never
  // published (missed): those stay open, the row is marked.
  const reached: Record<StageId, boolean> = {
    write: IN.includes(i.description),
    review: approved,
    pretix: i.pretix,
    happened: started,
    report: i.reportIn,
  };
  const steps: StepView[] = STAGES.map((s) => ({ label: s.label, state: s.id === current ? "current" : reached[s.id] ? "done" : "todo" }));
  const position = current ? STAGES.findIndex((s) => s.id === current) + 1 : STAGES.length;

  const filter: StageView["filter"] =
    current === "write" ? "write" : current === "review" ? "review" : current === "pretix" ? "pretix" : current === "happened" ? "waiting" : current === "report" ? "report" : "done";
  const marks: StageView["marks"] = [];
  if (i.late && current === "write") marks.push("late");
  if (i.missed) marks.push("missed");
  const needsComms = current === "review" || current === "pretix" || (current === "write" && i.late);
  return { steps, current, position, filter, needsComms, marks };
}

/** "In review 2 · pretix to set up 1 · …": counts per filter, plus "Needs Comms". */
export function stageCounts(views: StageView[]): Record<FilterId, number> {
  const counts = Object.fromEntries([...FILTERS.map((f) => [f.id, 0]), ["needs", 0], ["all", views.length]]) as Record<FilterId, number>;
  for (const v of views) {
    counts[v.filter]++;
    if (v.needsComms) counts.needs++;
  }
  return counts;
}

export function parseFilter(raw: string | string[] | undefined): FilterId {
  const s = Array.isArray(raw) ? raw[0] : raw;
  return s === "all" || FILTERS.some((f) => f.id === s) ? (s as FilterId) : "needs";
}
