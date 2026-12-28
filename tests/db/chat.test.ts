// Chat spaces through the jobs queue (database-backed fake Chat client), and
// roster changes: dropouts, open slots, claiming.
import { refreshStatus, statusThread } from "@/lib/jobs/chatStatus";
import type { ChatClient } from "@/lib/google/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USERS, admin, as, createCycle, createEvent, daysFromNow, type SeedUser } from "../helpers/local";
import { actionContext } from "./actionContext";
import { runDueJobs, type JobDeps } from "@/lib/jobs/runner";
import { HANDLERS } from "@/lib/jobs/handlers";
import { googleClients } from "@/lib/google";
import { MemoryChatClient, MemoryDirectoryClient, DbCalendarClient, MemoryDriveClient } from "@/lib/google/fakes";
import * as R from "@/lib/actions/roster";
import * as P from "@/lib/actions/planning";
import * as D from "@/lib/actions/descriptions";

const deps: JobDeps = { admin, google: googleClients(admin, { GOOGLE_MODE: "fake" }), env: {}, baseUrl: "https://events.example" };
const runJobs = () => runDueJobs(deps, HANDLERS, { worker: "chat-test" });

async function space(eventId: string) {
  const { data: ev } = await admin.from("events").select("chat_space_name, chat_space_url, status").eq("id", eventId).single();
  const name = ev!.chat_space_name!;
  const [{ data: s }, { data: members }, { data: messages }] = await Promise.all([
    admin.from("fake_chat_spaces").select("*").eq("name", name).single(),
    admin.from("fake_chat_members").select("email").eq("space", name).order("email"),
    admin.from("fake_chat_messages").select("name, text, edits, pinned, card").eq("space", name).order("created_at"),
  ]);
  // The staging demo's team members (seed:staging on the local stack) are invited too: only the test accounts count here.
  return { event: ev!, space: s!, members: members!.map((m) => m.email).filter((e) => !e.endsWith(".demo@esnmesa.org")), messages: messages! };
}

