// What the roster page works out for the Events team, without React: who still
// is missing where, how a person stands to an event, who could take a slot,
// and what a change does to the board before the server has it.
// Pure (tests/unit/rosterBoard.test.ts).
import { timesOverlap } from "@/lib/allocation";
import { berlinDate } from "@/lib/dates";
import type { EventStatus } from "@/lib/labels";
import { blacklistAllows } from "@/lib/reliability";

export type Role = "oc" | "helper";

export interface BoardPerson {
  id: string;
  name: string;
  /** Per event: how they ranked OC and helper (1 = top choice … 5 = if needed). */
  wishes: Record<string, { oc: number | null; helper: number | null }>;
  /** From the volunteer form: at most this many events, and as OC; null = no limit. */
  maxEvents?: number | null;
  maxOc?: number | null;
  /** On the blacklist: the reason; null/absent = not on it. */
  blacklisted?: string | null;
}

export interface BoardAssignment {
  id: string;
  profileId: string;
  role: Role;
  source: string;
  /** They (or as a partner) brought the event's idea. */
  idea?: boolean;
  /** A change not saved yet (its id): the person is shown where they will be. */
  pending?: number;
}

export interface BoardEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  helpersNeeded: number;
  ocsNeeded: number;
  status: EventStatus;
  /** Over already: nobody is looked for any more. */
  past: boolean;
  /** The Events team's call: people on the blacklist may help on it. */
  nonCrucial: boolean;
  /** Oldest first: the order in which an OC makes room for another. */
  assignments: BoardAssignment[];
  /** People a change takes off the event, until it is saved. */
  leaving?: BoardAssignment[];
}

export type Change = { id: number } & (
  | { kind: "add"; profileId: string; eventId: string; role: Role }
  | { kind: "move"; assignmentId: string; profileId: string; fromId: string; eventId: string; role: Role }
  | { kind: "remove"; assignmentId: string; profileId: string; eventId: string }
);

/** Cancelled or dropped: takes nobody's time and needs nobody. */
export const isOff = (ev: BoardEvent) => ev.status === "cancelled" || ev.status === "dropped";

export function openSlots(ev: BoardEvent) {
  if (isOff(ev) || ev.past) return { oc: 0, helper: 0, total: 0, nobody: false };
  const ocs = ev.assignments.filter((a) => a.role === "oc").length;
  const oc = Math.max(0, ev.ocsNeeded - ocs);
  const helper = Math.max(0, ev.helpersNeeded - (ev.assignments.length - ocs));
  return { oc, helper, total: oc + helper, nobody: ev.assignments.length === 0 };
}

/** The OCs who become helpers when `profileId` becomes OC: the longest on it first (as makeRoomForOc in lib/actions/planning.ts). */
export function displacedOcs(ev: BoardEvent, profileId: string): BoardAssignment[] {
  const others = ev.assignments.filter((a) => a.role === "oc" && a.profileId !== profileId);
  return others.slice(0, Math.max(0, others.length + 1 - ev.ocsNeeded));
}

const mapEvent = (events: BoardEvent[], id: string, fn: (ev: BoardEvent) => BoardEvent) => events.map((ev) => (ev.id === id ? fn(ev) : ev));

/** The board as it will be with `c`. Applying a change the server already has changes nothing. */
export function applyChange(events: BoardEvent[], c: Change): BoardEvent[] {
  if (c.kind === "remove" || (c.kind === "move" && c.fromId !== c.eventId)) {
    const from = c.kind === "remove" ? c.eventId : c.fromId;
    events = mapEvent(events, from, (ev) => {
      const gone = ev.assignments.find((a) => a.id === c.assignmentId);
      if (!gone) return ev;
      return { ...ev, assignments: ev.assignments.filter((a) => a !== gone), leaving: [...(ev.leaving ?? []), { ...gone, pending: c.id }] };
    });
  }
  if (c.kind === "remove") return events;
  return mapEvent(events, c.eventId, (ev) => {
    const down = new Set(c.role === "oc" ? displacedOcs(ev, c.profileId).map((a) => a.id) : []);
    const mine = ev.assignments.find((a) => a.profileId === c.profileId);
    const rest = ev.assignments.map((a) => (down.has(a.id) ? { ...a, role: "helper" as const } : a.profileId === c.profileId ? { ...a, role: c.role, pending: c.id } : a));
    return { ...ev, assignments: mine ? rest : [...rest, { id: `pending-${c.id}`, profileId: c.profileId, role: c.role, source: "manual", pending: c.id }] };
  });
}

