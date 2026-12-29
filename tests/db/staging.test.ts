// The staging demo data (lib/staging/seed.ts) against the local stack: it
// runs twice cleanly, every status the brief lists exists afterwards, the
// demo members can sign in only with their derived password, and the
// database functions behind it refuse anyone but the service role, any
// address but a demo one and – the wipe – any database not marked as a demo
// database. Afterwards the local database is as before (tests/helpers/stagingState.ts).
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ANON_KEY, SUPABASE_URL, USERS, admin, anonClient, clientWithToken, signedJwt } from "../helpers/local";
import { LOCAL_SEED, demoState, restoreDemoState, type DemoState } from "../helpers/stagingState";
import { seedStaging, stagingTag, type SeedSummary } from "@/lib/staging/seed";
import { DEMO_PEOPLE, PERSONAS, demoEmail, person } from "@/lib/staging/people";
import { demoPassword } from "@/lib/staging/password";
import { createPracticeAccount, practiceEventOf, practiceMembers, practiceTag } from "@/lib/staging/practice";
import { isValidIban } from "@/lib/reimbursement";
import { createClient } from "@supabase/supabase-js";

const TAG = stagingTag("esnmesa.org");
let before: DemoState;
let first: SeedSummary;
let second: SeedSummary;
let eventIds: string[] = [];

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

beforeAll(async () => {
  before = await demoState(admin);
  first = await seedStaging(admin, LOCAL_SEED);
  second = await seedStaging(admin, LOCAL_SEED);
  eventIds = (await rows(admin.from("events").select("id").eq("created_by", TAG).eq("source", "platform"))).map((e) => (e as { id: string }).id);
}, 120_000);

afterAll(async () => {
  await restoreDemoState(admin, before);
}, 120_000);

