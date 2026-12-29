"use client";

// The roster board's state, shared by its pieces (RosterBoard.tsx owns it).
import { createContext, useContext } from "react";
import type { BoardAssignment, BoardEvent, BoardPerson, Role, Standing } from "@/lib/rosterBoard";

export type DragData = { profileId: string; assignment?: BoardAssignment; fromId?: string };

export const ROLE_LABEL: Record<Role, string> = { oc: "OC", helper: "Helper" };

/** The slot someone is looked for. */
export interface Slot {
  eventId: string;
  role: Role;
}

export interface BoardState {
  cycleId: string;
  people: BoardPerson[];
  /** Members who did not answer the form and are on no event: found by searching. */
  others: BoardPerson[];
  events: BoardEvent[];
  byId: Map<string, BoardPerson>;
  /** Everybody's events that take place. */
  byPerson: Map<string, BoardEvent[]>;
  /** Their name as the board writes it: very long ones shortened. */
  shortOf: (id: string) => string;
  /** The events are filtered to the double-booked ones: each row says who and where. */
  explainClashes: boolean;
  editable: boolean;
  canMarkCrucial: boolean;
  /** The roster is confirmed: changes wait for Undo. */
  confirmed: boolean;

  /** The person whose events are shown; while dragging, the one dragged. */
  shown: BoardPerson | null;
  /** The person picked by a click: the slots take them. */
  picked: BoardPerson | null;
  pick: (id: string | null) => void;
  /** Picked to be moved off this event, not added to another. */
  moving: { assignment: BoardAssignment; fromId: string } | null;
  startMove: (a: BoardAssignment, from: BoardEvent) => void;
  standingOf: (ev: BoardEvent) => Standing | null;

  slot: Slot | null;
  openSlot: (s: Slot | null) => void;

  add: (profileId: string, ev: BoardEvent, role: Role) => void;
  move: (a: BoardAssignment, from: BoardEvent, to: BoardEvent, role: Role) => void;
  remove: (a: BoardAssignment, from: BoardEvent) => void;
  /** Takes back a change that still waits. */
  cancelChange: (id: number) => void;
  setCrucial: (ev: BoardEvent, nonCrucial: boolean) => void;
}

export const BoardContext = createContext<BoardState | null>(null);
export const useBoard = () => useContext(BoardContext)!;

/** The same focus ring on everything that can be pressed. */
export const RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The scroll target of an event's row. */
export const rowId = (eventId: string) => `event-${eventId}`;
