"use client";

// MESA Academy's progress, counted per mission. Stored in this browser only
// (lib/academy/store.ts). Every Academy page reads it through useAcademyProgress().
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { MISSIONS, XP, missionItems, missionSections } from "./missions";
import type { Mission, MissionId } from "./types";

import { EMPTY, read, subscribe, write, type AcademyState, type Doing } from "./store";

export type { AcademyState, Doing };

export interface MissionProgress {
  tasksDone: number;
  tasksTotal: number;
  checksDone: number;
  checksTotal: number;
  scenariosDone: number;
  scenariosTotal: number;
  /** Everything that counts, together. */
  itemsDone: number;
  itemsTotal: number;
  bonus: boolean;
  xp: number;
  /** The badge is earned: everything done once (it stays earned when the mission later grows). */
  complete: boolean;
  /** Every task, check and scenario done right now. */
  allDone: boolean;
  /** Anything done at all. */
  started: boolean;
  /** About how many minutes are left, by the share of items still open. */
  minutesLeft: number;
}

/** Parts added after badges were stored (2026-12-26). */
const ADDED_SINCE = ["events:idea:", "teamwork:description"];

/**
 * The badges earned. Progress saved before badges were stored (before the
 * scenarios came, 2026-12-21) has none: there a mission counts as earned if
 * its tasks and checks were all done – what earned the badge back then – so
 * nobody loses a badge to the new scenarios – nor to the parts added since.
 */
export function earnedBadges(state: AcademyState): MissionId[] {
  if (state.earned) return state.earned;
  const done = new Set(state.done);
  return MISSIONS.filter((m) => {
    const { tasks, checks } = missionItems(m);
    return [...tasks, ...checks].filter((id) => !ADDED_SINCE.some((a) => id.startsWith(a))).every((id) => done.has(id));
  }).map((m) => m.id);
}

export function missionProgress(state: AcademyState, m: Mission): MissionProgress {
  const done = new Set(state.done);
  const { tasks, checks, scenarios } = missionItems(m);
  const count = (ids: string[]) => ids.filter((t) => done.has(t)).length;
  const tasksDone = count(tasks);
  const checksDone = count(checks);
  const scenariosDone = count(scenarios);
  const bonus = done.has(`${m.id}:bonus`);
  const itemsTotal = tasks.length + checks.length + scenarios.length;
  const itemsDone = tasksDone + checksDone + scenariosDone;
  const allDone = itemsDone === itemsTotal;
  return {
    tasksDone,
    tasksTotal: tasks.length,
    checksDone,
    checksTotal: checks.length,
    scenariosDone,
    scenariosTotal: scenarios.length,
    itemsDone,
    itemsTotal,
    bonus,
    xp: tasksDone * XP.task + checksDone * XP.check + scenariosDone * XP.scenario + (bonus ? XP.bonus : 0),
    complete: allDone || earnedBadges(state).includes(m.id),
    allDone,
    started: itemsDone > 0 || bonus,
    minutesLeft: allDone ? 0 : Math.max(1, Math.round(m.minutes * (1 - itemsDone / itemsTotal))),
  };
}

/** The first section of a mission with something still to do, for "Next:". */
export function nextSection(state: AcademyState, m: Mission) {
  const done = new Set(state.done);
  return missionSections(m).find((s) => s.items.some((id) => !done.has(id)));
}

export function overall(state: AcademyState) {
  const per = MISSIONS.map((m) => ({ mission: m, ...missionProgress(state, m) }));
  const completed = per.filter((p) => p.complete).length;
  const items = per.reduce((n, p) => n + p.itemsTotal, 0);
  const itemsDone = per.reduce((n, p) => n + p.itemsDone, 0);
  const firstOpen = per.find((p) => !p.complete);
  const last = per.find((p) => p.mission.id === state.last);
  // Continue where the member was, unless that one is finished: then the first unfinished one.
  const current = last && !last.complete ? last : firstOpen;
  return {
    per,
    completed,
    xp: per.reduce((n, p) => n + p.xp, 0),
    percent: Math.round((itemsDone / items) * 100),
    ready: completed === MISSIONS.length,
    anyStarted: per.some((p) => p.started),
    /** The mission to continue (none when all five are earned). */
    current,
    /** Minutes left over the unfinished missions. */
    minutesLeft: per.filter((p) => !p.complete).reduce((n, p) => n + p.minutesLeft, 0),
  };
}

/** The badges now earned, added to the ones kept (or derived from older progress). */
function withEarned(next: AcademyState): AcademyState {
  const kept = earnedBadges(next);
  const now = MISSIONS.filter((m) => missionProgress({ ...next, earned: kept }, m).allDone).map((m) => m.id);
  const earned = [...kept, ...now.filter((id) => !kept.includes(id))];
  return next.earned && earned.length === next.earned.length ? next : { ...next, earned };
}

export function useAcademyProgress() {
  // The server renders the empty state; the browser's progress follows on hydration.
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  // Store the badges once (older progress, or ticks made in the mission bar), so they stay earned.
  useEffect(() => {
    const cur = read();
    const next = withEarned(cur);
    if (next !== cur && (cur.done.length > 0 || cur.earned)) write(next);
  }, [state]);
  const set = useCallback((id: string, on: boolean) => {
    const cur = read();
    const has = cur.done.includes(id);
    if (on === has) return;
    write(withEarned({ ...cur, done: on ? [...cur.done, id] : cur.done.filter((x) => x !== id) }));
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
