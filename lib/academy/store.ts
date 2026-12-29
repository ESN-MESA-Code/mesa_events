"use client";

// MESA Academy's state in this browser only (localStorage), like the
// orientation card on Home. No account data, no database: tutorial progress
// is not worth a schema change, and a member who switches device simply
// ticks again.
//
// Kept apart from the mission texts (lib/academy/missions.ts) on purpose: the
// mission bar (components/academy/MissionBar.tsx) reads it on every app page,
// so it must stay small.
import type { MissionId } from "./types";

const KEY = "mesa-academy-v1";

/** The part whose tasks the member is doing in MESA, copied so the mission bar needs no mission texts. */
export interface Doing {
  /** 2 since 2026-12-29. Older ones may name parts that are gone, so they are dropped. */
  v: 2;
  mission: MissionId;
  /** "02" */
  number: string;
  part: string;
  /** The part's title. */
  title: string;
  tasks: Array<{ id: string; text: string }>;
}

export interface AcademyState {
  /** Ids of ticked tasks ("basecamp:read-home:figures") and questions answered right ("basecamp:m1-inbox"). Ids of parts that are gone stay and count nothing. */
  done: string[];
  /** The last mission opened, for "Continue". */
  last?: MissionId;
  /** Shown in the mission bar while set. */
  doing?: Doing;
  /** Badges once earned stay earned, also when a mission changes later. */
  earned?: MissionId[];
}

export const EMPTY: AcademyState = { done: [] };

const listeners = new Set<() => void>();
let cache: { raw: string | null; state: AcademyState } = { raw: null, state: EMPTY };

const str = (x: unknown): x is string => typeof x === "string";

/** Parts that moved to another mission keep their ticks (2026-12-26: the idea went from Mission 05 to 02). */
const moved = (id: string) => id.replace(/^community:idea:/, "events:idea:");

/** A stored "doing" only if every field is what the bar expects – anything else is dropped, never shown half. */
function parseDoing(x: unknown): Doing | undefined {
  if (!x || typeof x !== "object") return undefined;
  const d = x as Record<string, unknown>;
  if (d.v !== 2 || !str(d.mission) || !str(d.number) || !str(d.part) || !str(d.title) || !Array.isArray(d.tasks) || !d.tasks.length) return undefined;
  if (!d.tasks.every((t) => t && typeof t === "object" && str(t.id) && str(t.text))) return undefined;
  return { v: 2, mission: d.mission as MissionId, number: d.number, part: d.part, title: d.title, tasks: d.tasks.map(({ id, text }) => ({ id, text })) };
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
