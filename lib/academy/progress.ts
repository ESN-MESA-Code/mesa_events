"use client";

// MESA Academy's progress, counted per mission. Stored in this browser only
// (lib/academy/store.ts). Every Academy page reads it through useAcademyProgress().
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { MISSIONS, missionItems, partItems } from "./missions";
import { EMPTY, read, subscribe, write, type AcademyState, type Doing } from "./store";
import type { Mission, MissionId } from "./types";

export interface MissionProgress {
  itemsDone: number;
  itemsTotal: number;
  /** Everything ticked and answered right now. */
  allDone: boolean;
  /** The badge is earned. It stays earned when the mission changes later. */
  complete: boolean;
  started: boolean;
}

export function missionProgress(state: AcademyState, m: Mission): MissionProgress {
  const done = new Set(state.done);
  const items = missionItems(m);
  const itemsDone = items.filter((i) => done.has(i)).length;
  const allDone = itemsDone === items.length;
  return { itemsDone, itemsTotal: items.length, allDone, complete: allDone || !!state.earned?.includes(m.id), started: itemsDone > 0 };
}

/** The first part of a mission with something still to do. */
export function nextPart(state: AcademyState, m: Mission) {
  const done = new Set(state.done);
  return m.parts.find((p) => partItems(m, p.id).some((id) => !done.has(id)));
}

/** Kept among the ticks once the big picture was opened. It belongs to no mission. */
export const BIG_PICTURE = "big-picture";

export function overall(state: AcademyState) {
  const per = MISSIONS.map((m) => ({ mission: m, ...missionProgress(state, m) }));
  const completed = per.filter((p) => p.complete).length;
  const last = per.find((p) => p.mission.id === state.last);
  const anyStarted = per.some((p) => p.started || p.complete);
  return {
    per,
    completed,
    bigPictureSeen: state.done.includes(BIG_PICTURE),
    /** A new member starts with the big picture; whoever is in the missions already isn't sent back. */
    bigPictureFirst: !anyStarted && !state.done.includes(BIG_PICTURE),
    ready: completed === MISSIONS.length,
    anyStarted,
    /** Continue the mission the member is in the middle of, else the first unfinished one. Just opening one doesn't count. */
    current: (last?.started && !last.complete ? last : per.find((p) => !p.complete))?.mission,
  };
}

/** The badges now earned, added to the ones kept. */
function withEarned(next: AcademyState): AcademyState {
  const kept = next.earned ?? [];
  const now = MISSIONS.filter((m) => !kept.includes(m.id) && missionProgress(next, m).allDone).map((m) => m.id);
  return next.earned && !now.length ? next : { ...next, earned: [...kept, ...now] };
}

export function useAcademyProgress() {
  // The server renders the empty state; the browser's progress follows on hydration.
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  // Ticks made in the mission bar can earn a badge too: store it, so it stays.
  useEffect(() => {
    const cur = read();
    const next = withEarned(cur);
    if (next !== cur && cur.done.length) write(next);
  }, [state]);
  const set = useCallback((id: string, on: boolean) => {
    const cur = read();
    if (on === cur.done.includes(id)) return;
    write(withEarned({ ...cur, done: on ? [...cur.done, id] : cur.done.filter((x) => x !== id) }));
  }, []);
  const visit = useCallback((mission: MissionId) => {
    const cur = read();
    if (cur.last !== mission) write({ ...cur, last: mission });
  }, []);
  /** Open a part's task in MESA: the mission bar (components/academy/MissionBar.tsx) comes along. */
  const start = useCallback((doing: Doing) => write({ ...read(), doing }), []);
  const reset = useCallback(() => write(EMPTY), []);
  return { state, set, visit, start, reset, has: (id: string) => state.done.includes(id) };
}
