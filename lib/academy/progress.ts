"use client";

// MESA Academy's progress: in this browser only (localStorage), like the
// orientation card on Home. No account data, no database: tutorial progress
// is not worth a schema change, and a member who switches device simply
// ticks again. Every page reads it through useAcademyProgress().
import { useCallback, useSyncExternalStore } from "react";
import { MISSIONS, XP, missionItems } from "./missions";
import type { Mission, MissionId } from "./types";

const KEY = "mesa-academy-v1";

export interface AcademyState {
  /** Ids of ticked tasks ("basecamp:read-home:figures"), checks answered right ("basecamp:m1-inbox"), bonuses ("basecamp:bonus"). */
  done: string[];
  /** The last mission opened, for "Continue". */
  last?: MissionId;
  /** Paths opened under Choose your path. */
  paths?: string[];
}

const EMPTY: AcademyState = { done: [] };
const listeners = new Set<() => void>();
let cache: { raw: string | null; state: AcademyState } = { raw: null, state: EMPTY };

function read(): AcademyState {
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
    if (parsed && Array.isArray(parsed.done)) state = { done: parsed.done.filter((x: unknown) => typeof x === "string"), last: parsed.last, paths: Array.isArray(parsed.paths) ? parsed.paths : [] };
  } catch {
    // Unreadable: start over.
  }
  cache = { raw, state };
  return state;
}

function write(next: AcademyState) {
  const raw = JSON.stringify(next);
  cache = { raw, state: next };
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Not remembered beyond this page.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export interface MissionProgress {
  tasksDone: number;
  tasksTotal: number;
  checksDone: number;
  checksTotal: number;
  bonus: boolean;
  xp: number;
  /** Every check answered right and every task ticked. */
  complete: boolean;
  /** Anything done at all. */
  started: boolean;
}

export function missionProgress(state: AcademyState, m: Mission): MissionProgress {
  const done = new Set(state.done);
  const { tasks, checks } = missionItems(m);
  const tasksDone = tasks.filter((t) => done.has(t)).length;
  const checksDone = checks.filter((c) => done.has(c)).length;
  const bonus = done.has(`${m.id}:bonus`);
  return {
    tasksDone,
    tasksTotal: tasks.length,
    checksDone,
    checksTotal: checks.length,
    bonus,
    xp: tasksDone * XP.task + checksDone * XP.check + (bonus ? XP.bonus : 0),
    complete: tasksDone === tasks.length && checksDone === checks.length,
    started: tasksDone + checksDone > 0 || bonus,
  };
}

export function overall(state: AcademyState) {
  const per = MISSIONS.map((m) => ({ mission: m, ...missionProgress(state, m) }));
  const completed = per.filter((p) => p.complete).length;
  const items = per.reduce((n, p) => n + p.tasksTotal + p.checksTotal, 0);
  const itemsDone = per.reduce((n, p) => n + p.tasksDone + p.checksDone, 0);
  return { per, completed, xp: per.reduce((n, p) => n + p.xp, 0), percent: Math.round((itemsDone / items) * 100), ready: completed === MISSIONS.length };
}

export function useAcademyProgress() {
  // The server renders the empty state; the browser's progress follows on hydration.
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  const set = useCallback((id: string, on: boolean) => {
    const cur = read();
    const has = cur.done.includes(id);
    if (on === has) return;
    write({ ...cur, done: on ? [...cur.done, id] : cur.done.filter((x) => x !== id) });
  }, []);
  const visit = useCallback((mission: MissionId) => {
    const cur = read();
    if (cur.last !== mission) write({ ...cur, last: mission });
  }, []);
  const visitPath = useCallback((path: string) => {
    const cur = read();
    if (!cur.paths?.includes(path)) write({ ...cur, paths: [...(cur.paths ?? []), path] });
  }, []);
  const reset = useCallback(() => write(EMPTY), []);
  return { state, set, visit, visitPath, reset, has: (id: string) => state.done.includes(id) };
}