describe("seed:staging", () => {
  it("runs twice cleanly: the second run replaces the first", async () => {
    expect(second.removed).toBe(first.events + first.history);
    expect(second).toEqual({ ...first, removed: second.removed });
    expect(eventIds.length).toBe(first.events);
    // Small on purpose (round 2026-12-19): four months, about 35 events.
    expect(first.events).toBeGreaterThanOrEqual(25);
    expect(first.events).toBeLessThanOrEqual(45);
    const profiles = await rows(admin.from("profiles").select("id").like("email", "%.demo@esnmesa.org"));
    expect(profiles.length).toBe(DEMO_PEOPLE.length);
    // No leftovers from the first run: one space per event that has one, one list each.
    const spaces = await rows(admin.from("events").select("chat_space_name").in("id", eventIds).not("chat_space_name", "is", null));
    const fakeSpaces = await rows(admin.from("fake_chat_spaces").select("name").like("name", "spaces/DEMO%"));
    expect(fakeSpaces.length).toBe(spaces.length);
    const lists = await rows(admin.from("attendance_lists").select("event_id").in("event_id", eventIds));
    expect(lists.length).toBe(eventIds.length);
  });

  it("no event without its place in Drive: nobody would be asked for it (2026-12-29)", async () => {
    const all = await rows(admin.from("events").select("title, event_workspaces!event_workspaces_event_id_fkey(series_id)").eq("created_by", TAG).eq("source", "platform").not("status", "in", "(cancelled,dropped)"));
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((e) => !([e.event_workspaces].flat()[0] as { series_id: string | null } | undefined)?.series_id).map((e) => e.title)).toEqual([]);
  });

  it("has every cycle phase: last month done, now, next (adjusting), after (form open)", () => {
    expect(Object.values(first.cycles)).toEqual(["confirmed", "confirmed", "allocated", "form_open"]);
  });

  it("has every event status, a decided and a waiting under-staffed event, a reopenable cancellation", async () => {
    for (const s of ["scheduled", "confirmed", "understaffed", "cancelled", "completed", "dropped"]) expect(first.eventStatuses[s], s).toBeGreaterThan(0);
    const events = await rows(admin.from("events").select("status, starts_at, understaffed_decision, cancelled_at").in("id", eventIds));
    expect(events.some((e) => e.status === "confirmed" && e.understaffed_decision === "run")).toBe(true);
    expect(events.some((e) => e.status === "understaffed" && !e.understaffed_decision)).toBe(true);
    // Reopenable: cancelled and not started yet.
    expect(events.some((e) => e.status === "cancelled" && Date.parse(e.starts_at) > Date.now())).toBe(true);
    // Happening today.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
    expect(events.filter((e) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(e.starts_at)) === today).length).toBeGreaterThanOrEqual(2);
    const types = await rows(admin.from("events").select("type").in("id", eventIds));
    expect(new Set(types.map((t) => t.type))).toEqual(new Set(["standard", "special", "day_trip", "weekend_trip"]));
  });

  it("has ideas in every state", () => {
    for (const s of ["proposed", "accepted", "rejected", "merged"]) expect(first.ideaStatuses[s], s).toBeGreaterThan(0);
  });

  it("has volunteer answers with ranks and times, the allocation with manual moves, drop-outs with reasons and claimed slots", async () => {
    const choices = await rows(admin.from("volunteer_choices").select("oc_rank, helper_rank").in("event_id", eventIds));
    // The five levels (round 2026-11-03), not just the old three.
    expect(choices.some((c) => c.oc_rank === 1) && [3, 4, 5].every((r) => choices.some((c) => c.helper_rank === r))).toBe(true);
    const assignments = await rows(admin.from("assignments").select("source, status").in("event_id", eventIds));
    for (const s of ["auto", "manual", "replacement", "proposer"]) expect(assignments.some((a) => a.source === s), s).toBe(true);
    expect(assignments.some((a) => a.status === "dropped_out")).toBe(true);
    const reasons = await rows(admin.from("assignment_drop_reasons").select("reason").in("event_id", eventIds));
    expect(reasons.length).toBeGreaterThanOrEqual(3);
  });

  it("has descriptions in every stage, late and missed ones", async () => {
    for (const s of ["draft", "changes_requested", "submitted", "approved", "published"]) expect(first.descriptionStages[s], s).toBeGreaterThan(0);
    const reviews = await rows(admin.from("reviews").select("decision, comment").in("event_id", eventIds));
    expect(reviews.some((r) => r.decision === "changes_requested" && r.comment.length > 20)).toBe(true);
    // As the Comms persona sees them.
    const comms = person("sofia");
    const db = await clientWithToken(signedJwt({ sub: comms.id, email: demoEmail(comms, "esnmesa.org") }));
    const overview = await rows(db.rpc("description_overview"));
    const mine = overview.filter((o) => eventIds.includes(o.event_id));
    expect(mine.some((o) => o.status === "missing")).toBe(true);
    expect(mine.some((o) => o.late)).toBe(true);
    expect(mine.some((o) => o.missed)).toBe(true);
  });

  it("has attendance lists, signed off and open", async () => {
    const lists = await rows(admin.from("attendance_lists").select("signed_off_at, headcount").in("event_id", eventIds));
    expect(lists.filter((l) => l.signed_off_at && l.headcount! > 0).length).toBeGreaterThanOrEqual(10);
    const participants = await rows(admin.from("participants").select("entry_method").in("event_id", eventIds));
    expect(participants.length).toBeGreaterThan(300);
    expect(participants.some((p) => p.entry_method === "kiosk")).toBe(true);
    const stats = await rows(admin.from("event_stats").select("question").in("event_id", eventIds));
    expect(new Set(stats.map((s) => s.question)).size).toBe(4);
  });

  it("has the hand-in: Drive folders and photo counts, reports, ESN Activities in every status", async () => {
    const folders = await rows(admin.from("event_photo_folders").select("photo_count").in("event_id", eventIds));
    expect(folders.some((f) => f.photo_count === 0) && folders.some((f) => f.photo_count! > 50)).toBe(true);
    const reports = await rows(admin.from("event_reports").select("event_id").in("event_id", eventIds));
    const uploads = await rows(admin.from("esn_uploads").select("event_id, via").in("event_id", eventIds));
    expect(uploads.some((u) => u.via === "script") && uploads.some((u) => u.via === "manual")).toBe(true);
    // Ready to upload: a report but no upload; not ready: past and no report.
    expect(reports.some((r) => !uploads.some((u) => u.event_id === r.event_id))).toBe(true);
    const past = await rows(admin.from("events").select("id").in("id", eventIds).eq("status", "completed"));
    expect(past.some((e) => !reports.some((r) => r.event_id === e.id))).toBe(true);
  });

  it("has claims in every status, batches paid and open, a pre-approval, trip budgets, an early payout above €100", async () => {
    for (const s of ["not_submitted", "beleg_received", "checked", "paid", "rejected"]) expect(first.claimStatuses[s], s).toBeGreaterThan(0);
    const claims = await rows(admin.from("reimbursements").select("id, status, early_payout, approved_cents, batch_id, payout_method").in("event_id", eventIds));
    expect(claims.some((c) => c.early_payout && c.status === "paid" && c.approved_cents! > 10_000)).toBe(true);
    const batches = await rows(admin.from("payout_batches").select("id, status").in("id", claims.map((c) => c.batch_id).filter(Boolean) as string[]));
    expect(batches.some((b) => b.status === "paid") && batches.some((b) => b.status === "open")).toBe(true);
    const pre = await rows(admin.from("preapprovals").select("status").in("event_id", eventIds));
    expect(new Set(pre.map((p) => p.status))).toEqual(new Set(["requested", "approved", "rejected"]));
    // The trips' social-activities money is a line of their budgets (round 2026-12-21).
    const lines = await rows(admin.from("event_budgets").select("costs").in("event_id", eventIds));
    expect(lines.filter((b) => JSON.stringify(b.costs).includes('"covers":"social_ancillary"')).length).toBeGreaterThanOrEqual(2);
    // Payout details only while open, official example IBANs only.
    const details = await rows(admin.from("payout_details").select("reimbursement_id, iban, paypal_email").in("reimbursement_id", claims.map((c) => c.id)));
    expect(details.length).toBeGreaterThan(0);
    for (const d of details) {
      const claim = claims.find((c) => c.id === d.reimbursement_id)!;
      expect(["paid", "rejected"]).not.toContain(claim.status);
      if (d.iban) expect(isValidIban(d.iban), d.iban).toBe(true);
      if (d.paypal_email) expect(d.paypal_email).toMatch(/@example\.com$/);
    }
  });

  it("has an outbox (Chat spaces, messages, direct messages) and a natural activity log", async () => {
    const messages = await rows(admin.from("fake_chat_messages").select("space, text, pinned, card").or("space.like.spaces/DEMO%,space.like.dm:%.demo@esnmesa.org"));
    expect(messages.some((m) => m.text.includes("This is the space for"))).toBe(true);
    expect(messages.some((m) => m.text.includes("<users/all>"))).toBe(true);
    expect(messages.some((m) => m.space.startsWith("dm:"))).toBe(true);
    // Exactly one pinned status message, with its card, in every event space.
    const spaces = [...new Set(messages.filter((m) => m.space.startsWith("spaces/")).map((m) => m.space))];
    for (const space of spaces) expect(messages.filter((m) => m.space === space && m.pinned && m.card), space).toHaveLength(1);
    const log = await rows(admin.from("activity_log").select("actor_email, at").in("event_id", eventIds));
    expect(log.length).toBeGreaterThan(200);
    expect(log.every((l) => Date.parse(l.at) <= Date.now() + 1000)).toBe(true);
    expect(log.filter((l) => l.actor_email?.endsWith(".demo@esnmesa.org")).length).toBeGreaterThan(100);
  });

  it("has pretix links and the advertising to-do list: done, open, overdue, one without an event (round 2026-12-19)", async () => {
    const linked = await rows(admin.from("events").select("id").in("id", eventIds).not("pretix_url", "is", null));
    expect(linked.length).toBeGreaterThanOrEqual(3);
    const todos = await rows(admin.from("comms_todos").select("event_id, done_at, due_at").or(`event_id.in.(${eventIds.join(",")}),event_id.is.null`));
    expect(todos.some((t) => t.done_at)).toBe(true);
    expect(todos.some((t) => !t.done_at && Date.parse(t.due_at) < Date.now())).toBe(true);
    expect(todos.some((t) => !t.done_at && Date.parse(t.due_at) > Date.now())).toBe(true);
    expect(todos.some((t) => t.event_id === null)).toBe(true);
  });

  it("has event budgets in every state and room requests booked, waiting and declined (round 2026-12-19)", async () => {
    const budgets = await rows(admin.from("event_budgets").select("status").in("event_id", eventIds));
    expect(new Set(budgets.map((b) => b.status))).toEqual(new Set(["approved", "submitted", "discussing", "declined", "draft"]));
    const rooms = await rows(admin.from("room_requests").select("status").in("event_id", eventIds));
    expect(new Set(rooms.map((r) => r.status))).toEqual(new Set(["booked", "requested", "declined"]));
  });

  it("has history from the bot archive for \"Get inspired\"", async () => {
    expect(first.history).toBeGreaterThanOrEqual(10);
    const history = await rows(admin.from("events").select("title, status, cycle_id").eq("created_by", TAG).eq("source", "bot_archive"));
    expect(history.length).toBe(first.history);
    expect(history.every((h) => h.status === "completed" && h.cycle_id === null)).toBe(true);
    // The same event in several years: "+N earlier".
    expect(history.filter((h) => h.title === "Pub Quiz Night").length).toBeGreaterThanOrEqual(2);
  });

  it("has categories and formats on the planned events and the history (round 2026-11-01)", async () => {
    const events = await rows(admin.from("events").select("category_id, format_id").in("id", eventIds));
    expect(events.filter((e) => e.category_id).length / events.length).toBeGreaterThan(0.8);
    const history = await rows(admin.from("events").select("category_id, format_id").eq("created_by", TAG).eq("source", "bot_archive"));
    expect(history.every((h) => h.category_id)).toBe(true);
    // Pub Quiz Night ran in several years, and runs of the planned events join the history's.
    expect(history.filter((h) => h.format_id).length).toBeGreaterThanOrEqual(3);
    const ideas = await rows(admin.from("event_ideas").select("category_id").in("proposer_id", DEMO_PEOPLE.map((p) => p.id)));
    expect(ideas.some((i) => i.category_id)).toBe(true);
  });

  it("has the OC persona's own work: a description to write (deadline ahead), one sent back, one with Comms", async () => {
    const chloe = person("chloe").id;
    const mine = await rows(admin.from("assignments").select("event_id").eq("profile_id", chloe).eq("role", "oc").eq("status", "active").in("event_id", eventIds));
    const events = await rows(admin.from("events").select("id, starts_at, status, cycle_id").in("id", mine.map((m) => m.event_id)));
    const descriptions = await rows(admin.from("descriptions").select("event_id, status").in("event_id", events.map((e) => e.id)));
    const coming = events.filter((e) => Date.parse(e.starts_at) > Date.now() && e.status !== "cancelled");
    const stage = (id: string) => descriptions.find((d) => d.event_id === id)?.status ?? "none";
    expect(coming.some((e) => stage(e.id) === "none")).toBe(true);
    expect(coming.some((e) => stage(e.id) === "changes_requested")).toBe(true);
    expect(coming.some((e) => stage(e.id) === "submitted")).toBe(true);
    // pg_cron cancels events whose description was never submitted once their month's deadline passed: none of the seed's may qualify.
    const cycles = await rows(admin.from("planning_cycles").select("id, description_deadline").eq("created_by", TAG));
    const all = await rows(admin.from("events").select("id, starts_at, status, cycle_id").in("id", eventIds));
    const submitted = await rows(admin.from("descriptions").select("event_id, submitted_at").in("event_id", eventIds));
    const doomed = all.filter((e) => {
      const deadline = cycles.find((c) => c.id === e.cycle_id)?.description_deadline;
      return deadline && Date.parse(deadline) <= Date.now() && ["confirmed", "understaffed"].includes(e.status) && Date.parse(e.starts_at) > Date.now() && !submitted.find((d) => d.event_id === e.id)?.submitted_at;
    });
    expect(doomed).toEqual([]);
  });

  it("has internal events of every kind, staffed and open, cancelled and full", async () => {
    const internal = await rows(admin.from("internal_events").select("id, kind, status, starts_at, capacity").like("created_by", "%.demo@esnmesa.org"));
    for (const k of ["internal", "stammtisch", "tuesday_talk", "board_meeting", "office_hour"]) expect(internal.some((e) => e.kind === k), k).toBe(true);
    expect(internal.some((e) => e.status === "cancelled")).toBe(true);
    const people = await rows(admin.from("internal_event_people").select("internal_event_id, role").in("internal_event_id", internal.map((e) => e.id)));
    const coming = internal.filter((e) => e.kind === "office_hour" && e.status === "scheduled" && Date.parse(e.starts_at) > Date.now());
    const staffed = (id: string) => people.filter((p) => p.internal_event_id === id && p.role !== "attendee").length;
    expect(coming.some((e) => staffed(e.id) === 2) && coming.some((e) => staffed(e.id) === 0)).toBe(true);
    const full = internal.filter((e) => e.capacity && people.filter((p) => p.internal_event_id === e.id && p.role === "attendee").length >= e.capacity);
    expect(full.length).toBeGreaterThan(0);
    // An office hour running now, for the cash box and ESNcard counting.
    expect(internal.some((e) => e.kind === "office_hour" && Date.parse(e.starts_at) <= Date.now() && Date.parse(e.starts_at) > Date.now() - 2 * 3_600_000)).toBe(true);
  });

  it("has cash boxes with history and reports in every state", async () => {
    const reports = await rows(admin.from("cash_reports").select("id, opening_cents, closing_cents, closed_at, checked_at, event_id, internal_event_id"));
    expect(reports.some((r) => r.closing_cents === null)).toBe(true);
    expect(reports.some((r) => r.closing_cents !== null && !r.closed_at)).toBe(true);
    expect(reports.some((r) => r.closed_at && !r.checked_at)).toBe(true);
    expect(reports.some((r) => r.checked_at)).toBe(true);
    expect(reports.some((r) => r.event_id) && reports.some((r) => r.internal_event_id)).toBe(true);
    const changes = await rows(admin.from("cash_box_changes").select("kind"));
    for (const k of ["in", "out", "recount", "report"]) expect(changes.some((c) => c.kind === k), k).toBe(true);
    expect((await rows(admin.from("cash_boxes").select("id").not("removed_at", "is", null))).length).toBeGreaterThan(0);
  });

  it("has a member per role, a newcomer who has not accepted the rules", async () => {
    const roles = await rows(admin.from("role_members").select("role").like("email", "%.demo@esnmesa.org"));
    expect(new Set(roles.map((r) => r.role))).toEqual(new Set(["events", "comms", "finance", "executive", "board", "hr", "newbie", "admin"]));
    const noor = demoEmail(person("noor"), "esnmesa.org");
    expect((await rows(admin.from("organiser_acknowledgements").select("email").eq("email", noor))).length).toBe(0);
  });

  it("has appreciation: the flag on, visibility choices, Sugar notes in every state, reactions, participants' thanks and ratings (2026-12-13)", async () => {
    expect((await rows(admin.from("app_settings").select("value").eq("key", "appreciation")))[0]?.value).toBe(true);
    const ids = DEMO_PEOPLE.map((p) => p.id);
    const profiles = await rows(admin.from("profiles").select("visibility_screens, onboarding_completed_at").in("id", ids));
    expect(profiles.some((p) => p.onboarding_completed_at) && profiles.some((p) => !p.onboarding_completed_at)).toBe(true);
    expect(new Set(profiles.map((p) => p.visibility_screens))).toEqual(new Set(["public", "members", "hidden"]));
    const notes = await rows(admin.from("sugar_notes").select("source, status, visibility, is_anonymous, drawing_svg, recipient_team").in("event_id", eventIds));
    const all = [...notes, ...(await rows(admin.from("sugar_notes").select("source, status, visibility, is_anonymous, drawing_svg, recipient_team").is("event_id", null).in("author_member_id", ids)))];
    expect(new Set(all.map((n) => n.status))).toEqual(new Set(["visible", "pending", "reported"]));
    expect(all.some((n) => n.visibility === "private") && all.some((n) => n.drawing_svg) && all.some((n) => n.recipient_team) && all.some((n) => n.is_anonymous)).toBe(true);
    expect(all.some((n) => n.source === "participant")).toBe(true);
    expect(first.appreciation.reactions).toBeGreaterThan(20);
    const feedback = await rows(admin.from("event_feedback").select("verified, rating").in("event_id", eventIds));
    expect(feedback.some((f) => f.verified) && feedback.some((f) => !f.verified)).toBe(true);
    expect((await rows(admin.from("participants").select("id").in("event_id", eventIds).not("attendee_key", "is", null))).length).toBeGreaterThan(100);
  });
});

