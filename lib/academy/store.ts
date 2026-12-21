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
  mission: MissionId;
  /** "02" */
  number: string;
  workflow: string;
  /** The part's title. */
  part: string;
  tasks: Array<{ id: string; text: string; href?: string }>;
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
}

export const EMPTY: AcademyState = { done: [] };
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: AcademyState } = { raw: null, state: EMPTY };

const str = (x: unknown): x is string => typeof x === "string";

/** A stored "doing" only if every field is what the bar expects – anything else is dropped, never shown half. */
function parseDoing(x: unknown): Doing | undefined {
  if (!x || typeof x !== "object") return undefined;
  const d = x as Record<string, unknown>;
  if (!str(d.mission) || !str(d.number) || !str(d.workflow) || !str(d.part) || !Array.isArray(d.tasks) || d.tasks.length === 0) return undefined;
  const tasks: Doing["tasks"] = [];
  for (const t of d.tasks) {
    if (!t || typeof t !== "object" || !str(t.id) || !str(t.text)) return undefined;
    // Only links inside MESA.
    tasks.push({ id: t.id, text: t.text, href: str(t.href) && t.href.startsWith("/") && !t.href.startsWith("//") ? t.href : undefined });
  }
  return { mission: d.mission as MissionId, number: d.number, workflow: d.workflow, part: d.part, tasks, safety: str(d.safety) ? d.safety : undefined };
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
      state = { done: parsed.done.filter(str), last: parsed.last, paths: Array.isArray(parsed.paths) ? parsed.paths.filter(str) : [], doing: parseDoing(parsed.doing) };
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