/** Everybody's events that take place. */
export function eventsByPerson(events: BoardEvent[]): Map<string, BoardEvent[]> {
  const out = new Map<string, BoardEvent[]>();
  for (const ev of events) if (!isOff(ev)) for (const a of ev.assignments) out.set(a.profileId, [...(out.get(a.profileId) ?? []), ev]);
  return out;
}

/** `mine` (someone's events) at the same time as `ev`, and those only on the same day. */
export function clashesWith(ev: BoardEvent, mine: BoardEvent[]) {
  const others = isOff(ev) ? [] : mine.filter((o) => o.id !== ev.id);
  const overlap = others.filter((o) => timesOverlap(o, ev));
  return { overlap, sameDay: others.filter((o) => !overlap.includes(o) && berlinDate(o.startsAt) === berlinDate(ev.startsAt)) };
}

/**
 * How someone stands to an event. "on": they are on it. "clash": they are on
 * another one at that time. "asked": they asked for it and could take it.
 * "other": they did not ask.
 */
export type Standing = "on" | "clash" | "asked" | "other";

export function standing(person: BoardPerson, ev: BoardEvent, mine: BoardEvent[]): Standing {
  if (ev.assignments.some((a) => a.profileId === person.id)) return "on";
  if (isOff(ev)) return "other";
  if (clashesWith(ev, mine).overlap.length) return "clash";
  return person.wishes[ev.id] ? "asked" : "other";
}

export type CandidateGroup = "asked" | "otherRole" | "notAsked" | "unavailable";

export interface Candidate {
  person: BoardPerson;
  group: CandidateGroup;
  /** Their rank for the role; null = did not ask for it. */
  rank: number | null;
  /** How many events they are on. */
  count: number;
  /** Why they are not an obvious choice. Only the blacklist rules them out (`refused`). */
  problem: { kind: "blacklist" } | { kind: "overlap"; events: BoardEvent[] } | { kind: "limit"; max: number; oc: boolean } | null;
  refused: boolean;
  sameDay: BoardEvent[];
}

/** Who could take a slot: who asked for the role (keenest first, then whoever has least), who asked for the other one, the rest, and last those for whom something speaks against it. */
export function candidates(ev: BoardEvent, role: Role, people: BoardPerson[], byPerson: Map<string, BoardEvent[]>): Candidate[] {
  const order: CandidateGroup[] = ["asked", "otherRole", "notAsked", "unavailable"];
  return people
    .filter((p) => !ev.assignments.some((a) => a.profileId === p.id))
    .map((person): Candidate => {
      const mine = byPerson.get(person.id) ?? [];
      const wish = person.wishes[ev.id];
      const rank = wish?.[role] ?? null;
      const { overlap, sameDay } = clashesWith(ev, mine);
      const asOc = mine.filter((o) => o.assignments.some((a) => a.profileId === person.id && a.role === "oc")).length;
      const refused = !!person.blacklisted && !blacklistAllows(role, ev.nonCrucial);
      const problem: Candidate["problem"] = refused
        ? { kind: "blacklist" }
        : overlap.length
          ? { kind: "overlap", events: overlap }
          : person.maxEvents && mine.length >= person.maxEvents
            ? { kind: "limit", max: person.maxEvents, oc: false }
            : role === "oc" && person.maxOc && asOc >= person.maxOc
              ? { kind: "limit", max: person.maxOc, oc: true }
              : null;
      return { person, rank, count: mine.length, sameDay, refused, problem, group: problem ? "unavailable" : rank ? "asked" : wish ? "otherRole" : "notAsked" };
    })
    .sort(
      (a, b) =>
        order.indexOf(a.group) - order.indexOf(b.group) ||
        Number(a.refused) - Number(b.refused) ||
        (a.rank ?? 9) - (b.rank ?? 9) ||
        a.count - b.count ||
        a.person.name.localeCompare(b.person.name)
    );
}