describe("demo members", () => {
  it("sign in with the derived password only (the seeded local password does not work)", async () => {
    const email = demoEmail(person(PERSONAS.find((p) => p.key === "events")!.person), "esnmesa.org");
    const auth = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } }).auth;
    expect((await auth.signInWithPassword({ email, password: "local-test-password" })).error).not.toBeNull();
    const ok = await auth.signInWithPassword({ email, password: demoPassword(email, LOCAL_SEED.serviceRoleKey) });
    expect(ok.error).toBeNull();
    expect(ok.data.user?.app_metadata.provider).toBe("google");
  });

  it("can only be created by the service role, and only with demo addresses", async () => {
    const args = (email: string) => ({ user_id: "d5000000-0000-4000-8000-0000000000ff", user_email: email, user_name: "X", user_password: "x".repeat(40) });
    const member = await clientWithToken(signedJwt({ sub: USERS.admin.id, email: USERS.admin.email }));
    expect((await member.rpc("staging_upsert_demo_user", args("someone.demo@esnmesa.org"))).error?.code).toBe("42501");
    expect((await anonClient().rpc("staging_upsert_demo_user", args("someone.demo@esnmesa.org"))).error).not.toBeNull();
    for (const email of ["events@esnmesa.org", "demo@esnmesa.org", "someone.demo@other.org", "someone.demox@esnmesa.org"]) {
      const { error } = await admin.rpc("staging_upsert_demo_user", args(email));
      expect(error?.message, email).toMatch(/Only demo addresses/);
    }
    expect((await admin.rpc("staging_upsert_demo_user", { ...args("someone.demo@esnmesa.org"), user_password: "short" })).error?.message).toMatch(/at least 32/);
  });
});

