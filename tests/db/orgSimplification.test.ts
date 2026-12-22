// Round 2026-12-19: Finance approves each event's budget before Comms can
// approve its description; HR books university rooms for the OC; members
// take office hour and Stammtisch duties themselves (newbies only help) and
// see how far they are towards membership; the executive board's attendance
// overview; the nightly backup.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_TAG, USERS, admin, anonClient, as, createEvent, daysFromNow } from "../helpers/local";
import { runBackup } from "@/lib/backup/run";
import { MemoryBackupStore } from "@/lib/backup/store";
import { berlinDate } from "@/lib/dates";
import { semesterFor } from "@/lib/internal";

const created: string[] = [];
const internal: string[] = [];
afterAll(async () => {
  if (created.length) await admin.from("events").delete().in("id", created);
  if (internal.length) await admin.from("internal_events").delete().in("id", internal);
  await admin.from("role_members").delete().eq("email", USERS.volunteer2.email).eq("role", "newbie");
});

async function event(setup: Parameters<typeof createEvent>[0] = {}) {
  const e = await createEvent({ oc: USERS.oc, helpers: [USERS.helper], ...setup });
  created.push(e.id);
  return e;
}

const budgetArgs = (event: string, submit: boolean, over: object = {}) => ({
  event,
  price_cents: 1500,
  expected_participants: 30,
  expected_income_cents: 45000,
  costs: [{ label: "Bus", amount_cents: 30000 }, { label: "Snacks", amount_cents: 5000 }],
  reason: "Bus there and back, snacks on the way",
  submit,
  ...over,
});
const budgetOf = async (id: string) => (await admin.from("event_budgets").select("*").eq("event_id", id).maybeSingle()).data;

