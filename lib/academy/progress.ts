"use client";

// MESA Academy's progress, counted per mission. Stored in this browser only
// (lib/academy/store.ts). Every Academy page reads it through useAcademyProgress().
import { useCallback, useSyncExternalStore } from "react";
import { MISSIONS, XP, missionItems } from "./missions";
import type { Mission, MissionId } from "./types";

import { EMPTY, read, subscribe, write, type AcademyState, type Doing } from "./store";

export type { AcademyState, Doing };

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
  /** Start a part's tasks in MESA: the mission bar (components/academy/MissionBar.tsx) follows. */
  const start = useCallback((doing: Doing) => write({ ...read(), doing }), []);
  const reset = useCallback(() => write(EMPTY), []);
  return { state, set, visit, visitPath, start, reset, has: (id: string) => state.done.includes(id) };
}
