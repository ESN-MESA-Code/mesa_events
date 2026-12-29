"use client";

// MESA Academy's state in this browser only (localStorage), like the
// orientation card on Home. No account data, no database: tutorial progress
// is not worth a schema change, and a member who switches device simply
// does it again.
//
// Kept apart from the mission texts (lib/academy/missions.ts) on purpose: the
// guide (components/academy/MissionBar.tsx) reads it on every app page,
// so it must stay small.
import type { Ask, MissionId } from "./types";

const KEY = "mesa-academy-v1";

/** One thing to do in the guide: a task with its question, or the part's own question (no text). */
export interface Step {
  /** Its progress id ("basecamp:read-home:figures"). */
  id: string;
  text?: string;
  href?: string;
  spot?: string;
  ask: Ask;
}

/** The part a member is doing, copied so the guide needs no mission texts. */
export interface Doing {
  /** 2 since 2026-12-29. Older ones may name parts that are gone, so they are dropped. */
  v: 2;
  mission: MissionId;
  /** "02" */
  number: string;
  part: string;
  /** The part's title. */
  title: string;
  steps: Step[];
  /** The step on screen; steps.length once all are done. */
  at: number;
  /** The mission's next part. */
  next?: { id: string; title: string };
  /** Folded to a small pill. */
  minimised?: boolean;
}

export interface AcademyState {
  /** Ids of tasks done ("basecamp:read-home:figures") and questions answered right ("basecamp:m1-inbox"). Ids of parts that are gone stay and count nothing. */
  done: string[];
  /** The last mission opened, for "Continue". */
  last?: MissionId;
  /** Shown in the guide while set. */
  doing?: Doing;
  /** Missions once finished stay finished, also when they change later. (Named after the badges there were until 2026-12-29.) */
  earned?: MissionId[];
}

export const EMPTY: AcademyState = { done: [] };

const listeners = new Set<() => void>();
let cache: { raw: string | null; state: AcademyState } = { raw: null, state: EMPTY };

const str = (x: unknown): x is string => typeof x === "string";

/** Parts that moved to another mission keep their ticks (2026-12-26: the idea went from Mission 05 to 02). */
const moved = (id: string) => id.replace(/^community:idea:/, "events:idea:");

function isAsk(x: unknown): x is Ask {
  if (!x || typeof x !== "object") return false;
  const a = x as Record<string, unknown>;
  if (!str(a.question)) return false;
  if (a.kind === "number") return typeof a.answer === "number" && str(a.unit) && str(a.right) && str(a.hint);
  return a.kind === "choice" && Array.isArray(a.choices) && a.choices.every((c) => c && str(c.text) && str(c.feedback)) && a.choices.some((c) => c.correct === true);
}

const isStep = (x: unknown): x is Step => {
  if (!x || typeof x !== "object") return false;
  const s = x as Record<string, unknown>;
  // Only links inside MESA.
  const link = s.href === undefined || (str(s.href) && /^\/(?!\/)/.test(s.href));
  return str(s.id) && (s.text === undefined || str(s.text)) && (s.spot === undefined || str(s.spot)) && link && isAsk(s.ask);
};

/** A stored "doing" only if every field is what the guide expects – anything else is dropped, never shown half. */
function parseDoing(x: unknown): Doing | undefined {
  if (!x || typeof x !== "object") return undefined;
  const d = x as Record<string, unknown>;
  if (d.v !== 2 || !str(d.mission) || !str(d.number) || !str(d.part) || !str(d.title)) return undefined;
  if (!Array.isArray(d.steps) || !d.steps.length || !d.steps.every(isStep)) return undefined;
  if (!Number.isInteger(d.at) || (d.at as number) < 0 || (d.at as number) > d.steps.length) return undefined;
  const n = d.next as Doing["next"];
  if (n !== undefined && !(n && str(n.id) && str(n.title))) return undefined;
  return x as Doing;
}

export function read(): AcademyState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage blocked: progress lives for this page only.
    return cache.state;
  }
  if (raw === cache.raw) return cache.state;
  let state = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.done))
      state = {
        done: [...new Set<string>(parsed.done.filter(str).map(moved))],
        last: parsed.last,
        doing: parseDoing(parsed.doing),
        earned: Array.isArray(parsed.earned) ? parsed.earned.filter(str) : undefined,
      };
  } catch {
    // Unreadable: start over.
  }
  cache = { raw, state };
  return state;
}

export function write(next: AcademyState) {
  const raw = JSON.stringify(next);
  cache = { raw, state: next };
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Not remembered beyond this page.
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}