describe("event budgets", () => {
  it("the OC proposes, Finance decides; the approved price becomes the event's", async () => {
    const e = await event({ budget: null });
    const oc = await as(USERS.oc);
    for (const u of [USERS.helper, USERS.member, USERS.comms, USERS.finance]) {
      expect((await (await as(u)).rpc("save_event_budget", budgetArgs(e.id, true))).error?.code, u.email).toBe("42501");
    }
    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, true, { reason: " " }))).error?.message).toMatch(/why this price/);
    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, true, { costs: [{ label: "", amount_cents: 1 }] }))).error?.message).toMatch(/name and an amount/);

    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, false))).error).toBeNull();
    expect(await budgetOf(e.id)).toMatchObject({ status: "draft", submitted_at: null });
    // A draft is not Finance's yet.
    expect((await (await as(USERS.finance)).rpc("review_event_budget", { event: e.id, decision: "approved" })).error?.message).toMatch(/not sent this budget/);

    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, true))).error).toBeNull();
    expect(await budgetOf(e.id)).toMatchObject({ status: "submitted", submitted_by: USERS.oc.email });

    // Finance alone decides (round 2026-12-21): not the Board, not IT either.
    for (const u of [USERS.oc, USERS.events, USERS.comms, USERS.hr, USERS.board, USERS.admin]) {
      expect((await (await as(u)).rpc("review_event_budget", { event: e.id, decision: "approved" })).error?.code, u.email).toBe("42501");
    }
    const finance = await as(USERS.finance);
    expect((await finance.rpc("review_event_budget", { event: e.id, decision: "declined" })).error?.message).toMatch(/what should change/);
    expect((await finance.rpc("review_event_budget", { event: e.id, decision: "maybe" })).error?.code).toBe("22023");
    expect((await finance.rpc("review_event_budget", { event: e.id, decision: "discussing", remarks: "Can we share the bus with ESN Munich?" })).error).toBeNull();
    expect(await budgetOf(e.id)).toMatchObject({ status: "discussing", remarks: "Can we share the bus with ESN Munich?", reviewed_by: USERS.finance.email });
    const { data: jobs } = await admin.from("jobs").select("kind, payload").eq("event_id", e.id).eq("kind", "chat.budget_review");
    expect(jobs).toContainEqual(expect.objectContaining({ payload: expect.objectContaining({ decision: "discussing" }) }));

    // The OC changes it and sends it again; Finance approves.
    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, true, { price_cents: 1200 }))).error).toBeNull();
    expect(await budgetOf(e.id)).toMatchObject({ status: "submitted" });
    expect((await finance.rpc("review_event_budget", { event: e.id, decision: "approved", remarks: "" })).error).toBeNull();
    expect((await admin.from("events").select("price_cents").eq("id", e.id).single()).data).toEqual({ price_cents: 1200 });

    // Changing the money after the approval asks Finance again.
    expect((await oc.rpc("save_event_budget", budgetArgs(e.id, true, { price_cents: 1800 }))).error).toBeNull();
    expect(await budgetOf(e.id)).toMatchObject({ status: "submitted" });
  });

  it("who reads a budget: the event's OC and Events, Finance, Comms, the Board – not helpers or members", async () => {
    const e = await event({ budget: "submitted" });
    for (const u of [USERS.oc, USERS.events, USERS.finance, USERS.treasurer, USERS.comms, USERS.board]) {
      expect((await (await as(u)).from("event_budgets").select("status").eq("event_id", e.id)).data, u.email).toEqual([{ status: "submitted" }]);
    }
    for (const u of [USERS.helper, USERS.member, USERS.volunteer1]) {
      expect((await (await as(u)).from("event_budgets").select("status").eq("event_id", e.id)).data, u.email).toEqual([]);
    }
    expect((await anonClient().from("event_budgets").select("status").eq("event_id", e.id)).data ?? []).toEqual([]);
    // Straight writes are refused.
    expect((await (await as(USERS.finance)).from("event_budgets").update({ status: "approved" }).eq("event_id", e.id).select()).data ?? []).toEqual([]);
  });

  it("Comms approves before Finance; the post waits for Finance's approval (round 2026-12-20)", async () => {
    const e = await event({ budget: "submitted" });
    await admin.from("events").update({ chat_space_requested_at: new Date().toISOString() }).eq("id", e.id);
    await admin.from("descriptions").insert({ event_id: e.id, fields: {}, status: "submitted", version: 1, submitted_at: new Date().toISOString(), submitted_by: USERS.oc.email });
    const comms = await as(USERS.comms);
    const rendered = "Rafting on the Isar – meet at the station at 9:00, bring swimwear and a towel. Tickets on pretix.";
    const publishJobs = async () => (await admin.from("jobs").select("id").eq("event_id", e.id).eq("kind", "chat.publish_description")).data ?? [];
    const requested = async () => (await admin.from("descriptions").select("status, publish_requested_at").eq("event_id", e.id).single()).data!;

    // Comms approves the text: approved, but nothing goes to the Chat space yet.
    expect((await comms.rpc("review_description", { event: e.id, decision: "approved", comment: "", rendered })).error).toBeNull();
    expect(await requested()).toMatchObject({ status: "approved", publish_requested_at: null });
    expect(await publishJobs()).toEqual([]);
    // Nor by hand.
    expect((await comms.rpc("publish_description", { event: e.id })).error?.message).toBe("Finance has not approved the pricing yet");

    // Finance approves: the post is requested by itself.
    expect((await (await as(USERS.finance)).rpc("review_event_budget", { event: e.id, decision: "approved", remarks: "" })).error).toBeNull();
    expect((await requested()).publish_requested_at).not.toBeNull();
    expect(await publishJobs()).toHaveLength(1);
  });
});

