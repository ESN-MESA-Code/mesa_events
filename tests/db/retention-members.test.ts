// Retention of members' records (2026-12-22, migration 20261222000500): what
// the privacy notice promises is deleted every night – settled claims and
// their receipts after the tenth calendar year, reliability notes and
// drop-out reasons after a year, block list entries a year after removal.
// Records are backdated here; anything recent stays.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USERS, admin, createEvent, hoursFromNow } from "../helpers/local";
import { actionContext } from "./actionContext";
import * as H from "@/lib/actions/handin";
import { berlinDate } from "@/lib/dates";

const YEAR = 365 * 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
let eventId: string;
const assignment = async (profileId: string) => (await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", profileId).single()).data!.id;

async function claim() {
  const r = await H.registerReceipt(await actionContext(USERS.volunteer2), { event_id: eventId, kind: "ticket", vendor: "Retention test", amount_cents: 500, purchased_on: berlinDate(new Date().toISOString()) });
  if (!r.ok) throw new Error(r.message);
  return (await admin.from("reimbursements").select("id, receipt_id").eq("id", r.data.claim_id).single()).data!;
}

beforeAll(async () => {
  eventId = (await createEvent({ title: "Retention test", starts_at: hoursFromNow(-3), oc: USERS.oc, helpers: [USERS.volunteer2, USERS.helper], helpers_needed: 2 })).id;
});
afterAll(async () => {
  await admin.from("volunteer_blacklist").delete().eq("reason", "Retention test");
  await admin.from("reimbursements").delete().eq("event_id", eventId);
  await admin.from("receipts").delete().eq("event_id", eventId);
  await admin.from("events").delete().eq("id", eventId);
});

describe("delete_expired_member_records", () => {
  it("deletes what is past its period and keeps everything recent", async () => {
    const old = await claim();
    const recent = await claim();
    const open = await claim();
    const settled = ago(12 * YEAR); // the period runs from the end of the year
    expect((await admin.from("reimbursements").update({ status: "paid", paid_at: settled, approved_cents: 500 }).eq("id", old.id)).error).toBeNull();
    expect((await admin.from("reimbursements").update({ status: "paid", paid_at: new Date().toISOString(), approved_cents: 500 }).eq("id", recent.id)).error).toBeNull();

    const helperA = await assignment(USERS.volunteer2.id);
    const helperB = await assignment(USERS.helper.id);
    expect((await admin.from("attendance_reports").insert([
      { assignment_id: helperA, event_id: eventId, profile_id: USERS.volunteer2.id, outcome: "no_show", reported_by: USERS.oc.email, reported_at: ago(1.1 * YEAR) },
      { assignment_id: helperB, event_id: eventId, profile_id: USERS.helper.id, outcome: "late", reported_by: USERS.oc.email, reported_at: ago(0) },
    ])).error).toBeNull();
    expect((await admin.from("assignment_drop_reasons").insert([
      { assignment_id: helperA, event_id: eventId, reason: "Retention test – old", created_at: ago(1.1 * YEAR) },
      { assignment_id: helperB, event_id: eventId, reason: "Retention test – new", created_at: ago(0) },
    ])).error).toBeNull();
    expect((await admin.from("volunteer_blacklist").insert([
      { profile_id: USERS.volunteer2.id, reason: "Retention test", added_by: USERS.hr.email, added_at: ago(2 * YEAR), removed_at: ago(1.1 * YEAR), removed_by: USERS.hr.email },
      { profile_id: USERS.volunteer2.id, reason: "Retention test", added_by: USERS.hr.email, added_at: ago(0.5 * YEAR), removed_at: ago(0.2 * YEAR), removed_by: USERS.hr.email },
    ])).error).toBeNull();

    const { data, error } = await admin.rpc("delete_expired_member_records", {});
    expect(error).toBeNull();
    expect(data).toMatchObject({ claims: expect.any(Number), receipts: expect.any(Number) });

    const claims = (await admin.from("reimbursements").select("id").eq("event_id", eventId)).data!.map((c) => c.id);
    expect(claims.sort()).toEqual([recent.id, open.id].sort());
    const receipts = (await admin.from("receipts").select("id").eq("event_id", eventId)).data!.map((r) => r.id);
    expect(receipts).not.toContain(old.receipt_id);
    expect(receipts).toEqual(expect.arrayContaining([recent.receipt_id, open.receipt_id]));
    expect((await admin.from("attendance_reports").select("profile_id").eq("event_id", eventId)).data).toEqual([{ profile_id: USERS.helper.id }]);
    expect((await admin.from("assignment_drop_reasons").select("reason").eq("event_id", eventId)).data).toEqual([{ reason: "Retention test – new" }]);
    expect((await admin.from("volunteer_blacklist").select("id").eq("reason", "Retention test")).data).toHaveLength(1);
  });

  it("members cannot run it", async () => {
    const { as } = await import("../helpers/local");
    expect((await (await as(USERS.admin)).rpc("delete_expired_member_records", {})).error).not.toBeNull();
  });
});
