import { describe, expect, it } from "vitest";
import { applyChange, boardNames, candidates, displacedOcs, eventsByPerson, openSlots, poolFilter, rosterGaps, shortName, standing, type BoardEvent, type BoardPerson } from "@/lib/rosterBoard";

const event = (id: string, day: string, from: string, to: string, extra: Partial<BoardEvent> = {}): BoardEvent => ({
  id,
  title: id,
  startsAt: `2027-03-${day}T${from}:00Z`,
  endsAt: `2027-03-${day}T${to}:00Z`,
  ocsNeeded: 1,
  helpersNeeded: 2,
  status: "scheduled",
  past: false,
  nonCrucial: false,
  assignments: [],
  ...extra,
});
const on = (profileId: string, role: "oc" | "helper", event = "quiz") => ({ id: `${event}-${profileId}`, profileId, role, source: "auto" });
const person = (id: string, extra: Partial<BoardPerson> = {}): BoardPerson => ({ id, name: id, wishes: {}, ...extra });
const roles = (ev: BoardEvent) => Object.fromEntries(ev.assignments.map((a) => [a.profileId, a.role]));

describe("what an event misses", () => {
  it("counts open places per role", () => {
    expect(openSlots(event("quiz", "04", "18:00", "21:00", { assignments: [on("ana", "helper")] }))).toEqual({ oc: 1, helper: 1, total: 2, nobody: false });
    expect(openSlots(event("quiz", "04", "18:00", "21:00")).nobody).toBe(true);
  });
  it("looks for nobody once an event is over, cancelled or dropped", () => {
    for (const extra of [{ past: true }, { status: "cancelled" as const }, { status: "dropped" as const }]) expect(openSlots(event("quiz", "04", "18:00", "21:00", extra)).total).toBe(0);
  });
  it("does not count an OC too many as a helper", () => {
    expect(openSlots(event("quiz", "04", "18:00", "21:00", { assignments: [on("ana", "oc"), on("ben", "oc")] }))).toMatchObject({ oc: 0, helper: 2 });
  });
});

describe("changes shown before they are saved", () => {
  const quiz = event("quiz", "04", "18:00", "21:00", { assignments: [on("ana", "oc"), on("ben", "helper")] });
  const hike = event("hike", "06", "08:00", "17:00", { assignments: [on("cem", "helper", "hike")] });

  it("adds someone; a new OC makes the one before a helper, as the server does", () => {
    const [q] = applyChange([quiz, hike], { id: 1, kind: "add", profileId: "dea", eventId: "quiz", role: "oc" });
    expect(roles(q)).toEqual({ ana: "helper", ben: "helper", dea: "oc" });
    expect(displacedOcs(quiz, "dea").map((a) => a.profileId)).toEqual(["ana"]);
  });
  it("moves the OC longest on it when several are needed and all are there", () => {
    const two = { ...quiz, ocsNeeded: 2, assignments: [on("ana", "oc"), on("ben", "oc")] };
    expect(displacedOcs(two, "dea").map((a) => a.profileId)).toEqual(["ana"]);
    expect(displacedOcs({ ...two, ocsNeeded: 3 }, "dea")).toEqual([]);
  });
  it("moves and removes, and remembers who is leaving", () => {
    const [q, h] = applyChange([quiz, hike], { id: 2, kind: "move", assignmentId: "quiz-ben", profileId: "ben", fromId: "quiz", eventId: "hike", role: "oc" });
    expect(roles(q)).toEqual({ ana: "oc" });
    expect(q.leaving?.map((a) => a.profileId)).toEqual(["ben"]);
    expect(roles(h)).toEqual({ cem: "helper", ben: "oc" });
    const [gone] = applyChange([quiz], { id: 3, kind: "remove", assignmentId: "quiz-ana", profileId: "ana", eventId: "quiz" });
    expect(roles(gone)).toEqual({ ben: "helper" });
  });
  it("changes a role on the same event", () => {
    const [q] = applyChange([quiz], { id: 4, kind: "move", assignmentId: "quiz-ben", profileId: "ben", fromId: "quiz", eventId: "quiz", role: "oc" });
    expect(roles(q)).toEqual({ ana: "helper", ben: "oc" });
    expect(q.leaving).toBeUndefined();
  });
  it("changes nothing more when the server has it already", () => {
    const c = { id: 5, kind: "add", profileId: "dea", eventId: "quiz", role: "oc" } as const;
    const once = applyChange([quiz], c);
    expect(roles(applyChange(once, c)[0])).toEqual(roles(once[0]));
  });
});

describe("how someone stands to an event", () => {
  const trip = event("trip", "13", "06:30", "19:00", { assignments: [on("tom", "helper", "trip")] });
  const drive = event("drive", "13", "10:00", "14:00");
  const party = event("party", "13", "20:00", "23:00");
  const quiz = event("quiz", "16", "18:00", "21:00");
  const tom = person("tom", { wishes: { drive: { oc: null, helper: 1 }, party: { oc: null, helper: 2 } } });
  const mine = eventsByPerson([trip, drive, party, quiz]).get("tom")!;

  it("tells on, busy, asked and the rest apart", () => {
    expect([trip, drive, party, quiz].map((ev) => standing(tom, ev, mine))).toEqual(["on", "clash", "asked", "other"]);
  });
  it("does not hold a cancelled event against anybody", () => {
    expect(eventsByPerson([{ ...trip, status: "cancelled" }]).get("tom")).toBeUndefined();
  });
});

