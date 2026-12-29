// The event's playbook (2026-12-21): its OC, helpers and the Events team
// write its lists, members read them; the lists are cleaned and sorted; the
// facts come without names; the next run of the format finds it. The
// debrief is the hand-in report's (2026-12-21, later): written by the OC,
// read by the next run through event_debriefs().
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVICE_ROLE_KEY, SUPABASE_URL, USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/playbook";
import * as E from "@/lib/actions/esn";
import { coercePlaybook, listSource, loadEarlierRuns, notesSource, type PlaybookFacts } from "@/lib/playbook";

let past: string;
let next: string;
let format: string;
const created: string[] = [];

beforeAll(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_ROLE_KEY;
  const { data: f, error } = await admin.from("event_formats").insert({ name: `Playbook Test Night ${crypto.randomUUID().slice(0, 6)}` }).select("id").single();
  if (error) throw error;
  format = f.id;
  past = (await createEvent({ title: "Playbook night", starts_at: hoursFromNow(-30), oc: USERS.oc, helpers: [USERS.helper] })).id;
  next = (await createEvent({ title: "Playbook night", starts_at: hoursFromNow(24 * 20), oc: USERS.volunteer1 })).id;
  created.push(past, next);
  await admin.from("events").update({ format_id: format }).in("id", created);
});
afterAll(async () => {
  await admin.from("events").delete().in("id", created);
  await admin.from("event_formats").delete().eq("id", format);
});

const body = {
  materials: [{ name: "Name tags", qty: "40", note: "", ready: true }, { name: " ", qty: "", note: "", ready: false }],
  prep: [
    { task: "Buy snacks", lead_days: 1, done: true },
    { task: "Book the room", lead_days: 21, done: false },
  ],
};

describe("writing the playbook", () => {
  it("lets the OC and helpers write, not other members", async () => {
    expect(await P.savePlaybook(await actionContext(USERS.member), { event_id: past, ...body })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.savePlaybook(await actionContext(USERS.helper), { event_id: past, ...body })).toMatchObject({ ok: true });
    const { data } = await admin.from("event_playbooks").select("*").eq("event_id", past).single();
    const p = coercePlaybook(data as unknown as Record<string, unknown>);
    expect(p.materials).toEqual([{ name: "Name tags", qty: "40", note: "", ready: true }]);
    // Earliest step first.
    expect(p.prep.map((s) => s.task)).toEqual(["Book the room", "Buy snacks"]);
    expect(data!.updated_by).toBe(USERS.helper.email);
  });

  it("refuses odd lead times in the database too", async () => {
    const { error } = await (await as(USERS.oc)).rpc("save_event_playbook", { event: past, prep: [{ task: "x", lead_days: 400 }] });
    expect(error?.message).toMatch(/0 to 180 days/);
  });

  it("is read by members, with facts but no names", async () => {
    const { data } = await (await as(USERS.member)).from("event_playbooks").select("materials").eq("event_id", past).single();
    expect(data?.materials).toEqual([{ name: "Name tags", qty: "40", note: "", ready: true }]);
    const { data: facts, error } = await (await as(USERS.member)).rpc("event_playbook_facts", { event: past });
    expect(error).toBeNull();
    const f = facts as unknown as PlaybookFacts;
    expect(f).toMatchObject({ ocs: 1, helpers: 1, spent_cents: 0, rating: null });
    expect(JSON.stringify(f)).not.toContain(USERS.oc.email);
  });
});

describe("the notes", () => {
  it("and the lists are saved apart: neither writes over the other", async () => {
    const helper = await actionContext(USERS.helper);
    expect(await P.savePlaybook(await actionContext(USERS.member), { event_id: past, notes: "x" })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.savePlaybook(helper, { event_id: past, notes: "  Key at the front desk.\nTwo people for the box. \n" })).toMatchObject({ ok: true });
    const row = async () => (await admin.from("event_playbooks").select("notes, materials, prep").eq("event_id", past).single()).data!;
    const notes = "Key at the front desk.\nTwo people for the box.";
    expect(await row()).toMatchObject({ notes, materials: [{ name: "Name tags" }] });
    expect((await row()).prep).toHaveLength(2);
    expect(await P.savePlaybook(helper, { event_id: past, ...body })).toMatchObject({ ok: true });
    expect((await row()).notes).toBe(notes);
    expect((await (await as(USERS.member)).from("event_playbooks").select("notes").eq("event_id", past).single()).data?.notes).toBe(notes);
    // Emptied on purpose, then back.
    await P.savePlaybook(helper, { event_id: past, notes: "" });
    expect((await row()).notes).toBe("");
    await P.savePlaybook(helper, { event_id: past, notes });
    const { error } = await (await as(USERS.oc)).rpc("save_event_playbook", { event: past, notes: "x".repeat(2001) });
    expect(error?.message).toMatch(/too long/);
  });
});

