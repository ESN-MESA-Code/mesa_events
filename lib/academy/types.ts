// MESA Academy (docs/academy/README.md): the shapes of its content. The
// content itself is in lib/academy/missions.ts, yourEvent.ts, quickReference.ts and bigPicture.ts –
// one source for the Academy's pages, the mission cards and the workshop.
import type shots from "./shots.json";

export type ShotKey = keyof typeof shots;

export type MissionId = "basecamp" | "events" | "teamwork" | "money" | "community";

export interface Choice {
  text: string;
  correct?: boolean;
  /** Shown after picking it: why it is right or wrong. */
  feedback: string;
}

export interface Check {
  id: string;
  question: string;
  choices: Choice[];
}

/** Something to look at in MESA. Every member can do it: no event, open form or free slot needed. */
export interface Task {
  id: string;
  text: string;
  /** The page in MESA; without one, the task is done from the mission's page. */
  href?: string;
  /** What the guide asks about it. For the calculator, the page works the question out from the rules in force (lib/academy/ticket.ts). */
  ask?: Ask;
  /** CSS selector of what "Show me" highlights. */
  spot?: string;
}

/**
 * A question in the guide. In a task's choices every answer that can be true
 * for a member ("Yes" / "Not right now") is `correct`.
 */
export type Ask =
  | { kind: "choice"; question: string; choices: Choice[] }
  | { kind: "number"; question: string; unit: string; answer: number; right: string; hint: string };

export interface Part {
  id: string;
  title: string;
  /** Why it matters, in one or two sentences. */
  purpose: string;
  /** How it works: at most four short steps, first the ones the picture points at, in its order. */
  steps: string[];
  /** The part's one picture. Only a part with the calculator has none. */
  shot?: ShotKey;
  /** The receipt calculator (runs MESA's own rules, saves nothing). */
  calculator?: boolean;
  tasks: Task[];
  /** A real step, for whoever wants to take it now. Never counts for the mission. */
  forReal?: { text: string; href: string };
  /** What is normal to see, or good to know. */
  note?: string;
  /** Every part ends with one question. */
  check: Check;
}

export interface Mission {
  id: MissionId;
  number: string;
  title: string;
  /** What you know afterwards, in one sentence. */
  objective: string;
  /** Self-guided, minutes. */
  minutes: number;
  emoji: string;
  /** Said before the parts, when something needs saying. */
  note?: { text: string; href: string; link: string };
  parts: Part[];
  troubleshooting: Array<{ q: string; a: string }>;
}

export interface GlossaryEntry {
  term: string;
  text: string;
  /** Where it lives in MESA. */
  where?: string;
}
