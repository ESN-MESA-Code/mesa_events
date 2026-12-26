// Internal events are events for members only (round 2026-12-21): HR and
// the Board plan them on the big events' own track; they are never on the
// website, in the funding counts or claimable; Finance approves their
// pricing like any event's; "Run it again" copies one to a new date.
import { afterAll, describe, expect, it } from "vitest";
import { USERS, admin, as, createEvent, daysFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/planning";
import * as R from "@/lib/actions/roster";
import { isoToBerlinInput } from "@/lib/dates";

const made: string[] = [];
afterAll(async () => {
  await admin.from("events").delete().in("id", made);
});

async function internalEvent(by: (typeof USERS)[keyof typeof USERS] = USERS.hr, extra: Record<string, unknown> = {}) {
  const { data, error } = await (await as(by)).rpc("create_internal_event", {
    title: "Members' Christmas party (test)",
    starts_at: daysFromNow(40),
    ends_at: daysFromNow(40.2),
    location: "MESA office",
    ocs_needed: 1,
    helpers_needed: 2,
    capacity: 60,
    description_deadline: daysFromNow(25),
    ...extra,
  });
  expect(error).toBeNull();
  made.push(data as string);
  return data as string;
}

describe("internal events as events", () => {
  it("HR, the Board and the Events team make them – nobody else; a members-only draft", async () => {
    for (const u of [USERS.member, USERS.comms, USERS.finance, USERS.oc]) {
      expect((await (await as(u)).rpc("create_internal_event", { title: "Forged", starts_at: daysFromNow(10) })).error?.code, u.email).toBe("42501");
    }
    for (const u of [USERS.hr, USERS.board, USERS.events]) await internalEvent(u);
    const id = await internalEvent();
    const { data } = await admin.from("events").select("audience, status, cycle_id, public_hidden, source").eq("id", id).single();
    expect(data).toEqual({ audience: "members", status: "draft", cycle_id: null, public_hidden: true, source: "platform" });
  });

  it("never public and never in a month's schedule", async () => {
    const id = await internalEvent();
    const hr = await as(USERS.hr);
    expect((await hr.from("events").update({ public_hidden: false }).eq("id", id)).error).toBeNull();
    expect((await admin.from("events").select("public_hidden").eq("id", id).single()).data).toEqual({ public_hidden: true });
    // Only the Events team changes who an event is for.
    expect((await hr.from("events").update({ audience: "everyone" }).eq("id", id)).error?.code).toBe("42501");
    const { data: cycle } = await admin.from("planning_cycles").select("id").limit(1).maybeSingle();
    if (cycle) expect((await admin.from("events").update({ cycle_id: cycle.id }).eq("id", id)).error?.message).toMatch(/outside the month/);
  });

  it("HR plans and staffs its own internal events, not ESN events", async () => {
    const id = await internalEvent();
    const hr = await as(USERS.hr);
    // Title, date and deadline: HR's to change.
    expect((await hr.from("events").update({ title: "Members' winter party (test)", starts_at: daysFromNow(41), ends_at: daysFromNow(41.2) }).eq("id", id)).error).toBeNull();
    expect((await hr.from("events").update({ description_deadline: daysFromNow(26) }).eq("id", id)).error).toBeNull();
    // Stage, call, pick.
    expect((await hr.rpc("set_big_event_stage", { event: id, stage: "scheduled" })).error).toBeNull();
    expect((await hr.rpc("open_big_event_call", { event: id, audience: "everyone", message: "Who decorates?" })).error).toBeNull();
    expect((await (await as(USERS.member)).rpc("answer_big_event_call", { event: id, wants: "helper" })).error).toBeNull();
    expect((await hr.rpc("decide_big_event_answer", { event: id, profile: USERS.member.id, decision: "helper" })).error).toBeNull();
    expect((await hr.from("assignments").insert({ event_id: id, profile_id: USERS.oc.id, role: "oc", source: "manual" })).error).toBeNull();
    expect((await hr.rpc("set_big_event_stage", { event: id, stage: "confirmed" })).error).toBeNull();
    // Its slots are the call's, not claimable.
    const { data: slots } = await (await as(USERS.volunteer1)).rpc("open_slots");
    expect((slots ?? []).map((s: { event_id: string }) => s.event_id)).not.toContain(id);
    // An ESN event made by the Events team stays the Events team's.
    const { data: esn } = await (await as(USERS.events)).from("events").insert({ title: "Track test ESN", type: "special", starts_at: daysFromNow(60), status: "draft" }).select("id").single();
    made.push(esn!.id);
    expect((await hr.rpc("set_big_event_stage", { event: esn!.id, stage: "scheduled" })).error?.code).toBe("42501");
    expect((await hr.from("assignments").insert({ event_id: esn!.id, profile_id: USERS.oc.id, role: "oc", source: "manual" })).error).not.toBeNull();
    expect((await hr.from("events").update({ title: "Hijacked" }).eq("id", esn!.id).select("id")).data ?? []).toHaveLength(0);
  });

  it("the pricing goes to Finance as for any event; HR may write it", async () => {
    const id = await internalEvent();
    const args = { event: id, price_cents: 1500, expected_participants: 60, expected_income_cents: 90000, costs: [{ label: "Food", amount_cents: 60000 }], reason: "Dinner and drinks", submit: true };
    expect((await (await as(USERS.hr)).rpc("save_event_budget", args)).error).toBeNull();
    expect((await (await as(USERS.board)).rpc("review_event_budget", { event: id, decision: "approved" })).error?.code).toBe("42501");
    expect((await (await as(USERS.finance)).rpc("review_event_budget", { event: id, decision: "approved" })).error).toBeNull();
    expect((await admin.from("events").select("price_cents").eq("id", id).single()).data).toEqual({ price_cents: 1500 });
  });

  it("run it again: a draft on a new date, same series, the pricing as a draft", async () => {
    const id = await internalEvent();
    await admin.from("event_budgets").insert({ event_id: id, price_cents: 1500, costs: [{ label: "Deposit", amount_cents: 20000, due_on: "2027-01-10" }], reason: "x", status: "approved" });
    expect((await (await as(USERS.member)).rpc("repeat_event", { event: id, starts_at: daysFromNow(400) })).error?.code).toBe("42501");
    expect((await (await as(USERS.hr)).rpc("repeat_event", { event: id, starts_at: daysFromNow(-1) })).error?.message).toMatch(/date ahead/);
    const { data: copy, error } = await (await as(USERS.hr)).rpc("repeat_event", { event: id, starts_at: daysFromNow(405) });
    expect(error).toBeNull();
    made.push(copy as string);
    const [{ data: a }, { data: b }] = await Promise.all([
      admin.from("events").select("title, audience, series_id, starts_at, ends_at, capacity, helpers_needed").eq("id", id).single(),
      admin.from("events").select("title, audience, series_id, status, starts_at, ends_at, capacity, helpers_needed").eq("id", copy as string).single(),
    ]);
    expect(a!.series_id).not.toBeNull();
    expect(b).toMatchObject({ title: a!.title, audience: "members", series_id: a!.series_id, status: "draft", capacity: 60, helpers_needed: 2 });
    expect(Date.parse(b!.ends_at!) - Date.parse(b!.starts_at)).toBe(Date.parse(a!.ends_at!) - Date.parse(a!.starts_at));
    const { data: budget } = await admin.from("event_budgets").select("status, price_cents, costs").eq("event_id", copy as string).single();
    expect(budget).toMatchObject({ status: "draft", price_cents: 1500 });
    expect((budget!.costs as Array<{ due_on: string }>)[0].due_on).not.toBe("2027-01-10");
    // A month's event comes back through the ideas instead.
    const { data: monthly } = await admin.from("events").select("id").not("cycle_id", "is", null).limit(1).maybeSingle();
    if (monthly) expect((await (await as(USERS.events)).rpc("repeat_event", { event: monthly.id, starts_at: daysFromNow(30) })).error?.code).toBe("22023");
  });

  it("not on the website", async () => {
    const id = await internalEvent();
    await admin.from("events").update({ status: "confirmed" }).eq("id", id);
    await admin.from("descriptions").upsert({ event_id: id, status: "approved", fields: {}, approved_text: "Party!", version: 1 });
    expect((await admin.from("site_events").select("id").eq("id", id)).data).toEqual([]);
  });

  it("HR and the Board move, cancel, reopen and remove their internal events in the app – not ESN events (2026-12-26)", async () => {
    const hr = await actionContext(USERS.hr);
    const board = await actionContext(USERS.board);
    const id = await internalEvent();
    const move = (event: string) => ({ id: event, starts_at: isoToBerlinInput(daysFromNow(42)), ends_at: isoToBerlinInput(daysFromNow(42.2)) });
    expect(await P.updateEvent(hr, move(id))).toMatchObject({ ok: true });
    expect(await P.updateEvent(hr, { ...move(id), ends_at: isoToBerlinInput(daysFromNow(41)) })).toMatchObject({ ok: false, message: "The end is before the start." });
    await admin.from("events").update({ status: "confirmed" }).eq("id", id);
    expect(await R.cancelEvent(hr, { event_id: id, reason: "No room" })).toMatchObject({ ok: true });
    expect(await R.reopenEvent(board, { event_id: id })).toMatchObject({ ok: true });
    // Confirmed: cancelled, not removed. A draft is removed.
    expect(await P.dropEvent(hr, { id })).toMatchObject({ ok: false });
    const draft = await internalEvent(USERS.board);
    expect(await P.dropEvent(await actionContext(USERS.member), { id: draft })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.dropEvent(board, { id: draft })).toMatchObject({ ok: true });

    const esn = await createEvent({ title: "ESN event, not HR's", starts_at: daysFromNow(20) });
    made.push(esn.id);
    for (const result of [await P.updateEvent(hr, move(esn.id)), await R.cancelEvent(hr, { event_id: esn.id }), await P.dropEvent(hr, { id: esn.id })]) {
      expect(result).toMatchObject({ ok: false, error: "forbidden" });
    }
  });
});