describe("the debrief, in the event report", () => {
  const report = {
    goals_reached: true,
    went_well: "Great mood",
    could_be_better: "Room too small.",
    verdict: "changes" as const,
    recommendations: " Book the big room 3 weeks ahead. ",
    helpers_recommended: 3,
    contacts: "Ask Tobi at the café.",
  };

  it("is written by the OC with the report, after the list is signed off", async () => {
    expect(await E.saveEventReport(await actionContext(USERS.helper), { event_id: past, ...report })).toMatchObject({ ok: false, error: "forbidden" });
    await admin.from("attendance_lists").upsert({ event_id: past, signed_off_at: new Date().toISOString(), signed_off_by: USERS.oc.email, headcount: 12 }, { onConflict: "event_id" });
    expect(await E.saveEventReport(await actionContext(USERS.oc), { event_id: past, ...report })).toMatchObject({ ok: true });
    const { data } = await admin.from("event_reports").select("verdict, recommendations, helpers_recommended, contacts, could_be_better").eq("event_id", past).single();
    expect(data).toEqual({ verdict: "changes", recommendations: "Book the big room 3 weeks ahead.", helpers_recommended: 3, contacts: "Ask Tobi at the café.", could_be_better: "Room too small." });
  });

  it("refuses an unknown verdict in the database", async () => {
    const { error } = await (await as(USERS.oc)).rpc("save_event_report", { event: past, goals_reached: true, went_well: "x", verdict: "maybe" });
    expect(error?.message).toMatch(/run it again/);
  });

  it("is read by members through event_debriefs(), without the counts or the accessibility note", async () => {
    const member = await as(USERS.member);
    const { data: direct } = await member.from("event_reports").select("event_id").eq("event_id", past);
    expect(direct).toEqual([]);
    const { data, error } = await member.rpc("event_debriefs", { events: [past] });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({ verdict: "changes", went_well: "Great mood", recommendations: "Book the big room 3 weeks ahead." });
    expect(Object.keys(data![0]!)).not.toContain("access_note");
    expect(Object.keys(data![0]!)).not.toContain("intl_participants");
  });
});

describe("the next run", () => {
  it("finds the earlier run's playbook and takes its lists over", async () => {
    const supabase = await as(USERS.volunteer1);
    const { data: ev } = await supabase.from("events").select("id, title, starts_at, format_id").eq("id", next).single();
    const runs = await loadEarlierRuns(supabase, ev!);
    expect(runs.map((r) => r.eventId)).toContain(past);
    expect(runs[0]!.debrief).toMatchObject({ verdict: "changes", went_wrong: "Room too small.", helpers_recommended: 3 });
    const r = await P.savePlaybook(await actionContext(USERS.volunteer1), { event_id: next, materials: runs[0]!.playbook.materials.map((m) => ({ ...m, ready: false })), copied_from: past });
    expect(r).toMatchObject({ ok: true });
    const { data } = await admin.from("event_playbooks").select("copied_from, materials").eq("event_id", next).single();
    expect(data).toMatchObject({ copied_from: past, materials: [{ name: "Name tags", ready: false }] });
  });

  it("still finds the last note and lists when later teams left only a debrief", async () => {
    for (const days of [2, 3, 4]) {
      const id = (await createEvent({ title: "Playbook night", starts_at: hoursFromNow(24 * days), oc: USERS.oc })).id;
      created.push(id);
      await admin.from("events").update({ format_id: format }).eq("id", id);
      const { error } = await admin.from("event_reports").insert({ event_id: id, intl_participants: 1, local_participants: 0, organizers: 1, goals_reached: true, went_well: "Fine" });
      if (error) throw error;
    }
    const supabase = await as(USERS.volunteer1);
    const { data: ev } = await supabase.from("events").select("id, title, starts_at, format_id").eq("id", next).single();
    const runs = await loadEarlierRuns(supabase, ev!);
    expect(runs).toHaveLength(4);
    expect(notesSource(runs)?.eventId).toBe(past);
    expect(listSource(runs)?.eventId).toBe(past);
  });
});
