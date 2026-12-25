"use client";

// MESA Academy's state in this browser only (localStorage), like the
// orientation card on Home. No account data, no database: tutorial progress
// is not worth a schema change, and a member who switches device simply
// ticks again.
//
// Kept apart from the mission texts (lib/academy/missions.ts) on purpose: the
// mission bar (components/academy/MissionBar.tsx) reads it on every app page,
// so it must stay small.
import type { Ask, MissionId } from "./types";

const KEY = "mesa-academy-v1";

/** The part whose tasks the member is doing in MESA, copied so the mission bar needs no mission texts. */
export interface Doing {
  mission: MissionId;
  /** "02" */
  number: string;
  workflow: string;
  /** The part's title. */
  part: string;
  /** What the part is for – the bar's first card. */
  intro?: string;
  /** What happens next – the bar's last card. */
  outro?: string;
  /** The intro has been read. */
  introSeen?: boolean;
  /** Folded to a small pill; the member opens it again when ready. */
  minimised?: boolean;
  /** How many tasks were already ticked when the part was started (the bar says so once). */
  doneBefore?: number;
  tasks: Array<{ id: string; text: string; href?: string; ask?: Ask; tell?: string; spot?: string; phone?: string }>;
  safety?: string;
}

export interface AcademyState {
  /** Ids of ticked tasks ("basecamp:read-home:figures"), checks answered right ("basecamp:m1-inbox"), bonuses ("basecamp:bonus"). */
  done: string[];
  /** The last mission opened, for "Continue". */
  last?: MissionId;
  /** Paths opened under Choose your path. */
  paths?: string[];
  /** Shown in the mission bar while set. */
  doing?: Doing;
  /**
   * Badges once earned stay earned, even when a mission later grows (the
   * scenarios, 2026-12-21). Missing in progress saved before then: derived
   * from it on first read (lib/academy/progress.ts, earnedBadges).
   */
  earned?: MissionId[];
}

export const EMPTY: AcademyState = { done: [] };
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: AcademyState } = { raw: null, state: EMPTY };

const str = (x: unknown): x is string => typeof x === "string";

/**
 * Parts that moved to another mission keep their ticks (2026-12-26: proposing
 * an idea went from Mission 05 to 02, the order of an event's life).
 */
const MOVED = [["community:idea:", "events:idea:"]] as const;
const moved = (id: string) => MOVED.reduce((x, [from, to]) => (x.startsWith(from) ? to + x.slice(from.length) : x), id);

const optStr = (x: unknown) => (str(x) ? x : undefined);

function parseAsk(x: unknown): Ask | undefined | null {
  if (x === undefined) return undefined;
  if (!x || typeof x !== "object") return null;
  const a = x as Record<string, unknown>;
  if (!str(a.question)) return null;
  if (a.kind === "text" && str(a.reveal)) return { kind: "text", question: a.question, reveal: a.reveal, placeholder: optStr(a.placeholder) };
  if (a.kind === "number" && typeof a.answer === "number" && str(a.right) && str(a.hint)) return { kind: "number", question: a.question, answer: a.answer, unit: optStr(a.unit), right: a.right, hint: a.hint };
  if (a.kind === "choice" && Array.isArray(a.choices) && a.choices.length > 1) {
    const choices = a.choices.map((c) => (c && typeof c === "object" && str(c.text) && str(c.feedback) ? { text: c.text, feedback: c.feedback, correct: c.correct === true || undefined } : null));
    if (choices.every((c) => c) && choices.some((c) => c!.correct)) return { kind: "choice", question: a.question, choices: choices as Array<{ text: string; feedback: string; correct?: boolean }> };
  }
  return null;
}

/** A stored "doing" only if every field is what the bar expects – anything else is dropped, never shown half. */
function parseDoing(x: unknown): Doing | undefined {
  if (!x || typeof x !== "object") return undefined;
  const d = x as Record<string, unknown>;
  if (!str(d.mission) || !str(d.number) || !str(d.workflow) || !str(d.part) || !Array.isArray(d.tasks) || d.tasks.length === 0) return undefined;
  const tasks: Doing["tasks"] = [];
  for (const t of d.tasks) {
    if (!t || typeof t !== "object" || !str(t.id) || !str(t.text)) return undefined;
    const ask = parseAsk(t.ask);
    if (ask === null) return undefined;
    // Only links inside MESA.
    tasks.push({ id: t.id, text: t.text, href: str(t.href) && t.href.startsWith("/") && !t.href.startsWith("//") ? t.href : undefined, ask, tell: optStr(t.tell), spot: optStr(t.spot), phone: optStr(t.phone) });
  }
  const from = moved(`${d.mission}:${d.workflow}:`).split(":")[0];
  return {
    mission: from as MissionId,
    number: from === d.mission ? d.number : "02",
    workflow: d.workflow,
    part: d.part,
    intro: optStr(d.intro),
    outro: optStr(d.outro),
    introSeen: d.introSeen === true,
    minimised: d.minimised === true || undefined,
    doneBefore: typeof d.doneBefore === "number" && d.doneBefore >= 0 ? d.doneBefore : undefined,
    tasks,
    safety: optStr(d.safety),
  };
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
        paths: Array.isArray(parsed.paths) ? parsed.paths.filter(str) : [],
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
