// Office hours and Stammtisch duties (round 2026-12-19): members put
// themselves down as OC or helper instead of HR asking around each time.
// A newbie helps, never leads. And a newbie becomes a member with
// MEMBERSHIP_RULE in a semester. The database holds the same numbers
// (private.membership_rule()) and enforces them; this mirrors it for the
// pages. Pure (tests/unit/duties.test.ts).

/** Newbie → member, per semester: ESN events as OC or helper, and office hour or Stammtisch duties. */
export const MEMBERSHIP_RULE = { events: 5, duties: 1 } as const;

/** Members drop a duty up to this long before it starts; later, they find a replacement or tell HR. */
export const DUTY_DROP_HOURS = 48;

export type DutyKind = "office_hour" | "stammtisch";

export interface DutySlot {
  id: string;
  kind: DutyKind;
  title: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  helpersNeeded: number;
  oc: Array<{ id: string; name: string }>;
  helpers: Array<{ id: string; name: string }>;
}

export interface MyMembership {
  events: number;
  duties: number;
  eventsNeeded: number;
  dutiesNeeded: number;
  newbie: boolean;
}

/** What a viewer can do with a duty: take it as OC or helper, drop it, or nothing. */
export function dutyActions(slot: DutySlot, me: string, newbie: boolean, now: number): { takeOc: boolean; takeHelper: boolean; drop: boolean; mine: "oc" | "helper" | null; tooLateToDrop: boolean } {
  const mine = slot.oc.some((p) => p.id === me) ? "oc" : slot.helpers.some((p) => p.id === me) ? "helper" : null;
  const started = Date.parse(slot.startsAt) <= now;
  const tooLateToDrop = Date.parse(slot.startsAt) - now < DUTY_DROP_HOURS * 3_600_000;
  return {
    takeOc: !started && !mine && !newbie && slot.oc.length === 0,
    takeHelper: !started && !mine && slot.helpers.length < Math.max(slot.helpersNeeded, 1),
    drop: !started && !!mine && !tooLateToDrop,
    mine,
    tooLateToDrop: !!mine && tooLateToDrop && !started,
  };
}

/** Still open on a duty: an OC, helpers. */
export function dutyGaps(slot: DutySlot): { oc: boolean; helpers: number } {
  return { oc: slot.oc.length === 0, helpers: Math.max(0, Math.max(slot.helpersNeeded, 1) - slot.helpers.length) };
}

/** "3 of 5 events · 0 of 1 duty" and whether it is met. */
export function membershipProgress(m: Pick<MyMembership, "events" | "duties" | "eventsNeeded" | "dutiesNeeded">): { met: boolean; eventsLeft: number; dutiesLeft: number; text: string } {
  const eventsLeft = Math.max(0, m.eventsNeeded - m.events);
  const dutiesLeft = Math.max(0, m.dutiesNeeded - m.duties);
  return {
    met: eventsLeft === 0 && dutiesLeft === 0,
    eventsLeft,
    dutiesLeft,
    text: `${Math.min(m.events, m.eventsNeeded)} of ${m.eventsNeeded} events · ${Math.min(m.duties, m.dutiesNeeded)} of ${m.dutiesNeeded} office hour or Stammtisch ${m.dutiesNeeded === 1 ? "duty" : "duties"}`,
  };
}