describe("Chat spaces and roster changes", () => {
  let cycleId: string;
  let eventId: string;

  beforeAll(async () => {
    const cycle = await createCycle();
    cycleId = cycle.id;
    const ev = await createEvent({ title: "Karaoke night", cycle_id: cycleId, status: "scheduled", oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 1, starts_at: daysFromNow(14) });
    eventId = ev.id;
    // As if the allocation had run: allocated → confirm through the real function.
    await admin.from("planning_cycles").update({ status: "allocated" }).eq("id", cycleId);
  });
  afterAll(async () => {
    await admin.from("events").delete().eq("cycle_id", cycleId);
    await admin.from("planning_cycles").delete().eq("id", cycleId);
  });

  it("confirming the roster creates the space, invites OC, helpers, Events, Comms, HR and the Board, pins the status and welcomes them", async () => {
    expect((await (await as(USERS.events)).rpc("confirm_allocation", { cycle: cycleId })).error).toBeNull();
    const { data: job } = await admin.from("jobs").select("status").eq("idempotency_key", `chat.create_space:${eventId}`).single();
    expect(job!.status).toBe("pending");

    const summary = await runJobs();
    expect(summary.failed).toBe(0);
    const s = await space(eventId);
    expect(s.event.chat_space_url).toMatch(/^https:\/\/chat\.google\.com\/room\//);
    expect(s.members).toEqual(["board@esnmesa.org", "comms@esnmesa.org", "events@esnmesa.org", "helper@esnmesa.org", "hr@esnmesa.org", "oc@esnmesa.org", "vp@esnmesa.org"]);
    // Finance, the rest of the executive board, IT and newbies are not invited (2026-12-25).
    for (const who of ["finance", "treasurer", "executive", "admin"]) expect(s.members).not.toContain(`${who}@esnmesa.org`);
    expect(s.space.display_name).toMatch(/^Karaoke night · /);
    expect(s.space.description).toMatch(/^📅 .* · OC: Olga Organiser · Helpers: Hugo Helper$/);
    expect(s.messages).toHaveLength(2);
    const [status, welcome] = s.messages;
    expect(status).toMatchObject({ pinned: true, edits: 0 });
    expect(status.text).toContain("👤 *OC:* Olga Organiser\n🙋 *Helpers:* Hugo Helper\n🚦 *Stage:* Roster confirmed (2 of 6)");
    expect(status.text).toContain(`<https://events.example/events/${eventId}|Open event>`);
    expect(JSON.stringify(status.card)).toContain(`https://events.example/events/${eventId}/description`);
    expect(welcome.text).toContain("<users/oc@esnmesa.org> <users/helper@esnmesa.org>");
  });

  it("creating again changes nothing (idempotent)", async () => {
    await admin.from("jobs").update({ status: "pending", run_after: new Date(Date.now() - 60_000).toISOString() }).eq("idempotency_key", `chat.create_space:${eventId}`);
    await runJobs();
    const s = await space(eventId);
    expect(s.messages).toHaveLength(2);
    expect(s.messages[0].edits).toBe(0);
    const { count } = await admin.from("fake_chat_spaces").select("name", { count: "exact", head: true }).eq("request_id", `mesa-event-${eventId}`);
    expect(count).toBe(1);
  });

  it("nobody can drop someone else out", async () => {
    const { data: a } = await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", USERS.helper.id).single();
    expect(await R.dropOut(await actionContext(USERS.member), { assignment_id: a!.id })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await R.dropOut(await actionContext(USERS.oc), { assignment_id: a!.id })).toMatchObject({ ok: false, error: "forbidden" });
  });

  it("a helper drops out: slot opens for everyone, space and OC are told", async () => {
    const { data: a } = await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", USERS.helper.id).single();
    expect((await R.dropOut(await actionContext(USERS.helper), { assignment_id: a!.id, reason: "Exam" })).ok).toBe(true);

    const { data: ev } = await admin.from("events").select("status").eq("id", eventId).single();
    expect(ev!.status).toBe("understaffed");
    const { data: slots } = await (await as(USERS.member)).rpc("open_slots");
    expect(slots!.find((s) => s.event_id === eventId)).toEqual({ event_id: eventId, open_oc: false, open_helpers: 1 });

    await runJobs();
    const s = await space(eventId);
    expect(s.members).not.toContain("helper@esnmesa.org");
    expect(s.messages.at(-1)!.text).toMatch(/^⚠️ Hugo Helper dropped out as helper of \*Karaoke night\*\.\n.*<users\/oc@esnmesa\.org>\n<https:.*\|Take the helper slot>$/);
    const { data: dm } = await admin.from("fake_chat_messages").select("text").eq("space", "dm:oc@esnmesa.org");
    expect(dm!.some((m) => m.text.includes("Hugo Helper dropped out"))).toBe(true);
  });

  it("the drop-out reason: the event's OC and the Events team only, not in the roster or the log", async () => {
    const { data: a } = await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", USERS.helper.id).single();
    const reasonFor = async (u: SeedUser) => (await (await as(u)).from("assignment_drop_reasons").select("reason").eq("assignment_id", a!.id)).data ?? [];
    expect(await reasonFor(USERS.oc)).toEqual([{ reason: "Exam" }]);
    expect(await reasonFor(USERS.events)).toEqual([{ reason: "Exam" }]);
    for (const u of [USERS.member, USERS.helper, USERS.volunteer1, USERS.comms, USERS.finance, USERS.executive, USERS.admin]) expect(await reasonFor(u), u.email).toEqual([]);
    // The roster row has no reason any more, and the log never sees it.
    const { data: row } = await (await as(USERS.member)).from("assignments").select("*").eq("id", a!.id).single();
    expect(row).not.toHaveProperty("drop_reason");
    const { data: log } = await admin.from("activity_log").select("details").eq("entity", "assignments").eq("entity_id", a!.id).eq("action", "update");
    expect(JSON.stringify(log)).not.toContain("Exam");
    expect(log!.length).toBeGreaterThan(0);
  });

  it("staff cannot claim twice; any other member can claim the slot", async () => {
    expect(await R.claimSlot(await actionContext(USERS.oc), { event_id: eventId, role: "helper" })).toMatchObject({ ok: false });
    expect(await R.claimSlot(await actionContext(USERS.member), { event_id: eventId, role: "oc" })).toMatchObject({ ok: false });
    expect((await R.claimSlot(await actionContext(USERS.member), { event_id: eventId, role: "helper" })).ok).toBe(true);
    // The slot is gone now.
    expect(await R.claimSlot(await actionContext(USERS.volunteer1), { event_id: eventId, role: "helper" })).toMatchObject({ ok: false });

    const { data: ev } = await admin.from("events").select("status").eq("id", eventId).single();
    expect(ev!.status).toBe("confirmed");
    await runJobs();
    const s = await space(eventId);
    expect(s.members).toContain("member@esnmesa.org");
    // No message of its own: the pinned status and the description name them, the OC gets a direct message.
    expect(s.messages.some((m) => m.text.includes("took the open"))).toBe(false);
    expect(s.messages[0]).toMatchObject({ pinned: true });
    expect(s.messages[0].text).toContain("🙋 *Helpers:* Mia Member");
    expect(s.messages[0].edits).toBeGreaterThan(0);
    expect(s.space.description).toContain("Helpers: Mia Member");
    const { data: dm } = await admin.from("fake_chat_messages").select("text").eq("space", "dm:oc@esnmesa.org");
    expect(dm!.map((m) => m.text)).toContain(`✅ Mia Member took the open helper slot of *Karaoke night*.\n<https://events.example/events/${eventId}|Open event>`);
    const { data: a } = await admin.from("assignments").select("source").eq("event_id", eventId).eq("profile_id", USERS.member.id).single();
    expect(a!.source).toBe("replacement");
  });

  it("whoever joined after the welcome is mentioned in the space once; the first team is not again (2026-12-28)", async () => {
    const hellos = async () => (await space(eventId)).messages.filter((m) => m.text.includes("welcome! The pinned message")).map((m) => m.text);
    const { data: waiting } = await admin.from("jobs").select("id, run_after").eq("event_id", eventId).eq("kind", "chat.joined");
    expect(waiting).toHaveLength(1);
    expect(Date.parse(waiting![0].run_after)).toBeGreaterThan(Date.now());
    expect(await hellos()).toEqual([]);
    for (let i = 0; i < 2; i++) {
      await admin.from("jobs").update({ status: "pending", run_after: new Date(Date.now() - 1000).toISOString() }).eq("id", waiting![0].id);
      await runJobs();
    }
    expect(await hellos()).toEqual([expect.stringMatching(/^👋 <users\/member@esnmesa\.org> is now helping with \*Karaoke night\*/)]);
    // Placed by the Events team and taken off again within the two minutes: nothing is said.
    const { data: a } = await admin.from("assignments").insert({ event_id: eventId, profile_id: USERS.volunteer2.id, role: "helper", source: "manual" }).select("id").single();
    await admin.from("assignments").delete().eq("id", a!.id);
    await admin.from("jobs").update({ run_after: new Date(Date.now() - 1000).toISOString() }).eq("event_id", eventId).eq("kind", "chat.joined").eq("status", "pending");
    await runJobs();
    expect(await hellos()).toHaveLength(1);
  });

  it("the OC dropping out opens the OC slot; the claimer becomes OC", async () => {
    const { data: a } = await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", USERS.oc.id).single();
    expect((await R.dropOut(await actionContext(USERS.oc), { assignment_id: a!.id })).ok).toBe(true);
    expect((await R.claimSlot(await actionContext(USERS.volunteer1), { event_id: eventId, role: "oc" })).ok).toBe(true);
    expect((await (await as(USERS.volunteer1)).rpc("is_event_oc", { event: eventId })).data).toBe(true);
    await runJobs();
    const s = await space(eventId);
    expect(s.members).toEqual(["board@esnmesa.org", "comms@esnmesa.org", "events@esnmesa.org", "hr@esnmesa.org", "member@esnmesa.org", "volunteer1@esnmesa.org", "vp@esnmesa.org"]);
    expect(s.space.description).toContain("OC: Vera Volunteer");
  });

  it("a new Comms member is added to upcoming spaces", async () => {
    await admin.from("role_members").insert({ email: "volunteer2@esnmesa.org", role: "comms", source: "manual" });
    await runJobs();
    expect((await space(eventId)).members).toContain("volunteer2@esnmesa.org");
    await admin.from("role_members").delete().eq("email", "volunteer2@esnmesa.org").eq("role", "comms");
    await runJobs();
    expect((await space(eventId)).members).not.toContain("volunteer2@esnmesa.org");
  });

  it("a new HR or Board member is added to upcoming spaces, Finance and executives are not", async () => {
    for (const role of ["finance", "executive", "admin"] as const) {
      await admin.from("role_members").insert({ email: "volunteer2@esnmesa.org", role, source: "manual" });
      await runJobs();
      expect((await space(eventId)).members).not.toContain("volunteer2@esnmesa.org");
      await admin.from("role_members").delete().eq("email", "volunteer2@esnmesa.org").eq("role", role);
    }
    for (const role of ["hr", "board"] as const) {
      await admin.from("role_members").insert({ email: "volunteer2@esnmesa.org", role, source: "manual" });
      await runJobs();
      expect((await space(eventId)).members).toContain("volunteer2@esnmesa.org");
      await admin.from("role_members").delete().eq("email", "volunteer2@esnmesa.org").eq("role", role);
      await runJobs();
      expect((await space(eventId)).members).not.toContain("volunteer2@esnmesa.org");
    }
  });

  it("whoever from Finance wants to talk about the pricing joins for as long as it takes", async () => {
    await admin.from("event_budgets").upsert({ event_id: eventId, status: "submitted" });
    await admin.from("event_budgets").update({ status: "discussing", reviewed_by: USERS.finance.email }).eq("event_id", eventId);
    await runJobs();
    let s = await space(eventId);
    expect(s.members).toContain("finance@esnmesa.org");
    expect(s.members).not.toContain("treasurer@esnmesa.org");
    await admin.from("event_budgets").update({ status: "approved" }).eq("event_id", eventId);
    await runJobs();
    s = await space(eventId);
    expect(s.members).not.toContain("finance@esnmesa.org");
  });

  it("the status message is edited as the event moves on, and comes back when someone deletes it", async () => {
    const pinned = async () => (await space(eventId)).messages.find((m) => m.pinned)!;
    const before = (await space(eventId)).messages.length;
    await admin.from("descriptions").upsert({ event_id: eventId, status: "published", published_at: new Date().toISOString() });
    await runJobs();
    let now = await pinned();
    expect(now.text).toContain("Description published (3 of 6)");
    expect((await space(eventId)).messages).toHaveLength(before);
    // The quarter-hourly look changes nothing when nothing changed.
    const n = now.edits;
    await admin.from("events").update({ helpers_needed: 1 }).eq("id", eventId);
    await runJobs();
    expect((await pinned()).edits).toBe(n);
    await admin.from("fake_chat_messages").delete().eq("name", now.name);
    await admin.from("events").update({ location: "Import Export" }).eq("id", eventId);
    await runJobs();
    now = await pinned();
    expect(now.text).toContain("📍 Import Export");
    expect(now.edits).toBe(0);
  });

  it("a status posted as text is replaced by a card once the Chat app may post (2026-12-28)", async () => {
    const row = async () => (await admin.from("event_chat_status").select("message_name, posted_as, pinned").eq("event_id", eventId).single()).data!;
    const old = await row();
    expect(old.posted_as).toBe("user");
    const calls: string[] = [];
    const chat = {
      upgradeStatus: async (_space: string, _content: unknown, id: string) => (calls.push(`card ${id}`), { name: "spaces/X/messages/card" }),
      deleteMessage: async (name: string) => (calls.push(`delete ${name}`), true),
      pinMessage: async (name: string) => void calls.push(`pin ${name}`),
      updateStatus: async () => (calls.push("update"), true),
    } as unknown as ChatClient;
    const deps = { admin, google: { chat }, baseUrl: "https://events.example" };
    try {
      expect(await refreshStatus(deps, eventId)).toMatchObject({ status: "posted", as: "card", pinned: true });
      expect(calls).toEqual([`card card-${eventId}`, `delete ${old.message_name}`, "pin spaces/X/messages/card"]);
      expect(await row()).toEqual({ message_name: "spaces/X/messages/card", posted_as: "app", pinned: true });
      // Once is enough.
      expect(await refreshStatus(deps, eventId)).toMatchObject({ status: "unchanged" });
      expect(calls).toHaveLength(3);
      // Reminders go into its thread.
      expect(await statusThread(admin, eventId)).toEqual({ replyTo: "spaces/X/messages/card" });
    } finally {
      await admin.from("event_chat_status").update(old).eq("event_id", eventId);
    }
  });

  it("only Events creates a space by hand", async () => {
    const other = await createEvent({ title: "Ad hoc", starts_at: daysFromNow(20) });
    expect(await R.requestChatSpace(await actionContext(USERS.oc), { event_id: other.id })).toMatchObject({ ok: false, error: "forbidden" });
    expect((await (await as(USERS.member)).rpc("request_chat_space", { event: other.id })).error?.code).toBe("42501");
    expect((await R.requestChatSpace(await actionContext(USERS.events), { event_id: other.id })).ok).toBe(true);
    await runJobs();
    const { data } = await admin.from("events").select("chat_space_name").eq("id", other.id).single();
    expect(data!.chat_space_name).toMatch(/^spaces\/FAKE/);
    await admin.from("events").delete().eq("id", other.id);
  });
});

describe("job retries with a failing Chat API", () => {
  it("fails, backs off, then succeeds without duplicates", async () => {
    const ev = await createEvent({ title: "Flaky", oc: USERS.oc, starts_at: daysFromNow(30) });
    const chat = new MemoryChatClient();
    const flaky: JobDeps = { ...deps, google: { mode: "fake", chat, drive: new MemoryDriveClient(), workspaces: new MemoryDriveClient(), directory: new MemoryDirectoryClient(), calendar: new DbCalendarClient(admin) } };
    await (await as(USERS.events)).rpc("request_chat_space", { event: ev.id });

    chat.failNext = 2; // createSpace succeeds? no: fails on the first call
    await runDueJobs(flaky, HANDLERS, { worker: "flaky" });
    let { data: job } = await admin.from("jobs").select("status, attempts, last_error").eq("idempotency_key", `chat.create_space:${ev.id}`).single();
    expect(job).toMatchObject({ status: "failed", attempts: 1, last_error: "Fake Chat API failure" });

    await admin.from("jobs").update({ run_after: new Date(Date.now() - 3_600_000).toISOString() }).eq("idempotency_key", `chat.create_space:${ev.id}`);
    await runDueJobs(flaky, HANDLERS, { worker: "flaky" }); // fails again (second failure)
    await admin.from("jobs").update({ run_after: new Date(Date.now() - 3_600_000).toISOString() }).eq("idempotency_key", `chat.create_space:${ev.id}`);
    await runDueJobs(flaky, HANDLERS, { worker: "flaky" });
    ({ data: job } = await admin.from("jobs").select("status, attempts").eq("idempotency_key", `chat.create_space:${ev.id}`).single());
    expect(job).toMatchObject({ status: "done", attempts: 3 });
    expect(chat.spaces.size).toBe(1);
    expect([...chat.messages.values()].filter((m) => m.text.startsWith("👋"))).toHaveLength(1);
    await admin.from("events").delete().eq("id", ev.id);
  });
});

describe("the OC's decision on an under-staffed event (review 2026-10-29 A1)", () => {
  let eventId: string;
  const status = async () => (await admin.from("events").select("status, understaffed_decision, understaffed_decided_by").eq("id", eventId).single()).data!;
  const assignmentOf = async (u: SeedUser) => (await admin.from("assignments").select("id").eq("event_id", eventId).eq("profile_id", u.id).eq("status", "active").single()).data!.id;

  beforeAll(async () => {
    const ev = await createEvent({ title: "Short-handed quiz", oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 3, starts_at: daysFromNow(12) });
    eventId = ev.id;
  });
  afterAll(async () => {
    await admin.from("events").delete().eq("id", eventId);
  });

  it("a short roster makes the event under-staffed; only the OC or Events decide, through the function", async () => {
    expect(await status()).toMatchObject({ status: "understaffed", understaffed_decision: null });
    expect((await (await as(USERS.helper)).rpc("decide_understaffed", { event: eventId, decision: "run" })).error?.code).toBe("42501");
    // Neither the status nor the decision can be written directly.
    await (await as(USERS.oc)).from("events").update({ status: "confirmed" }).eq("id", eventId);
    await (await as(USERS.events)).from("events").update({ understaffed_decision: "run" }).eq("id", eventId);
    expect(await status()).toMatchObject({ status: "understaffed", understaffed_decision: null });
  });

  it("decide run → a helper claims (still short) → stays confirmed, nobody is asked again", async () => {
    expect((await R.decideUnderstaffed(await actionContext(USERS.oc), { event_id: eventId, decision: "run" })).ok).toBe(true);
    expect(await status()).toEqual({ status: "confirmed", understaffed_decision: "run", understaffed_decided_by: USERS.oc.email });
    // Still one helper short after the claim: before, this set it back to under-staffed.
    expect((await R.claimSlot(await actionContext(USERS.member), { event_id: eventId, role: "helper" })).ok).toBe(true);
    expect(await status()).toMatchObject({ status: "confirmed", understaffed_decision: "run" });
    // A helper dropping out does not undo it either.
    expect((await R.dropOut(await actionContext(USERS.member), { assignment_id: await assignmentOf(USERS.member) })).ok).toBe(true);
    expect(await status()).toMatchObject({ status: "confirmed", understaffed_decision: "run" });
    // Confirmed events need no decision.
    expect(await R.decideUnderstaffed(await actionContext(USERS.oc), { event_id: eventId, decision: "cancel" })).toMatchObject({ ok: false });
  });

  it("the OC drops out → under-staffed again, the decision is cleared; the new OC decides again", async () => {
    expect((await R.dropOut(await actionContext(USERS.oc), { assignment_id: await assignmentOf(USERS.oc) })).ok).toBe(true);
    expect(await status()).toEqual({ status: "understaffed", understaffed_decision: null, understaffed_decided_by: null });
    // Without an OC it cannot be "run"; the Events team can cancel it, or someone takes the OC slot.
    expect((await (await as(USERS.events)).rpc("decide_understaffed", { event: eventId, decision: "run" })).error?.message).toMatch(/needs an OC/);
    expect((await R.claimSlot(await actionContext(USERS.volunteer1), { event_id: eventId, role: "oc" })).ok).toBe(true);
    expect(await status()).toMatchObject({ status: "understaffed", understaffed_decision: null });
    expect((await R.decideUnderstaffed(await actionContext(USERS.volunteer1), { event_id: eventId, decision: "run" })).ok).toBe(true);
    expect(await status()).toEqual({ status: "confirmed", understaffed_decision: "run", understaffed_decided_by: USERS.volunteer1.email });
  });

  it("the Events team swapping the OC on the roster clears the decision too", async () => {
    const ctx = await actionContext(USERS.events);
    const { data: ev } = await admin.from("events").select("cycle_id").eq("id", eventId).single();
    expect(ev!.cycle_id).toBeNull();
    // Events outside a cycle are adjustable on the roster board.
    expect((await P.assign(ctx, { event_id: eventId, profile_id: USERS.volunteer2.id, role: "oc" })).ok).toBe(true);
    expect(await status()).toMatchObject({ understaffed_decision: null });
    // Vera is a helper now: 2 of 3, still short.
    expect((await status()).status).toBe("understaffed");
  });
});

describe("cancelling and reopening (review 2026-10-29 A2)", () => {
  let eventId: string;
  const jobs = async () => (await admin.from("jobs").select("idempotency_key, payload").eq("event_id", eventId).eq("kind", "chat.event_status").order("id")).data!;
  const ev = async () => (await admin.from("events").select("status, cancelled_by, cancel_reason, chat_space_name").eq("id", eventId).single()).data!;

  beforeAll(async () => {
    const e = await createEvent({ title: "Rooftop cinema", oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 1, starts_at: daysFromNow(15) });
    eventId = e.id;
    await (await as(USERS.events)).rpc("request_chat_space", { event: eventId });
    await runJobs();
  });
  afterAll(async () => {
    await admin.from("events").delete().eq("id", eventId);
  });

  it("only the Events team cancels a running event, not by writing the status", async () => {
    for (const u of [USERS.oc, USERS.helper, USERS.member, USERS.comms]) {
      expect((await (await as(u)).rpc("cancel_event", { event: eventId })).error?.code, u.email).toBe("42501");
    }
    expect(await R.cancelEvent(await actionContext(USERS.oc), { event_id: eventId })).toMatchObject({ ok: false, error: "forbidden" });
    await (await as(USERS.events)).from("events").update({ status: "cancelled" }).eq("id", eventId);
    expect((await ev()).status).toBe("confirmed");
    expect(await jobs()).toEqual([]);
  });

  it("cancelling enqueues one Chat message, which mentions OC and helpers in the space", async () => {
    expect((await R.cancelEvent(await actionContext(USERS.events), { event_id: eventId, reason: "Storm warning" })).ok).toBe(true);
    expect(await ev()).toMatchObject({ status: "cancelled", cancelled_by: USERS.events.email, cancel_reason: "Storm warning" });
    // A second cancel is refused and enqueues nothing.
    expect(await R.cancelEvent(await actionContext(USERS.events), { event_id: eventId })).toMatchObject({ ok: false });
    expect(await jobs()).toHaveLength(1);
    expect((await jobs())[0].idempotency_key.startsWith(`chat.event_status:cancelled:${eventId}:`)).toBe(true);

    await runJobs();
    await runJobs();
    const { data: messages } = await admin.from("fake_chat_messages").select("text").eq("space", (await ev()).chat_space_name!).like("text", "🚫%");
    expect(messages).toHaveLength(1);
    expect(messages![0].text).toContain("*Rooftop cinema*");
    expect(messages![0].text).toContain("is cancelled.\n*Reason:* “Storm warning”");
    expect(messages![0].text).toContain("stay valid");
    expect(messages![0].text).toContain("<users/oc@esnmesa.org>");
    expect(messages![0].text).toContain("<users/helper@esnmesa.org>");
    // The log shows who cancelled.
    const { data: log } = await admin.from("activity_log").select("actor_email, details").eq("entity", "events").eq("entity_id", eventId).order("id", { ascending: false }).limit(1).single();
    expect(log).toMatchObject({ actor_email: USERS.events.email, details: { status: "cancelled" } });
  });

  it("Comms sees it when the description was published, and marks it handled", async () => {
    await admin.from("descriptions").upsert({ event_id: eventId, status: "published", published_at: new Date().toISOString() });
    const list = async () =>
      (await (await as(USERS.comms)).from("events").select("id, descriptions!inner(published_at)").eq("status", "cancelled").is("cancellation_noted_at", null).not("descriptions.published_at", "is", null)).data!.map((e) => e.id);
    expect(await list()).toContain(eventId);
    expect((await (await as(USERS.events)).rpc("note_cancellation", { event: eventId })).error?.code).toBe("42501");
    expect((await D.noteCancellation(await actionContext(USERS.comms), { event_id: eventId })).ok).toBe(true);
    expect(await list()).not.toContain(eventId);
  });

  it("only the Events team reopens; the event goes back to its staffing status and the space is told", async () => {
    for (const u of [USERS.oc, USERS.comms, USERS.member]) {
      expect((await (await as(u)).rpc("reopen_event", { event: eventId })).error?.code, u.email).toBe("42501");
    }
    expect(await R.reopenEvent(await actionContext(USERS.oc), { event_id: eventId })).toMatchObject({ ok: false, error: "forbidden" });
    expect(await R.reopenEvent(await actionContext(USERS.events), { event_id: eventId })).toEqual({ ok: true, data: { status: "confirmed" } });
    expect(await ev()).toMatchObject({ status: "confirmed", cancelled_by: null, cancel_reason: null });
    expect(await R.reopenEvent(await actionContext(USERS.events), { event_id: eventId })).toMatchObject({ ok: false });
    await runJobs();
    const { data: messages } = await admin.from("fake_chat_messages").select("text").eq("space", (await ev()).chat_space_name!).like("text", "✅%back on%");
    expect(messages).toHaveLength(1);
    // A second cancellation is a new message.
    expect((await R.cancelEvent(await actionContext(USERS.events), { event_id: eventId })).ok).toBe(true);
    expect(await jobs()).toHaveLength(3);
    await runJobs();
    const { count } = await admin.from("fake_chat_messages").select("name", { count: "exact", head: true }).eq("space", (await ev()).chat_space_name!).like("text", "🚫%");
    expect(count).toBe(2);
  });

  it("the OC asks to cancel an under-staffed event, the Events team cancels; without a space, OC and helpers get direct messages", async () => {
    const e = await createEvent({ title: `No space ${Math.random().toString(36).slice(2, 7)}`, oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 3, starts_at: daysFromNow(16) });
    try {
      expect((await admin.from("events").select("status").eq("id", e.id).single()).data!.status).toBe("understaffed");
      // The Events team decides cancellations: the OC can neither cancel nor decide "cancel", only ask.
      expect((await (await as(USERS.oc)).rpc("cancel_event", { event: e.id })).error?.code).toBe("42501");
      expect((await (await as(USERS.oc)).rpc("decide_understaffed", { event: e.id, decision: "cancel" })).error?.code).toBe("42501");
      expect((await R.decideUnderstaffed(await actionContext(USERS.oc), { event_id: e.id, decision: "cancel" })).ok).toBe(false);
      expect((await R.requestCancellation(await actionContext(USERS.oc), { event_id: e.id, reason: "Too few helpers" })).ok).toBe(true);
      expect((await admin.from("events").select("status").eq("id", e.id).single()).data!.status).toBe("understaffed");
      expect((await R.decideUnderstaffed(await actionContext(USERS.events), { event_id: e.id, decision: "cancel" })).ok).toBe(true);
      expect((await admin.from("events").select("status, cancel_reason").eq("id", e.id).single()).data).toEqual({ status: "cancelled", cancel_reason: "Not enough people" });
      // Cancelled another way, the open request is settled.
      expect((await admin.from("cancellation_requests").select("decision").eq("event_id", e.id).single()).data).toEqual({ decision: "cancelled" });
      await runJobs();
      for (const email of ["oc@esnmesa.org", "helper@esnmesa.org"]) {
        const { data } = await admin.from("fake_chat_messages").select("text").eq("space", `dm:${email}`).like("text", `%${e.title}%is cancelled%`);
        expect(data, email).toHaveLength(1);
      }
    } finally {
      await admin.from("events").delete().eq("id", e.id);
    }
  });
});

describe("an event that moves takes its team along (2026-12-26)", () => {
  let cycleId: string;
  let eventId: string;
  let month: string;
  const key = () => `chat.event_changed:${eventId}`;
  const job = async () => (await admin.from("jobs").select("status, run_after, payload, result").eq("idempotency_key", key()).maybeSingle()).data;
  /** Its two minutes are over. */
  const due = () => admin.from("jobs").update({ run_after: new Date(Date.now() - 60_000).toISOString() }).eq("idempotency_key", key());
  const changes = async () => (await space(eventId)).messages.filter((m) => m.text.startsWith("⏰"));

  beforeAll(async () => {
    const cycle = await createCycle({ status: "confirmed" });
    cycleId = cycle.id;
    month = cycle.month.slice(0, 7);
    eventId = (await createEvent({ title: "Lantern walk", cycle_id: cycleId, oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 1, starts_at: `${month}-10T18:00:00Z` })).id;
    await (await as(USERS.events)).rpc("request_chat_space", { event: eventId });
    await runJobs();
  });
  afterAll(async () => {
    await admin.from("events").delete().eq("id", eventId);
    await admin.from("planning_cycles").delete().eq("id", cycleId);
  });

  it("dropped on the wrong day and put back: nobody is told", async () => {
    const ctx = await actionContext(USERS.events);
    expect((await P.updateEvent(ctx, { id: eventId, starts_at: `${month}-11T19:00` })).ok).toBe(true);
    expect(await job()).toMatchObject({ status: "pending" });
    expect(Date.parse((await job())!.run_after)).toBeGreaterThan(Date.now() + 60_000);
    await admin.from("events").update({ starts_at: `${month}-10T18:00:00Z` }).eq("id", eventId);
    await due();
    expect((await runJobs()).failed).toBe(0);
    expect(await changes()).toEqual([]);
  });

  it("two changes in a row are one message with the first date and the last; the space follows; the OC fixes the description", async () => {
    await admin.from("descriptions").upsert({ event_id: eventId, status: "draft", fields: { title: "Lantern walk", dateIso: `${month}-10`, time: "19:00" } });
    await admin.from("events").update({ starts_at: `${month}-12T18:00:00Z` }).eq("id", eventId);
    await admin.from("events").update({ starts_at: `${month}-14T17:00:00Z`, title: "Lantern walk 2" }).eq("id", eventId);
    await due();
    expect((await runJobs()).failed).toBe(0);
    const [message, ...more] = await changes();
    expect(more).toEqual([]);
    expect(message.text).toMatch(new RegExp(`Now \\*\\w{3}, 14 .* \\(was \\w{3}, 10 `));
    expect(message.text).toContain("<users/oc@esnmesa.org> please change the date in the description too.");
    expect(message.text).toContain("<users/helper@esnmesa.org>");
    const s = await space(eventId);
    expect(s.space.display_name).toMatch(/^Lantern walk 2 · \w{3}, 14 /);
    expect(s.space.description).toMatch(/^📅 \w{3}, 14 /);
    // Again: the same message, not a second one.
    await admin.from("jobs").update({ status: "pending", run_after: new Date(Date.now() - 60_000).toISOString() }).eq("idempotency_key", key());
    await runJobs();
    expect(await changes()).toHaveLength(1);
  });

  it("a place is news only once the description is out", async () => {
    await admin.from("events").update({ location: "Olympiapark" }).eq("id", eventId);
    await due();
    await runJobs();
    expect(await changes()).toHaveLength(1);
    await admin.from("descriptions").update({ status: "published", published_at: new Date().toISOString() }).eq("event_id", eventId);
    await admin.from("events").update({ location: "Westpark" }).eq("id", eventId);
    await due();
    await runJobs();
    expect((await changes()).at(-1)!.text).toContain("📍 Now *Westpark* (was Olympiapark)");
  });

  it("nothing for an event that is cancelled or has no space", async () => {
    const other = await createEvent({ title: "No space yet", starts_at: daysFromNow(9) });
    await admin.from("events").update({ starts_at: daysFromNow(10) }).eq("id", other.id);
    expect((await admin.from("jobs").select("id").eq("idempotency_key", `chat.event_changed:${other.id}`)).data).toEqual([]);
    await admin.from("events").delete().eq("id", other.id);
  });
});

describe("a published description somebody deleted in Chat (2026-12-26)", () => {
  it("is posted again with the next version instead of failing for good", async () => {
    const ev = await createEvent({ title: "Deleted post", oc: USERS.oc, helpers_needed: 0, starts_at: daysFromNow(11) });
    try {
      await (await as(USERS.events)).rpc("request_chat_space", { event: ev.id });
      await runJobs();
      const publish = async (text: string) => {
        await admin.from("descriptions").upsert({ event_id: ev.id, status: "approved", approved_text: text });
        await admin.from("jobs").delete().eq("idempotency_key", `chat.publish_description:${ev.id}`);
        await admin.from("jobs").insert({ kind: "chat.publish_description", payload: { event_id: ev.id }, idempotency_key: `chat.publish_description:${ev.id}`, event_id: ev.id });
        return runJobs();
      };
      const posts = async () => (await space(ev.id)).messages.filter((m) => m.text.startsWith("Version"));
      await publish("Version 1");
      const [first] = await posts();
      await publish("Version 2");
      expect(await posts()).toMatchObject([{ name: first.name, text: "Version 2\n\n<users/all>", edits: 1 }]);
      await admin.from("fake_chat_messages").delete().eq("name", first.name);
      expect((await publish("Version 3")).failed).toBe(0);
      const [again, ...more] = await posts();
      expect(more).toEqual([]);
      expect(again.text).toContain("Version 3");
      expect(again.name).not.toBe(first.name);
      expect((await admin.from("descriptions").select("published_message_name").eq("event_id", ev.id).single()).data!.published_message_name).toBe(again.name);
    } finally {
      await admin.from("events").delete().eq("id", ev.id);
    }
  });
});