describe("room bookings", () => {
  const ask = (client: Awaited<ReturnType<typeof as>>, event: string, over: object = {}) =>
    client.rpc("request_room", { event, starts_at: daysFromNow(9), ends_at: daysFromNow(9.1), people: 40, size: "large", requirements: "Projector", ...over });

  it("the OC asks (several rooms), HR books: the event's location and the description's venue follow", async () => {
    const e = await event();
    await admin.from("descriptions").insert({ event_id: e.id, fields: { venue: "tbd" }, status: "draft", version: 1 });
    const oc = await as(USERS.oc);
    for (const u of [USERS.helper, USERS.member, USERS.hr]) expect((await ask(await as(u), e.id)).error?.code, u.email).toBe("42501");
    expect((await ask(oc, e.id, { ends_at: daysFromNow(8) })).error?.message).toMatch(/end must be after/);
    expect((await ask(oc, e.id)).error).toBeNull();
    expect((await ask(oc, e.id, { people: 10, size: "small", requirements: "For the speakers" })).error).toBeNull();
    const { data: rooms } = await oc.from("room_requests").select("id, status, size").eq("event_id", e.id).order("people", { ascending: false });
    expect(rooms!.map((r) => [r.status, r.size])).toEqual([["requested", "large"], ["requested", "small"]]);
    const [big, small] = rooms!;

    for (const u of [USERS.oc, USERS.events, USERS.member]) {
      expect((await (await as(u)).rpc("handle_room_request", { request: big!.id, decision: "booked", room: "A 014" })).error?.code, u.email).toBe("42501");
    }
    const hr = await as(USERS.hr);
    expect((await hr.rpc("handle_room_request", { request: big!.id, decision: "booked", room: " " })).error?.message).toMatch(/which room/);
    expect((await hr.rpc("handle_room_request", { request: small!.id, decision: "declined" })).error?.message).toMatch(/why/);
    expect(
      (await hr.rpc("handle_room_request", { request: big!.id, decision: "booked", room: "LMU Main Building, A 014", street: "Geschwister-Scholl-Platz 1", postal_code: "80539", city: "München", note: "Key at the porter" })).error
    ).toBeNull();
    expect((await admin.from("events").select("location, address_street, address_postal_code, address_city").eq("id", e.id).single()).data).toEqual({
      location: "LMU Main Building, A 014",
      address_street: "Geschwister-Scholl-Platz 1",
      address_postal_code: "80539",
      address_city: "München",
    });
    expect((await admin.from("descriptions").select("fields").eq("event_id", e.id).single()).data!.fields).toMatchObject({
      venue: "LMU Main Building, A 014 (Geschwister-Scholl-Platz 1, 80539 München)",
    });
    expect((await hr.rpc("handle_room_request", { request: small!.id, decision: "declined", note: "Nothing free that evening" })).error).toBeNull();
    // HR, the executive board, IT and the event's staff (they need to know where) see the requests; other members don't.
    for (const u of [USERS.oc, USERS.helper, USERS.hr, USERS.vp, USERS.finance, USERS.board, USERS.admin]) expect((await (await as(u)).from("room_requests").select("id").eq("event_id", e.id)).data, u.email).toHaveLength(2);
    for (const u of [USERS.member, USERS.volunteer1]) expect((await (await as(u)).from("room_requests").select("id").eq("event_id", e.id)).data, u.email).toEqual([]);

    // A cancelled request cannot be booked any more; a booked one cannot be changed by the OC.
    expect((await oc.rpc("cancel_room_request", { request: big!.id })).error).toBeNull();
    expect((await hr.rpc("handle_room_request", { request: big!.id, decision: "booked", room: "B 101" })).error?.message).toMatch(/cancelled/);
    expect((await ask(oc, e.id, { request: small!.id })).error?.message).toMatch(/handled this request already/);
  });
});

