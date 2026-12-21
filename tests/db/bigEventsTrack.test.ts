// Weekend trips and special events on their own track (round 2026-12-20):
// made by the Events team outside the month's schedule, a draft until put
// on the calendar; a call open to everyone or to the people invited;
// members answer, the Events team picks; the event's own description
// deadline; the budget checked by Finance and approved by the Treasurer –
// two people.
import { afterAll, describe, expect, it } from "vitest";
import { USERS, admin, as, daysFromNow } from "../helpers/local";

const made: string[] = [];
afterAll(async () => {
  await admin.from("events").delete().in("id", made);
});

async function bigEvent(type: "weekend_trip" | "special" = "weekend_trip") {
  const events = await as(USERS.events);
  const { data, error } = await events
    .from("events")
    .insert({ title: `Track test ${type}`, type, starts_at: daysFromNow(60), status: "draft", ocs_needed: 1, helpers_needed: 1, description_deadline: daysFromNow(30) })
    .select("id")
    .single();
  expect(error).toBeNull();
  made.push(data!.id);
  return data!.id as string;
}

describe("big events track", () => {
  it("a draft is the team's; on the calendar members see it", async () => {
    const id = await bigEvent();
    const member = await as(USERS.member);
    expect((await member.from("events").select("id").eq("id", id)).data).toHaveLength(0);
    expect((await member.rpc("set_big_event_stage", { event: id, stage: "scheduled" })).error?.code).toBe("42501");
    expect((await (await as(USERS.events)).rpc("set_big_event_stage", { event: id, stage: "scheduled" })).error).toBeNull();
    expect((await member.from("events").select("id").eq("id", id)).data).toHaveLength(1);
  });

  it("only weekend trips and special events have a call", async () => {
    const events = await as(USERS.events);
    const { data } = await events.from("events").insert({ title: "Track test standard", type: "standard", starts_at: daysFromNow(60), status: "draft" }).select("id").single();
    made.push(data!.id);
    expect((await events.rpc("open_big_event_call", { event: data!.id, audience: "everyone" })).error?.code).toBe("22023");
  });

  it("an open call: members answer, the Events team picks, the pick is on the team", async () => {
    const id = await bigEvent();
    const events = await as(USERS.events);
    await events.rpc("set_big_event_stage", { event: id, stage: "scheduled" });
    const member = await as(USERS.member);
    // No call yet.
    expect((await member.rpc("answer_big_event_call", { event: id, wants: "oc" })).error?.code).toBe("42501");
    expect((await events.rpc("open_big_event_call", { event: id, audience: "everyone", message: "Drivers wanted" })).error).toBeNull();
    expect((await member.from("big_event_calls").select("message").eq("event_id", id)).data).toEqual([{ message: "Drivers wanted" }]);
    expect((await member.rpc("answer_big_event_call", { event: id, wants: "oc", note: "I speak Czech" })).error).toBeNull();
    // Their own answer only.
    expect((await (await as(USERS.helper)).from("big_event_applications").select("profile_id").eq("event_id", id)).data).toHaveLength(0);
    // Confirming needs an OC.
    expect((await events.rpc("set_big_event_stage", { event: id, stage: "confirmed" })).error?.message).toMatch(/OC/);
    expect((await events.rpc("decide_big_event_answer", { event: id, profile: USERS.member.id, decision: "oc" })).error).toBeNull();
    const { data: a } = await admin.from("assignments").select("role, source, status").eq("event_id", id).eq("profile_id", USERS.member.id).single();
    expect(a).toEqual({ role: "oc", source: "manual", status: "active" });
    // On the team: no second answer.
    expect((await member.rpc("answer_big_event_call", { event: id, wants: "helper" })).error?.message).toMatch(/team already/);
    expect((await events.rpc("set_big_event_stage", { event: id, stage: "confirmed" })).error).toBeNull();
    const { data: ev } = await admin.from("events").select("status, chat_space_requested_at").eq("id", id).single();
    expect(ev!.status).toBe("confirmed");
    expect(ev!.chat_space_requested_at).not.toBeNull();
  });

  it("an invite-only call: only the people invited see and answer it", async () => {
    const id = await bigEvent("special");
    const events = await as(USERS.events);
    await events.rpc("set_big_event_stage", { event: id, stage: "scheduled" });
    await events.rpc("open_big_event_call", { event: id, audience: "invited" });
    await events.rpc("invite_to_big_event", { event: id, profile: USERS.helper.id });
    const member = await as(USERS.member);
    const helper = await as(USERS.helper);
    expect((await member.from("big_event_calls").select("event_id").eq("event_id", id)).data).toHaveLength(0);
    expect((await member.rpc("answer_big_event_call", { event: id, wants: "helper" })).error?.code).toBe("42501");
    expect((await helper.from("big_event_calls").select("event_id").eq("event_id", id)).data).toHaveLength(1);
    expect((await helper.rpc("answer_big_event_call", { event: id, wants: "helper" })).error).toBeNull();
    // "Not this time" is final for that call.
    await events.rpc("decide_big_event_answer", { event: id, profile: USERS.helper.id, decision: "not_picked" });
    expect((await helper.rpc("answer_big_event_call", { event: id, wants: "oc" })).error?.message).toMatch(/decided/);
    // A closed call takes no answers.
    await events.rpc("invite_to_big_event", { event: id, profile: USERS.member.id });
    await events.rpc("close_big_event_call", { event: id });
    expect((await member.rpc("answer_big_event_call", { event: id, wants: "helper" })).error?.message).toMatch(/closed/);
  });

  it("not in Help wanted: members cannot claim a big event's open slots", async () => {
    const id = await bigEvent();
    const events = await as(USERS.events);
    await events.rpc("set_big_event_stage", { event: id, stage: "scheduled" });
    await admin.from("assignments").insert({ event_id: id, profile_id: USERS.oc.id, role: "oc", source: "manual" });
    await events.rpc("set_big_event_stage", { event: id, stage: "confirmed" });
    const member = await as(USERS.member);
    expect((await member.rpc("open_slots")).data?.some((s: { event_id: string }) => s.event_id === id)).toBe(false);
    expect((await member.rpc("claim_slot", { event: id, slot_role: "helper" })).error?.message).toMatch(/not open/);
  });

  it("the event's own deadline: the Events team sets it, the OC cannot; it counts for the description", async () => {
    const id = await bigEvent();
    await admin.from("assignments").insert({ event_id: id, profile_id: USERS.oc.id, role: "oc", source: "manual" });
    const oc = await as(USERS.oc);
    await oc.from("events").update({ description_deadline: daysFromNow(50) }).eq("id", id);
    const { data } = await admin.from("events").select("description_deadline").eq("id", id).single();
    expect(Date.parse(data!.description_deadline!)).toBeLessThan(Date.parse(daysFromNow(40)));
    // The descriptions overview uses it (there is no month).
    const events = await as(USERS.events);
    await events.rpc("set_big_event_stage", { event: id, stage: "scheduled" });
    await events.rpc("set_big_event_stage", { event: id, stage: "confirmed" });
    const { data: rows } = await events.rpc("description_overview");
    const row = (rows ?? []).find((r: { event_id: string }) => r.event_id === id);
    expect(Date.parse(row!.deadline!)).toBe(Date.parse(data!.description_deadline!));
  });

  it("the budget: costs required; one person in Finance checks, another approves", async () => {
    const id = await bigEvent();
    const events = await as(USERS.events);
    const budget = { event: id, price_cents: 9000, expected_participants: 40, expected_income_cents: 360000, reason: "Bus and hostel" };
    expect((await events.rpc("save_event_budget", { ...budget, costs: [], submit: true })).error?.message).toMatch(/costs/);
    expect((await events.rpc("save_event_budget", { ...budget, costs: [{ label: "Hostel", amount_cents: 200000, due_on: "2027-01-10" }], submit: true })).error).toBeNull();
    expect((await events.rpc("save_event_budget", { ...budget, costs: [{ label: "Bus", amount_cents: 1, due_on: "soon" }], submit: false })).error?.code).toBe("22023");
    // The first look is always the check (treasurer@ is a second Finance member since 2026-12-21).
    const treasurer = await as(USERS.treasurer);
    expect((await treasurer.rpc("review_event_budget", { event: id, decision: "approved" })).error).toBeNull();
    let b = (await admin.from("event_budgets").select("status, checked_by").eq("event_id", id).single()).data;
    expect(b).toEqual({ status: "checked", checked_by: USERS.treasurer.email });
    // …so they cannot approve it as well, and nobody outside Finance and the Board can.
    expect((await treasurer.rpc("review_event_budget", { event: id, decision: "approved" })).error?.message).toMatch(/someone else/);
    expect((await events.rpc("review_event_budget", { event: id, decision: "approved" })).error?.message).toMatch(/Only Finance/);
    // Checked again by one Finance member; then the other approves.
    await admin.from("event_budgets").update({ status: "submitted", checked_by: null, checked_at: null }).eq("event_id", id);
    expect((await (await as(USERS.finance)).rpc("review_event_budget", { event: id, decision: "approved" })).error).toBeNull();
    expect((await treasurer.rpc("review_event_budget", { event: id, decision: "approved" })).error).toBeNull();
    b = (await admin.from("event_budgets").select("status, checked_by").eq("event_id", id).single()).data;
    expect(b).toEqual({ status: "approved", checked_by: USERS.finance.email });
    // Money changed after approval: back to Finance.
    await events.rpc("save_event_budget", { ...budget, costs: [{ label: "Hostel", amount_cents: 250000 }], submit: false });
    expect((await admin.from("event_budgets").select("status").eq("event_id", id).single()).data?.status).toBe("submitted");
  });
});