describe("practice accounts (workshops)", () => {
  it("each get their own event as OC, sign in, go back to that event, and the seed's clean-up removes them", async () => {
    const opts = { serviceRoleKey: LOCAL_SEED.serviceRoleKey, domain: "esnmesa.org" };
    const a = await createPracticeAccount(admin, { ...opts, name: "  Ana\u0007  Maria " });
    const b = await createPracticeAccount(admin, opts);
    expect(a.email).not.toBe(b.email);
    expect(a.email).toMatch(/^practice-\d{2}\.demo@esnmesa\.org$/);
    expect(a.eventId).not.toBe(b.eventId);

    const profiles = await rows(admin.from("profiles").select("id, email, full_name").in("email", [a.email, b.email]));
    const pa = (profiles as Array<{ id: string; email: string; full_name: string }>).find((p) => p.email === a.email)!;
    expect(pa.full_name).toBe("Ana Maria (practice)");
    expect((profiles as Array<{ email: string; full_name: string }>).find((p) => p.email === b.email)!.full_name).toMatch(/^Workshop guest \d{2}$/);

    // Their event: next month's demo cycle, they are the OC with two helpers, no description yet.
    const [event] = (await rows(admin.from("events").select("id, title, created_by, cycle_id, planning_cycles(created_by)").eq("id", a.eventId))) as Array<{
      title: string; created_by: string; planning_cycles: { created_by: string } | null;
    }>;
    expect(event!.created_by).toBe(practiceTag("esnmesa.org"));
    expect(event!.planning_cycles?.created_by).toBe(TAG);
    expect(event!.title).toMatch(/– practice \d{2}$/);
    const roster = (await rows(admin.from("assignments").select("profile_id, role, status").eq("event_id", a.eventId))) as Array<{ profile_id: string; role: string; status: string }>;
    expect(roster.filter((r) => r.role === "oc").map((r) => r.profile_id)).toEqual([pa.id]);
    expect(roster.filter((r) => r.role === "helper" && r.status === "active")).toHaveLength(2);
    expect(await rows(admin.from("descriptions").select("event_id").eq("event_id", a.eventId))).toHaveLength(0);
    expect(await practiceEventOf(admin, pa.id, "esnmesa.org")).toBe(a.eventId);

    // They sign in with the derived password; once they accepted the confidentiality rules (the app's first
    // step, as for every new member), they see their event.
    const auth = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
    const signedIn = await auth.auth.signInWithPassword({ email: a.email, password: a.password });
    expect(signedIn.error).toBeNull();
    expect((await auth.from("events").select("id").eq("id", a.eventId)).data).toHaveLength(0);
    const version = (await admin.rpc("confidentiality_version")).data as string;
    expect((await admin.from("organiser_acknowledgements").insert({ email: a.email, version })).error).toBeNull();
    const own = await auth.from("events").select("id").eq("id", a.eventId);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    // Mission 04: an expense not for an event. The clean-up stopped at such an account (2026-12-26).
    const expense = await auth.rpc("register_general_receipt", { vendor: "Edeka", amount_cents: 640, purchased_on: new Date().toISOString().slice(0, 10), description: "Snacks for the office" });
    expect(expense.error).toBeNull();

    // The clean-up every seed (and "Reset demo data") runs removes both, accounts included.
    await seedStaging(admin, LOCAL_SEED);
    expect(await practiceMembers(admin, "esnmesa.org")).toEqual([]);
    expect(await rows(admin.from("events").select("id").in("id", [a.eventId, b.eventId]))).toHaveLength(0);
    expect((await admin.auth.admin.getUserById(pa.id)).data.user).toBeNull();
  }, 120_000);
});

