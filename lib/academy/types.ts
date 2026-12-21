// MESA Academy (docs/academy/README.md): the shapes of its content. The
// content itself is in lib/academy/missions.ts, paths.ts and workshop.ts –
// one source for the Academy pages, the mission cards, the workshop kit and
// the Quick Reference Guide.
import type shots from "./shots.json";

export type ShotKey = keyof typeof shots;

export type MissionId = "basecamp" | "events" | "teamwork" | "money" | "community";

/** A practice studio in the Academy: a form that runs MESA's own code and saves nothing. */
export type StudioId = "description" | "idea" | "receipt" | "sugar";

/**
 * How a practice task touches MESA:
 * explore – read-only in the real app; real – a real action a member would
 * do anyway (with its undo); studio – in the Academy, nothing is saved.
 */
export type PracticeMode = "explore" | "real" | "studio";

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

export interface Task {
  id: string;
  text: string;
  /** A tap-through link in MESA. */
  href?: string;
  /** The mission bar's question for this task (lib/academy/guide.ts). */
  ask?: Ask;
  /** Good to know – shown once the task is done. */
  tell?: string;
  /** CSS selector of what "Show me" highlights on the page. */
  spot?: string;
  /** Where it is on a phone, when "Show me" can't point there (the header's navigation is behind Menu). */
  phone?: string;
}

/** A question in the mission bar: answered by choosing, by a number it checks, or in words it then compares. */
export type Ask =
  | { kind: "choice"; question: string; choices: Array<{ text: string; correct?: boolean; feedback: string }> }
  | { kind: "number"; question: string; answer: number; unit?: string; right: string; hint: string }
  | { kind: "text"; question: string; placeholder?: string; reveal: string };

export interface Workflow {
  id: string;
  title: string;
  /** A – what it is for and when you need it. */
  purpose: string;
  /** B – how it works: short steps, optionally with an annotated screenshot. */
  steps: string[];
  shot?: ShotKey;
  /** A second picture, e.g. the phone layout. */
  shotAlt?: ShotKey;
  /** Its caption; default “The same on a phone”. */
  shotAltCaption?: string;
  /** C – a realistic scenario and the tasks to do. */
  practice: {
    mode: PracticeMode;
    scenario: string;
    tasks: Task[];
    studio?: StudioId;
    /** What not to do while practising, and how to undo a real action. */
    safety?: string;
  };
  /** D – what happens afterwards and where to find the result. */
  result: string;
  /** E – a short check (the mission's checks are elsewhere; this one is optional). */
  check?: Check;
  /** Good to know, shown as a tip. */
  tip?: string;
  /** Where a phone differs from a laptop (the tab bar, Menu), when it matters for this part. */
  phone?: string;
}

export interface Mission {
  id: MissionId;
  number: string;
  title: string;
  tagline: string;
  objective: string;
  /** Self-guided, minutes. */
  minutes: number;
  /** `meaning`: what earning it says about you, in one sentence. */
  badge: { name: string; emoji: string; meaning: string };
  briefing: string;
  /** "By the end you can …" */
  goals: string[];
  /** Short concept cards: what you need to know first. */
  concepts: Array<{ term: string; text: string }>;
  workflows: Workflow[];
  checks: Check[];
  troubleshooting: Array<{ q: string; a: string }>;
  bonus: { title: string; text: string; href?: string };
  accomplished: string;
  /** The workshop's mission card (phone and print). */
  card: { actions: string[]; bonus: string };
}

export interface GlossaryEntry {
  term: string;
  text: string;
  /** Where it lives in MESA. */
  where?: string;
}

/**
 * A short real-life situation (lib/academy/scenarios.ts): a member decides
 * what to do, and hears at once why – practice in the Academy only, nothing
 * in MESA is touched.
 */
interface ScenarioBase {
  id: string;
  mission: MissionId;
  /** "Joining an event" */
  title: string;
  /** The situation, in the second person. */
  situation: string;
  question: string;
  /** Why it matters in real life – shown once solved. */
  why: string;
  /** The mission part that explains it (a workflow id): linked from every wrong answer. */
  learn: string;
}

export type Scenario = ScenarioBase &
  (
    | { kind: "choice"; choices: Choice[] }
    /** Put in order: `items` is the right order; shown shuffled. */
    | { kind: "order"; items: string[]; hint: string }
    /** Match each left to a right (rights may repeat). */
    | { kind: "match"; pairs: Array<{ left: string; right: string }>; hint: string }
    /** Tap the right numbered area of a real screenshot: `answer` is its marker; `feedback` per wrong marker. */
    | { kind: "hotspot"; shot: ShotKey; answer: number; right: string; feedback: Record<number, string> }
  );