describe("office hour and Stammtisch duties", () => {
  let office: string;
  let soon: string;
  beforeAll(async () => {
    await admin.from("role_members").upsert({ email: USERS.volunteer2.email, role: "newbie", source: "manual" });
    const ins = async (starts_at: string, kind: "office_hour" | "stammtisch") => {
      const { data } = await admin.from("internal_events").insert({ kind, title: `Duty test ${kind}`, starts_at, helpers_needed: 1, created_by: TEST_TAG }).select("id").single();
      internal.push(data!.id);
      return data!.id;
    };
    office = await ins(daysFromNow(6), "office_hour");
    soon = await ins(daysFromNow(1), "stammtisch");
  });

  it("a newbie helps but is never OC; one OC, the helper slots fill up", async () => {
    const newbie = await as(USERS.volunteer2);
    expect((await newbie.rpc("take_duty", { internal_event: office, duty: "oc" })).error?.message).toMatch(/Newbies help/);
    // Not by any other way either (HR adding them, a direct insert).
    expect((await admin.from("internal_event_people").insert({ internal_event_id: office, profile_id: USERS.volunteer2.id, role: "oc" })).error?.message).toMatch(/newbie cannot be the OC/);
    expect((await newbie.rpc("take_duty", { internal_event: office, duty: "helper" })).error).toBeNull();
    expect((await newbie.rpc("take_duty", { internal_event: office, duty: "helper" })).error?.message).toMatch(/on this date already/);
    expect((await (await as(USERS.member)).rpc("take_duty", { internal_event: office, duty: "helper" })).error?.message).toMatch(/helper slots are taken/);
    expect((await (await as(USERS.member)).rpc("take_duty", { internal_event: office, duty: "oc" })).error).toBeNull();
    expect((await (await as(USERS.helper)).rpc("take_duty", { internal_event: office, duty: "oc" })).error?.message).toMatch(/OC already/);
    expect((await anonClient().rpc("take_duty", { internal_event: office, duty: "helper" })).error).not.toBeNull();
    const { data } = await admin.from("internal_event_people").select("profile_id, role").eq("internal_event_id", office).order("role");
    expect(data).toEqual([
      { profile_id: USERS.volunteer2.id, role: "helper" },
      { profile_id: USERS.member.id, role: "oc" },
    ]);
  });

  it("drop out until 48 hours before; after that HR finds someone", async () => {
    const member = await as(USERS.member);
    expect((await member.rpc("drop_duty", { internal_event: office })).error).toBeNull();
    expect((await member.rpc("drop_duty", { internal_event: office })).error?.message).toMatch(/not on this date/);
    expect((await member.rpc("take_duty", { internal_event: soon, duty: "helper" })).error).toBeNull();
    expect((await member.rpc("drop_duty", { internal_event: soon })).error?.message).toMatch(/48 hours/);
  });

  it("the how-to guide: HR sets an https link, members read it", async () => {
    expect((await (await as(USERS.member)).rpc("set_duty_guide", { url: "https://docs.google.com/document/d/x" })).error?.code).toBe("42501");
    expect((await (await as(USERS.hr)).rpc("set_duty_guide", { url: "javascript:alert(1)" })).error?.code).toBe("22023");
    expect((await (await as(USERS.hr)).rpc("set_duty_guide", { url: "https://docs.google.com/document/d/guide" })).error).toBeNull();
    const { data } = await (await as(USERS.member)).from("app_settings").select("value").eq("key", "duty_guide_url").single();
    expect(JSON.stringify(data!.value)).toContain("https://docs.google.com/document/d/guide");
    expect((await (await as(USERS.hr)).rpc("set_duty_guide", { url: "" })).error).toBeNull();
  });

  it("membership: 5 events and 1 duty in the semester, for oneself", async () => {
    const semester = semesterFor(berlinDate(new Date().toISOString())).key;
    const { data, error } = await (await as(USERS.volunteer2)).rpc("my_membership", { semester });
    expect(error).toBeNull();
    expect(data![0]).toMatchObject({ events_needed: 5, duties_needed: 1, newbie: true });
    expect((await (await as(USERS.volunteer2)).rpc("my_membership", { semester: "2026-3" })).error?.code).toBe("22023");
    expect((await anonClient().rpc("my_membership", { semester })).error).not.toBeNull();
    // The executive board sees everyone's progress.
    const { data: rows } = await (await as(USERS.finance)).rpc("member_activity", { semester });
    expect(rows!.find((r) => r.profile_id === USERS.volunteer2.id)).toMatchObject({ membership_events: expect.any(Number), membership_duties: expect.any(Number), membership_met: expect.any(Boolean) });
    expect((await (await as(USERS.member)).rpc("member_activity", { semester })).error?.code).toBe("42501");
  });
});