/** Everybody who is on two events at the same time, with each such pair; what is over does not count any more. */
export function doubleBookings(byPerson: Map<string, BoardEvent[]>): Array<{ profileId: string; events: [BoardEvent, BoardEvent] }> {
  const out: Array<{ profileId: string; events: [BoardEvent, BoardEvent] }> = [];
  for (const [profileId, mine] of byPerson)
    mine.forEach((a, i) => {
      if (!a.past) for (const b of clashesWith(a, mine.slice(i + 1)).overlap) if (!b.past) out.push({ profileId, events: [a, b] });
    });
  return out;
}

/** What confirming the roster as it is would mean: these events are dropped, these stay short of people, these people cannot be everywhere. */
export function rosterGaps(events: BoardEvent[], byPerson: Map<string, BoardEvent[]>) {
  // As confirm_allocation() has it: an event nobody is on is dropped, whenever it is.
  const dropped = events.filter((ev) => ev.status === "scheduled" && !ev.assignments.length);
  const short = events.filter((ev) => openSlots(ev).total > 0 && !dropped.includes(ev));
  const clashes = doubleBookings(byPerson);
  return { dropped, short, clashes, none: !dropped.length && !short.length && !clashes.length };
}

export type PoolFilter = "free" | "over" | "clash" | "oc";

/** On more events than they said they can do. */
export const isOver = (p: BoardPerson, count: number) => !!p.maxEvents && count > p.maxEvents;

/** The quick filters of the volunteers. "free": could take one more. */
export function poolFilter(filter: PoolFilter, p: BoardPerson, mine: BoardEvent[]): boolean {
  switch (filter) {
    case "free":
      return !p.blacklisted && (!p.maxEvents || mine.length < p.maxEvents);
    case "over":
      return isOver(p, mine.length);
    case "clash":
      return doubleBookings(new Map([[p.id, mine]])).length > 0;
    case "oc":
      return Object.values(p.wishes).some((w) => w.oc);
  }
}

/** Longer names than this are shortened on the board. */
const LONG_NAME = 32;
const PARTICLE = /^(d[aeiou]|de[lnrs]|dos|das|la|las|los|van|von|zu|zur|y|e|bin|bint|al|el|ter|ten)$/i;

/** "Francisco Javier de la Torre Mendoza" → "Francisco J. de la Torre Mendoza". Ordinary names stay as they are. */
export function shortName(name: string): string {
  if (name.length <= LONG_NAME) return name;
  const words = name.split(/\s+/);
  // Second given names first: the ones before the family name's particle, or the second of four and more words.
  const particle = words.findIndex((w) => PARTICLE.test(w));
  const given = particle > 1 ? particle : words.length > 3 ? 2 : 1;
  const shorter = words.map((w, i) => (i > 0 && i < given && w.length > 2 ? `${w[0]}.` : w)).join(" ");
  if (shorter.length <= LONG_NAME) return shorter;
  // Then the end, between two parts of the name if there is a place for it.
  const cut = shorter.slice(0, LONG_NAME - 1);
  const at = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("-"));
  return `${(at > words[0].length ? cut.slice(0, at) : cut).replace(/[\s.-]+$/, "")}…`;
}

/** The names on the board by id: long ones shortened, unless two would then read the same. */
export function boardNames(people: BoardPerson[]): Map<string, string> {
  const taken = new Map<string, number>();
  for (const p of people) taken.set(shortName(p.name), (taken.get(shortName(p.name)) ?? 0) + 1);
  return new Map(people.map((p) => [p.id, taken.get(shortName(p.name)) === 1 ? shortName(p.name) : p.name]));
}
