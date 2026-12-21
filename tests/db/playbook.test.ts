// The event's playbook (2026-12-21): its OC, helpers and the Events team
// write it, members read it; the lists are cleaned and sorted; the facts
// come without names; the next run of the format finds it.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SERVICE_ROLE_KEY, SUPABASE_URL, USERS, admin, as, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as P from "@/lib/actions/playbook";
import { coercePlaybook, loadEarlierRuns, type PlaybookFacts } from "@/lib/playbook";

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
  verdict: "changes" as const,
  went_well: " Great mood ",
  went_wrong: "Room too small.",
  recommendations: "Book the big room 3 weeks ahead.",
  materials: [{ name: "Name tags", qty: "40", note: "", ready: true }, { name: " ", qty: "", note: "", ready: false }],
  prep: [
    { task: "Buy snacks", lead_days: 1, done: true },
    { task: "Book the room", lead_days: 21, done: false },
  ],
  helpers_recommended: 3,
};

describe("writing the playbook", () => {
  it("lets the OC and helpers write, not other members", async () => {
    expect(await P.savePlaybook(await actionContext(USERS.member), { event_id: past, ...body })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await P.savePlaybook(await actionContext(USERS.helper), { event_id: past, ...body })).toMatchObject({ ok: true });
    const { data } = await admin.from("event_playbooks").select("*").eq("event_id", past).single();
    const p = coercePlaybook(data as unknown as Record<string, unknown>);
    expect(p.went_well).toBe("Great mood");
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
    const { data } = await (await as(USERS.member)).from("event_playbooks").select("recommendations").eq("event_id", past).single();
    expect(data?.recommendations).toBe(body.recommendations);
    const { data: facts, error } = await (await as(USERS.member)).rpc("event_playbook_facts", { event: past });
    expect(error).toBeNull();
    const f = facts as unknown as PlaybookFacts;
    expect(f).toMatchObject({ ocs: 1, helpers: 1, spent_cents: 0, rating: null });
    expect(JSON.stringify(f)).not.toContain(USERS.oc.email);
  });
});

describe("the next run", () => {
  it("finds the earlier run's playbook and takes its lists over", async () => {
    const supabase = await as(USERS.volunteer1);
    const { data: ev } = await supabase.from("events").select("id, title, starts_at, format_id").eq("id", next).single();
    const runs = await loadEarlierRuns(supabase, ev!);
    expect(runs.map((r) => r.eventId)).toContain(past);
    const r = await P.savePlaybook(await actionContext(USERS.volunteer1), { event_id: next, materials: runs[0]!.playbook.materials.map((m) => ({ ...m, ready: false })), copied_from: past });
    expect(r).toMatchObject({ ok: true });
    const { data } = await admin.from("event_playbooks").select("copied_from, materials").eq("event_id", next).single();
    expect(data).toMatchObject({ copied_from: past, materials: [{ name: "Name tags", ready: false }] });
  });
});