describe("the executive board's attendance overview", () => {
  it("counts per answer for closed lists, for every position – never names", async () => {
    const e = await event({ starts_at: daysFromNow(-3) });
    await admin.from("attendance_lists").upsert({ event_id: e.id, signed_off_at: new Date().toISOString(), signed_off_by: USERS.oc.email, headcount: 3 }, { onConflict: "event_id" });
    const { error: statsError } = await admin.from("event_stats").insert([
      { event_id: e.id, question: "university", answer: "TUM", total: 2 },
      { event_id: e.id, question: "university", answer: "LMU", total: 1 },
    ]);
    expect(statsError).toBeNull();
    const from = berlinDate(daysFromNow(-10));
    const to = berlinDate(daysFromNow(1));
    for (const u of [USERS.finance, USERS.comms, USERS.events, USERS.hr, USERS.board]) {
      const { data, error } = await (await as(u)).rpc("attendance_overview", { from_date: from, to_date: to });
      expect(error, u.email).toBeNull();
      const row = data!.find((r) => r.event_id === e.id);
      expect(row, u.email).toMatchObject({ answers: expect.objectContaining({ university: { TUM: 2, LMU: 1 } }) });
      expect(JSON.stringify(row)).not.toMatch(/first_name|last_name/);
    }
    for (const u of [USERS.member, USERS.oc, USERS.admin]) expect((await (await as(u)).rpc("attendance_overview", { from_date: from, to_date: to })).error?.code, u.email).toBe("42501");
    expect((await (await as(USERS.finance)).rpc("attendance_overview", { from_date: "2020-01-01", to_date: to })).error?.code).toBe("22023");
  });
});

describe("the nightly backup", () => {
  it("writes the whole database as JSON and CSV, readable sheets, and no bank details", async () => {
    const store = new MemoryBackupStore();
    const result = await runBackup(admin, [store], new Date("2026-12-19T01:30:00Z"));
    expect(result.stores).toEqual([expect.objectContaining({ kind: "memory", ok: true })]);
    const names = [...store.files.keys()];
    expect(names).toContain("2026-12-19/Read me");
    expect(names).toContain("2026-12-19/database.json");
    expect(names).toContain("2026-12-19/Tables (CSV)/events.csv");
    expect(names).toContain("2026-12-19/Readable/Events");
    expect(names).toContain("Current/Reimbursements");
    expect(names.some((n) => /payout_details|esn_access_tokens|calendar_feeds|jobs\.csv/.test(n))).toBe(false);
    const dump = JSON.parse(store.files.get("2026-12-19/database.json")!.content);
    expect(dump.format).toBe("mesa-events-backup/1");
    expect(Object.keys(dump.tables)).toEqual(expect.arrayContaining(["events", "descriptions", "reimbursements", "event_budgets", "room_requests"]));
    expect(JSON.stringify(dump.tables)).not.toMatch(/"iban"/);
    expect(store.files.get("2026-12-19/Readable/Events")!.convert).toBe("sheet");
    const { data: run } = await admin.from("backup_runs").select("status, tables").order("started_at", { ascending: false }).limit(1).single();
    expect(run).toMatchObject({ status: "done", tables: result.tables });
    // Only the service role reads tables for it.
    expect((await (await as(USERS.admin)).rpc("backup_table", { name: "events" })).error).not.toBeNull();
  });
});