describe("the wipe (Reset demo data)", () => {
  it("is for the service role only", async () => {
    const member = await clientWithToken(signedJwt({ sub: USERS.admin.id, email: USERS.admin.email }));
    expect((await member.rpc("staging_wipe")).error?.code).toBe("42501");
    expect((await anonClient().rpc("staging_wipe")).error).not.toBeNull();
    expect((await member.rpc("staging_wipe_plan")).error?.code).toBe("42501");
  });

  it("has a decision for every table", async () => {
    const plan = await rows(admin.rpc("staging_wipe_plan"));
    expect(plan.filter((p) => p.action === "unlisted").map((p) => p.table_name)).toEqual([]);
    expect(plan.find((p) => p.table_name === "profiles")?.action).toBe("keep");
    expect(plan.find((p) => p.table_name === "events")?.action).toBe("wipe");
  });

  // Inside a transaction that is rolled back, straight in the database
  // container: nothing is lost on the shared local stack.
  /** The database behind the API the tests use, never another stack's (as in driveSeriesScript.test.ts). */
  const container = spawnSync("docker", ["ps", "--filter", `publish=${Number(new URL(SUPABASE_URL).port) + 1}`, "--format", "{{.Names}}"], { encoding: "utf8" }).stdout?.trim() ?? "";
  const psql = (sql: string) => spawnSync("docker", ["exec", "-i", container, "psql", "-q", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-tA"], { input: sql, encoding: "utf8" });
  const docker = /^supabase_db_[\w-]+$/.test(container);

  it.skipIf(!docker)("empties the workflow tables and keeps members (rolled back)", () => {
    const res = psql(`begin;
      set local lock_timeout = '10s';
      select public.staging_wipe() is not null;
      select (select count(*) from public.events) || ',' || (select count(*) from public.jobs) || ',' || (select count(*) from public.profiles where email like '%.demo@esnmesa.org') || ',' || (select count(*) from public.reimbursement_policies) || ',' || (select count(*) from public.role_members where email like '%.demo@esnmesa.org');
      rollback;`);
    expect(res.stderr).toBe("");
    const [, counts] = res.stdout.trim().split("\n");
    const [events, jobs, demoProfiles, policies, demoRoles] = counts!.split(",").map(Number);
    expect([events, jobs, demoRoles]).toEqual([0, 0, 0]);
    expect(demoProfiles).toBe(DEMO_PEOPLE.length);
    expect(policies).toBe(1);
  });

  it.skipIf(!docker)("refuses a database that is not marked as a demo database (rolled back)", () => {
    const res = psql(`begin;
      delete from private.config where key = 'environment';
      select public.staging_wipe();
      rollback;`);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/Not a demo database/);
    const upsert = psql(`begin;
      update private.config set value = 'production' where key = 'environment';
      select public.staging_upsert_demo_user('d5000000-0000-4000-8000-0000000000ff', 'x.demo@esnmesa.org', 'X', repeat('x', 40));
      rollback;`);
    expect(upsert.stderr).toMatch(/Not a demo database/);
  });
});