describe("who could take a slot", () => {
  const quiz = event("quiz", "04", "18:00", "21:00", { assignments: [on("ona", "oc")] });
  const film = event("film", "04", "19:00", "22:00", { assignments: [on("bea", "helper", "film")] });
  const hike = event("hike", "06", "08:00", "17:00", { assignments: [on("ada", "helper", "hike"), on("lou", "oc", "hike")] });
  const asked = (helper: number | null, oc: number | null = null) => ({ wishes: { quiz: { oc, helper } } });
  const people = [
    person("zoe"),
    person("ada", asked(1)),
    person("kai", asked(1)),
    person("ivy", asked(3)),
    person("max", asked(null, 1)),
    person("bea", asked(1)),
    person("lou", { ...asked(1), maxEvents: 1 }),
    person("bad", { ...asked(1), blacklisted: "No-shows" }),
    person("ona"),
  ];
  const by = eventsByPerson([quiz, film, hike]);

  it("puts the keenest with the least first and what speaks against someone last", () => {
    const list = candidates(quiz, "helper", people, by);
    expect(list.map((c) => [c.person.id, c.group])).toEqual([
      ["kai", "asked"],
      ["ada", "asked"],
      ["ivy", "asked"],
      ["max", "otherRole"],
      ["zoe", "notAsked"],
      ["bea", "unavailable"],
      ["lou", "unavailable"],
      ["bad", "unavailable"],
    ]);
    expect(list.map((c) => c.problem?.kind ?? null).slice(-3)).toEqual(["overlap", "limit", "blacklist"]);
    // Only the blacklist rules someone out; the rest is the Events team's call.
    expect(list.filter((c) => c.refused).map((c) => c.person.id)).toEqual(["bad"]);
  });
  it("lets the blacklisted help on a non-crucial event, never as OC", () => {
    const easy = { ...quiz, nonCrucial: true };
    expect(candidates(easy, "helper", people, by).find((c) => c.person.id === "bad")).toMatchObject({ refused: false, group: "asked" });
    expect(candidates(easy, "oc", people, by).find((c) => c.person.id === "bad")!.refused).toBe(true);
  });
  it("knows the limit as OC", () => {
    const lou = person("lou", { ...asked(1, 1), maxOc: 1 });
    expect(candidates(quiz, "oc", [lou], by)[0].problem).toEqual({ kind: "limit", max: 1, oc: true });
    expect(candidates(quiz, "helper", [lou], by)[0].problem).toBeNull();
  });
});

describe("what is open before confirming", () => {
  const full = event("quiz", "04", "18:00", "21:00", { helpersNeeded: 1, assignments: [on("ana", "oc"), on("ben", "helper")] });
  const gaps = (events: BoardEvent[]) => rosterGaps(events, eventsByPerson(events));
  it("nothing, once every place is taken and nobody is on two at once", () => {
    expect(gaps([full]).none).toBe(true);
  });
  it("tells the events that are dropped from those short of people, and names who is on two at once", () => {
    const film = event("film", "04", "20:00", "22:00", { assignments: [on("ben", "helper", "film")] });
    const g = gaps([full, film, event("hike", "06", "08:00", "17:00")]);
    expect(g.dropped.map((e) => e.id)).toEqual(["hike"]);
    expect(g.short.map((e) => e.id)).toEqual(["film"]);
    expect(g.clashes.map((c) => [c.profileId, ...c.events.map((e) => e.id)])).toEqual([["ben", "quiz", "film"]]);
  });
  it("a scheduled event nobody is on is dropped even when it is over; a cancelled one is not touched", () => {
    expect(gaps([event("quiz", "04", "18:00", "21:00", { past: true })]).dropped).toHaveLength(1);
    expect(gaps([event("quiz", "04", "18:00", "21:00", { status: "cancelled" })]).none).toBe(true);
  });
});

describe("the volunteers' quick filters", () => {
  const quiz = event("quiz", "04", "18:00", "21:00");
  const film = event("film", "04", "20:00", "22:00");
  const hike = event("hike", "06", "08:00", "17:00");
  it("under their cap: room for one more, or no limit; never someone on the blacklist", () => {
    expect(poolFilter("free", person("ana", { maxEvents: 2 }), [quiz])).toBe(true);
    expect(poolFilter("free", person("ana", { maxEvents: 1 }), [quiz])).toBe(false);
    expect(poolFilter("free", person("ana"), [quiz, hike])).toBe(true);
    expect(poolFilter("free", person("ana", { blacklisted: "no-show" }), [])).toBe(false);
  });
  it("overbooked is over their own limit, double-booked at the same time", () => {
    expect(poolFilter("over", person("ana", { maxEvents: 1 }), [quiz, hike])).toBe(true);
    expect(poolFilter("over", person("ana"), [quiz, hike])).toBe(false);
    expect(poolFilter("clash", person("ana"), [quiz, hike])).toBe(false);
    expect(poolFilter("clash", person("ana"), [quiz, film])).toBe(true);
    expect(poolFilter("oc", person("ana", { wishes: { quiz: { oc: null, helper: 1 } } }), [])).toBe(false);
  });
});

describe("names on the board", () => {
  it("leaves ordinary names alone and shortens only very long ones", () => {
    for (const n of ["Paulina Schwarzenberger", "Rūta Kazlauskienė", "Maximilian von Hohenberg"]) expect(shortName(n)).toBe(n);
    expect(shortName("Francisco Javier de la Torre Mendoza")).toBe("Francisco J. de la Torre Mendoza");
    expect(shortName("Alexandra Papadopoulou-Schneider")).toBe("Alexandra Papadopoulou-Schneider");
    expect(shortName("Wolfeschlegelsteinhausenbergerdorff").length).toBeLessThanOrEqual(32);
  });
  it("writes two people out who would read the same", () => {
    const [a, b] = ["Francisco Javier de la Torre Mendoza", "Francisco José de la Torre Mendoza"];
    expect([...boardNames([person("1", { name: a }), person("2", { name: b })]).values()]).toEqual([a, b]);
  });
});
