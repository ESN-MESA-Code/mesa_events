// Appreciation foundation (2026-12-13, migrations 20261213000100–000600):
// the privacy rules of docs/appreciation/01-appreciation-features-spec.md,
// "Acceptance criteria", against the database the UI and the public site
// read from:
// * an anonymous author never reaches a non-admin response; private notes
//   only their recipient / team; pending anonymous notes only the recipient
//   until approved; reactions not on private/pending/own notes; rate limits;
//   a report hides the note; the admin queue reveals authors to Board/HR only;
// * a hidden member's name is absent from together_data / show_data / site_*
//   for every role including anon; public show mode and site_notes leave
//   out notes whose recipient's screens setting is not Public; no attendee
//   name, key or row in any of them;
// * ratings below 3 responses stay hidden; feedback by key and the
//   unrecognised-browser claim work; slugs; the feature flag.
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TEST_TAG, USERS, admin, anonClient, as, createEvent, daysFromNow, hoursFromNow, type Db, type SeedUser } from "../helpers/local";
import { ROLES, clientFor } from "./world";
import { semesterIdOf } from "@/lib/appreciation/semester";
import { sanitizeSugarSvg } from "@/lib/sugar/svg";
import { sendSugar } from "@/lib/actions/sugar";
import { setMyVisibility, completeOnboarding } from "@/lib/actions/visibility";
import { actionContext } from "./actionContext";

type Json = Record<string, unknown>;
const uid = () => crypto.randomUUID();

async function call<T = unknown>(c: Db, fn: string, args: Json = {}): Promise<{ data: T; error: { code?: string; message: string } | null }> {
  const { data, error } = await c.rpc(fn as never, args as never);
  return { data: data as T, error };
}
async function ok<T = unknown>(c: Db, fn: string, args: Json = {}): Promise<T> {
  const r = await call<T>(c, fn, args);
  if (r.error) throw new Error(`${fn}: ${r.error.message}`);
  return r.data;
}
// Filters on any table's columns (the union of every table is too deep for TypeScript).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Filter = any;
async function sql<T = Json>(table: string, filter: (q: Filter) => unknown = (q) => q): Promise<T[]> {
  const { data, error } = (await filter(admin.from(table as never).select("*") as never)) as { data: T[]; error: { message: string } | null };
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
}

const TEST_PEOPLE: SeedUser[] = Object.values(USERS);
const PEOPLE_IDS = TEST_PEOPLE.map((u) => u.id);
const SVG = sanitizeSugarSvg(
  '<svg viewBox="0 0 358 150"><path d="M 10 10 L 100 80" stroke="#EC008C" stroke-width="4"/><path d="M 5 5 L 6 6 Z" fill="#7AC143"/></svg>'
);
const DRAWING = SVG.ok ? SVG.svg! : "";

// Participants of the test event: unusual names, so any leak is easy to spot.
const ATTENDEES = [
  { first: "Zebulon", last: "Quixotefield", key: uid() },
  { first: "Marisol", last: "Kettlewhistle", key: null as string | null },
  { first: "Marisa", last: "Brightwaterly", key: uid() },
  { first: "Ottoline", last: "Fairweatherby", key: uid() },
];
const LEAKS = ["Quixotefield", "Kettlewhistle", "Brightwaterly", "Fairweatherby", "Zebulon", "Ottoline", ...ATTENDEES.flatMap((a) => (a.key ? [a.key] : []))];

let flagBefore: unknown;
let profilesBefore: Json[] = [];
let event: { id: string; slug: string; starts_at: string };
let category: string;
let participants: { id: string; first_name: string; attendee_key: string | null }[] = [];
let semester: string;

async function cleanNotes() {
  for (const col of ["author_member_id", "recipient_member_id"]) {
    const { error } = await admin.from("sugar_notes").delete().in(col, PEOPLE_IDS);
    if (error) throw new Error(error.message);
  }
}

async function setVisibility(user: SeedUser, patch: Json) {
  const { error } = await admin.from("profiles").update(patch as never).eq("id", user.id);
  if (error) throw new Error(error.message);
}

beforeAll(async () => {
  flagBefore = (await sql<{ value: unknown }>("app_settings", (q) => q.eq("key", "appreciation")))[0]?.value ?? false;
  await admin.from("app_settings").upsert({ key: "appreciation", value: true });
  profilesBefore = await sql("profiles", (q) =>
    q.in("id", PEOPLE_IDS).select("id, visibility_quilt, visibility_constellation, visibility_screens, onboarding_completed_at")
  );
  // Everyone public and onboarded unless a test says otherwise.
  const { error } = await admin
    .from("profiles")
    .update({ visibility_quilt: "public", visibility_constellation: "public", visibility_screens: "public", onboarding_completed_at: new Date().toISOString() })
    .in("id", PEOPLE_IDS);
  if (error) throw new Error(error.message);
  await cleanNotes();

  const cat = await admin.from("event_categories").insert({ name: `Test trips ${uid().slice(0, 8)}`, family: "trip" }).select().single();
  category = cat.data!.id;
  const e = await createEvent({ title: "Appreciation Lake Trip", status: "completed", starts_at: daysFromNow(-2), oc: USERS.oc, helpers: [USERS.helper] });
  await admin.from("assignments").insert({ event_id: e.id, profile_id: USERS.volunteer1.id, role: "oc", source: "manual" });
  await admin.from("events").update({ category_id: category, ocs_needed: 2 }).eq("id", e.id);
  await admin.from("descriptions").upsert({ event_id: e.id, status: "approved", approved_text: "Come along to the lake!", approved_at: new Date().toISOString(), fields: {} });
  const { data: inserted } = await admin
    .from("participants")
    .insert(ATTENDEES.map((a) => ({ event_id: e.id, first_name: a.first, last_name: a.last, notice_version: "2026-01-01", terms_version: "2026-01-01", attendee_key: a.key })))
    .select("id, first_name, attendee_key");
  participants = inserted!;
  await admin.from("event_stats").insert([
    { event_id: e.id, question: "nationality", answer: "IT", total: 3 },
    { event_id: e.id, question: "nationality", answer: "IS", total: 1 },
  ]);
  const { data: ev } = await admin.from("events").select("id, slug, starts_at").eq("id", e.id).single();
  event = ev!;
  semester = semesterIdOf(new Date(event.starts_at));
});

afterAll(async () => {
  await cleanNotes();
  for (const p of profilesBefore) await admin.from("profiles").update(p as never).eq("id", p.id as string);
  await admin.from("app_settings").upsert({ key: "appreciation", value: flagBefore as never });
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", "Appreciation%");
  await admin.from("event_categories").delete().eq("id", category);
});

const participant = (first: string) => participants.find((p) => p.first_name === first)!;

// ── Feature flag, visibility, slugs ─────────────────────────────────────────
describe("feature flag", () => {
  it("anon can ask for the appreciation flag, but not for other settings", async () => {
    expect(await ok(anonClient(), "feature_enabled", { feature: "appreciation" })).toBe(true);
    expect(await ok(anonClient(), "feature_enabled", { feature: "default_helpers_needed" })).toBe(false);
  });
});

describe("visibility settings", () => {
  it("members change only their own, through the RPC (the profile row stays read-only)", async () => {
    const member = await as(USERS.member);
    await ok(member, "set_my_visibility", { quilt: "members" });
    const [mine] = await ok<Json[]>(member, "my_visibility");
    expect(mine).toMatchObject({ visibility_quilt: "members", visibility_constellation: "public", visibility_screens: "public" });
    const { count } = await member.from("profiles").update({ visibility_quilt: "hidden" } as never, { count: "exact" }).eq("id", USERS.member.id);
    expect(count ?? 0).toBe(0);
    expect((await call(anonClient(), "set_my_visibility", { quilt: "hidden" })).error).not.toBeNull();
    await ok(member, "set_my_visibility", { quilt: "public" });
  });

  it("onboarding is completed once (Continue or Skip), also through the actions", async () => {
    await setVisibility(USERS.member, { onboarding_completed_at: null });
    const ctx = await actionContext(USERS.member);
    const first = await completeOnboarding(ctx, { screens: "members" });
    expect(first.ok).toBe(true);
    const again = await completeOnboarding(ctx, {});
    expect(again).toEqual(first);
    const [mine] = await ok<Json[]>(await as(USERS.member), "my_visibility");
    expect(mine!.visibility_screens).toBe("members");
    expect((await setMyVisibility(ctx, { screens: "public" })).ok).toBe(true);
  });
});

describe("event slugs and the public escape hatch", () => {
  it("every event has a slug from its title and Berlin date; a twin gets -2", async () => {
    expect(event.slug).toMatch(/^appreciation-lake-trip-\d{4}-\d{2}-\d{2}$/);
    const twin = await createEvent({ title: "Appreciation Lake Trip", status: "completed", starts_at: event.starts_at });
    const { data } = await admin.from("events").select("slug").eq("id", twin.id).single();
    expect(data!.slug).toBe(`${event.slug}-2`);
  });

  it("keeps the slug once the description is approved (shared links keep working)", async () => {
    const e = await createEvent({ title: "Appreciation Rename Me", starts_at: daysFromNow(30) });
    await admin.from("events").update({ title: "Appreciation Renamed" }).eq("id", e.id);
    const renamed = (await admin.from("events").select("slug").eq("id", e.id).single()).data!.slug;
    expect(renamed).toMatch(/^appreciation-renamed-/);
    await admin.from("descriptions").upsert({ event_id: e.id, status: "approved", approved_text: "x", fields: {} });
    await admin.from("events").update({ title: "Appreciation Renamed Again" }).eq("id", e.id);
    expect((await admin.from("events").select("slug").eq("id", e.id).single()).data!.slug).toBe(renamed);
  });

  it("only the Events team hides an event from the public site", async () => {
    const oc = await as(USERS.oc);
    const { error } = await oc.from("events").update({ public_hidden: true }).eq("id", event.id);
    expect(error).not.toBeNull();
    const events = await as(USERS.events);
    expect((await events.from("events").update({ public_hidden: true }).eq("id", event.id)).error).toBeNull();
    const anon = anonClient();
    expect((await anon.from("site_events").select("id").eq("id", event.id)).data).toEqual([]);
    await events.from("events").update({ public_hidden: false }).eq("id", event.id);
    expect((await anon.from("site_events").select("id").eq("id", event.id)).data).toHaveLength(1);
  });
});

// ── Sugar notes ─────────────────────────────────────────────────────────────
describe("sugar notes", () => {
  const send = (from: SeedUser, args: Json) => as(from).then((c) => call<string>(c, "send_sugar", args));

  it("nobody reads or writes the tables directly", async () => {
    for (const role of ROLES) {
      const c = await clientFor(role);
      for (const table of ["sugar_notes", "sugar_reactions", "sugar_reports", "sugar_seen", "event_feedback", "feedback_throttle", "event_contribution", "event_attendance_stats", "semester_attendance_stats"]) {
        const { data, error } = await c.from(table as "events").select("*").limit(1);
        expect(!error && (data?.length ?? 0) > 0, `${role} ${table}`).toBe(false);
      }
      const { error } = await c.from("sugar_notes").insert({ body: "forged", status: "visible", semester: "2026-2", recipient_member_id: USERS.oc.id } as never);
      expect(error, role).not.toBeNull();
    }
  });

  it("validates: one recipient, not yourself, 1–500 characters, only canonical drawings", async () => {
    expect((await send(USERS.member, { message: "Hi", recipient_member: USERS.member.id })).error?.code).toBe("22023");
    expect((await send(USERS.member, { message: "   ", recipient_member: USERS.oc.id })).error?.code).toBe("22023");
    expect((await send(USERS.member, { message: "x".repeat(501), recipient_member: USERS.oc.id })).error?.code).toBe("22023");
    expect((await send(USERS.member, { message: "Hi", recipient_member: USERS.oc.id, recipient_team: "comms" })).error?.code).toBe("22023");
    expect((await send(USERS.member, { message: "Hi", recipient_team: "newbie" })).error?.code).toBe("22023");
    // A member calling the RPC with their own token cannot store markup.
    for (const drawing of [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 150"><script>alert(1)</script></svg>',
      DRAWING.replace("/>", ' onload="alert(1)"/>'),
      DRAWING.replace("#EC008C", "red"),
      DRAWING.replace('d="M', 'd="javascript:M'),
    ]) {
      expect((await send(USERS.member, { message: "Hi", recipient_member: USERS.oc.id, drawing })).error?.code, drawing).toBe("22023");
    }
    expect((await call(await as(USERS.newcomer), "send_sugar", { message: "Hi", recipient_member: USERS.oc.id })).error?.code).toBe("42501");
    expect((await call(anonClient(), "send_sugar", { message: "Hi", recipient_member: USERS.oc.id })).error).not.toBeNull();
  });

  it("the action sanitises the drawing and stores the canonical form", async () => {
    const ctx = await actionContext(USERS.member);
    const res = await sendSugar(ctx, {
      to: { kind: "member", id: USERS.helper.id },
      message: "  Thanks for carrying the boxes!  ",
      drawingSvg: '<svg viewBox="0 0 358 150"><script>x</script><path d="M1,1L9,9" stroke="#00aeef" onclick="x()"/></svg>',
      drawingAlt: "A blue line",
    });
    expect(res.ok).toBe(true);
    const [row] = await sql<Json>("sugar_notes", (q) => q.eq("id", (res as { data: string }).data));
    expect(row!.body).toBe("Thanks for carrying the boxes!");
    expect(row!.drawing_svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 150"><path d="M 1 1 L 9 9" fill="none" stroke="#00AEEF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    );
    expect(row).toMatchObject({ status: "visible", visibility: "public", source: "member", semester: semesterIdOf(new Date()) });
  });

  it("initial status follows the moderation table", async () => {
    // From the Events test user, so the per-author limits of the other tests stay free.
    const statusOf = async (to: SeedUser, args: Json) => {
      const id = await ok<string>(await as(USERS.events), "send_sugar", { recipient_member: to.id, message: "Status check", ...args });
      return (await sql<{ status: string }>("sugar_notes", (q) => q.eq("id", id)))[0]!.status;
    };
    expect(await statusOf(USERS.volunteer2, { is_public: true, anonymous: false })).toBe("visible");
    expect(await statusOf(USERS.member, { is_public: false, anonymous: false })).toBe("visible");
    expect(await statusOf(USERS.comms, { is_public: false, anonymous: true })).toBe("visible");
    expect(await statusOf(USERS.finance, { is_public: true, anonymous: true })).toBe("pending");
  });

  describe("an anonymous public note", () => {
    let note: string;
    // An author who sends nothing else, so no trace of them may appear anywhere.
    const author = USERS.finance;
    const authorTraces = [author.id, author.email, author.name];
    const clean = (data: unknown) => {
      const text = JSON.stringify(data ?? null);
      for (const t of authorTraces) expect(text, t).not.toContain(t);
      const mine = JSON.stringify(data ?? null).includes(note);
      if (mine) expect(text).not.toMatch(new RegExp(`"id":"${note}"[^}]*"author_(name|id)":"`));
    };

    beforeAll(async () => {
      note = await ok<string>(await as(author), "send_sugar", { recipient_member: USERS.oc.id, message: "You were amazing at the lake", anonymous: true, drawing: DRAWING, event: event.id });
    });

    it("waits for the recipient's OK and is invisible to everyone else until then", async () => {
      for (const role of ROLES) {
        const c = await clientFor(role);
        const board = await call<Json[]>(c, "sugar_board", { board_kind: "member", board_id: USERS.oc.id, tab: "public" });
        expect((board.data ?? []).some((n) => n.id === note), role).toBe(false);
        const latest = await call<Json[]>(c, "sugar_latest", { max_rows: 12 });
        expect((latest.data ?? []).some((n) => n.id === note), role).toBe(false);
        const pending = await call<Json[]>(c, "sugar_pending_for_me");
        expect((pending.data ?? []).some((n) => n.id === note), role).toBe(role === "oc");
        if (role === "oc") clean(pending.data);
      }
      const [waiting] = (await ok<Json[]>(await as(USERS.oc), "sugar_pending_for_me")).filter((n) => n.id === note);
      expect(waiting).toMatchObject({ author_id: null, author_name: null, author_label: "Anonymous", can_approve: true, can_react: false, reactions: null });
      // Not even for its author.
      const own = await ok<Json[]>(await as(author), "sugar_board", { board_kind: "member", board_id: USERS.oc.id });
      expect(own.some((n) => n.id === note)).toBe(false);
    });

    it("only the recipient approves; then everyone sees it – never with its author", async () => {
      for (const u of [USERS.member, USERS.helper, USERS.executive]) {
        expect((await call(await as(u), "sugar_approve", { note })).error?.code, u.email).toBe("42501");
      }
      await ok(await as(USERS.oc), "sugar_approve", { note });
      for (const role of ROLES) {
        const c = await clientFor(role);
        const board = await call<Json[]>(c, "sugar_board", { board_kind: "member", board_id: USERS.oc.id });
        const latest = await call<Json[]>(c, "sugar_latest", { max_rows: 12 });
        const reactors = await call(c, "sugar_note_reactors", { note });
        const together = await call(c, "together_data", { semester });
        const show = await call(c, "show_data", { audience: "members" });
        const showPublic = await call(c, "show_data", { audience: "public" });
        const member = !["anon", "newcomer"].includes(role);
        expect((board.data ?? []).some((n) => n.id === note), role).toBe(member);
        for (const d of [board.data, latest.data, reactors.data, together.data, show.data, showPublic.data]) clean(d);
      }
      const [seen] = (await ok<Json[]>(await as(author), "sugar_board", { board_kind: "member", board_id: USERS.oc.id })).filter((n) => n.id === note);
      // The author learns only that it is theirs.
      expect(seen).toMatchObject({ is_mine: true, author_id: null, author_name: null, author_label: "Anonymous", can_react: false, can_delete: true });
      const { data } = await anonClient().from("site_notes").select("*");
      clean(data);
      expect(data!.find((n) => n.id === note)).toMatchObject({ author_label: "Anonymous", recipient_label: "Olga", event_slug: event.slug });
    });

    it("Board and HR see its author in the admin queue once it is reported – nobody else", async () => {
      await ok(await as(USERS.helper), "sugar_report", { note, reason: "Just checking the queue" });
      expect((await ok<Json[]>(await as(USERS.oc), "sugar_board", { board_kind: "member", board_id: USERS.oc.id })).some((n) => n.id === note)).toBe(false);
      expect(((await anonClient().from("site_notes").select("id")).data ?? []).some((n) => n.id === note)).toBe(false);
      for (const role of ROLES) {
        const res = await call<Json[]>(await clientFor(role), "sugar_admin_queue");
        if (role === "executive" || role === "hr") {
          const item = res.data.find((n) => n.id === note)!;
          expect(item).toMatchObject({ queue: "report", revealed_author_id: author.id, revealed_author_name: author.name, status_before_report: "visible" });
          expect((item.reports as Json[])[0]).toMatchObject({ reason: "Just checking the queue", reporter_name: USERS.helper.name });
        } else {
          expect(res.error, role).not.toBeNull();
          clean(res.data);
        }
      }
      expect((await call(await as(USERS.oc), "sugar_resolve_report", { note, decision: "keep" })).error?.code).toBe("42501");
      await ok(await as(USERS.hr), "sugar_resolve_report", { note, decision: "keep" });
      expect((await sql<Json>("sugar_notes", (q) => q.eq("id", note)))[0]).toMatchObject({ status: "visible", status_before_report: null });
    });
  });

  describe("private notes", () => {
    it("reach only their recipient", async () => {
      const note = await ok<string>(await as(USERS.member), "send_sugar", { recipient_member: USERS.helper.id, message: "Private thanks", is_public: false });
      for (const role of ROLES) {
        const c = await clientFor(role);
        const priv = await call<Json[]>(c, "sugar_board", { board_kind: "member", board_id: USERS.helper.id, tab: "private" });
        const pub = await call<Json[]>(c, "sugar_board", { board_kind: "member", board_id: USERS.helper.id, tab: "public" });
        const latest = await call<Json[]>(c, "sugar_latest", { max_rows: 12 });
        const all = JSON.stringify([priv.data, pub.data, latest.data]);
        expect(all.includes(note), role).toBe(role === "helper");
        if (role !== "helper") expect(priv.error, role).not.toBeNull();
      }
      const [n] = (await ok<Json[]>(await as(USERS.helper), "sugar_board", { board_kind: "member", board_id: USERS.helper.id, tab: "private" })).filter((x) => x.id === note);
      expect(n).toMatchObject({ visibility: "private", author_name: USERS.member.name, reactions: null, can_react: false, can_hide: true });
      const { data } = await anonClient().from("site_notes").select("id");
      expect(data!.some((x) => x.id === note)).toBe(false);
    });

    it("to a team reach every member of the team (and only them)", async () => {
      const note = await ok<string>(await as(USERS.admin), "send_sugar", { recipient_team: "comms", message: "Great posts this month", is_public: false, anonymous: true });
      for (const role of ROLES) {
        const res = await call<Json[]>(await clientFor(role), "sugar_board", { board_kind: "team", board_id: "comms", tab: "private" });
        expect((res.data ?? []).some((n) => n.id === note), role).toBe(role === "comms");
        expect(JSON.stringify(res.data ?? [])).not.toContain(USERS.admin.id);
      }
      expect((await ok<Json[]>(await as(USERS.comms), "sugar_teams")).find((t) => t.team === "comms")).toMatchObject({ label: "Comms team", mine: true });
    });
  });

  describe("reactions, hiding, deleting, unread", () => {
    let note: string;
    beforeAll(async () => {
      note = await ok<string>(await as(USERS.member), "send_sugar", { recipient_member: USERS.volunteer1.id, message: "Thanks for the trip planning" });
    });

    it("toggle on public visible notes, not on your own, private or pending ones", async () => {
      const helper = await as(USERS.helper);
      expect(await ok(helper, "sugar_react_toggle", { note, kind: "heart" })).toBe(true);
      expect(await ok(await as(USERS.oc), "sugar_react_toggle", { note, kind: "heart" })).toBe(true);
      expect(await ok(helper, "sugar_react_toggle", { note, kind: "clap" })).toBe(true);
      expect(await ok(helper, "sugar_react_toggle", { note, kind: "clap" })).toBe(false);
      const [n] = (await ok<Json[]>(helper, "sugar_board", { board_kind: "member", board_id: USERS.volunteer1.id })).filter((x) => x.id === note);
      expect(n).toMatchObject({ reactions: { heart: 2, clap: 0, laugh: 0, sparkle: 0 }, my_reactions: ["heart"], can_react: true });
      expect((await ok<Json[]>(helper, "sugar_note_reactors", { note })).map((r) => r.name).sort()).toEqual([USERS.helper.name, USERS.oc.name].sort());
      expect((await call(await as(USERS.member), "sugar_react_toggle", { note, kind: "heart" })).error?.code).toBe("22023");
      const priv = await ok<string>(await as(USERS.treasurer), "send_sugar", { recipient_member: USERS.helper.id, message: "Psst", is_public: false });
      expect((await call(helper, "sugar_react_toggle", { note: priv, kind: "heart" })).error?.code).toBe("22023");
      const pending = await ok<string>(await as(USERS.oc), "send_sugar", { recipient_member: USERS.helper.id, message: "Guess who", anonymous: true });
      expect((await call(await as(USERS.executive), "sugar_react_toggle", { note: pending, kind: "heart" })).error?.code).toBe("22023");
      expect((await call(anonClient(), "sugar_react_toggle", { note, kind: "heart" })).error).not.toBeNull();
    });

    it("counts unread notes until the board is opened", async () => {
      const v1 = await as(USERS.volunteer1);
      await ok(v1, "sugar_mark_seen", { board_name: "me" });
      const [before] = await ok<{ unread: number }[]>(v1, "sugar_unread_count");
      await ok(await as(USERS.helper), "send_sugar", { recipient_member: USERS.volunteer1.id, message: "Another one" });
      const [after] = await ok<{ unread: number }[]>(v1, "sugar_unread_count");
      expect(after!.unread).toBe(before!.unread + 1);
      await ok(v1, "sugar_mark_seen", { board_name: "me" });
      expect((await ok<{ unread: number }[]>(v1, "sugar_unread_count"))[0]!.unread).toBe(0);
      expect((await call(v1, "sugar_mark_seen", { board_name: "comms" })).error?.code).toBe("42501");
    });

    it("only the recipient hides; the author deletes within 24 hours", async () => {
      expect((await call(await as(USERS.helper), "sugar_hide", { note })).error?.code).toBe("42501");
      await ok(await as(USERS.volunteer1), "sugar_hide", { note });
      expect((await sql<Json>("sugar_notes", (q) => q.eq("id", note)))[0]!.status).toBe("hidden");
      const own = await ok<string>(await as(USERS.member), "send_sugar", { recipient_member: USERS.volunteer1.id, message: "Oops, typo" });
      expect((await call(await as(USERS.volunteer1), "sugar_delete_own", { note: own })).error?.code).toBe("42501");
      const aged = await admin.from("sugar_notes").update({ created_at: hoursFromNow(-25) }).eq("id", own).select("created_at");
      expect(aged.error).toBeNull();
      expect(aged.data).toHaveLength(1);
      expect((await call(await as(USERS.member), "sugar_delete_own", { note: own })).error?.code).toBe("42501");
      await admin.from("sugar_notes").update({ created_at: hoursFromNow(-1) }).eq("id", own);
      await ok(await as(USERS.member), "sugar_delete_own", { note: own });
      expect(await sql("sugar_notes", (q) => q.eq("id", own))).toEqual([]);
    });

    it("a removed note stays removed", async () => {
      const bad = await ok<string>(await as(USERS.helper), "send_sugar", { recipient_member: USERS.volunteer1.id, message: "Not nice" });
      await ok(await as(USERS.oc), "sugar_report", { note: bad, reason: "Rude" });
      await ok(await as(USERS.executive), "sugar_resolve_report", { note: bad, decision: "remove" });
      expect((await sql<Json>("sugar_notes", (q) => q.eq("id", bad)))[0]).toMatchObject({ status: "removed", status_before_report: null });
      expect((await call(await as(USERS.executive), "sugar_resolve_report", { note: bad, decision: "keep" })).error?.code).toBe("22023");
    });
  });

  it("rate limits: 3 per author → recipient and 10 per author in 24 hours", async () => {
    const author = await as(USERS.volunteer2);
    for (let i = 0; i < 3; i++) await ok(author, "send_sugar", { recipient_member: USERS.oc.id, message: `Thanks #${i}` });
    expect((await call(author, "send_sugar", { recipient_member: USERS.oc.id, message: "One more" })).error?.code).toBe("MS430");
    const sent = (await sql("sugar_notes", (q) => q.eq("author_member_id", USERS.volunteer2.id).gte("created_at", hoursFromNow(-24)))).length;
    const others = [USERS.member, USERS.helper, USERS.events, USERS.comms, USERS.finance, USERS.treasurer, USERS.executive, USERS.admin];
    for (let i = sent; i < 10; i++) await ok(author, "send_sugar", { recipient_member: others[i % others.length]!.id, message: `More thanks ${i}` });
    const res = await call(author, "send_sugar", { recipient_team: "hr", message: "Too much" });
    expect(res.error?.code).toBe("MS429");
    const action = await sendSugar(await actionContext(USERS.volunteer2), { to: { kind: "team", id: "hr" }, message: "Too much" });
    expect(action).toMatchObject({ ok: false, error: "failed", message: expect.stringMatching(/a lot of sugar/) });
  });
});

// ── Visibility in the visuals, show mode and the public site ────────────────
describe("visibility in together_data, show_data and site_*", () => {
  const helperTraces = [USERS.helper.id, "Hugo", "Helper", USERS.helper.email];
  const allResponses = async (role: (typeof ROLES)[number]) => {
    const c = await clientFor(role);
    const out: unknown[] = [];
    for (const [fn, args] of [
      ["together_data", { semester }],
      ["show_data", { audience: "members" }],
      ["show_data", { audience: "public" }],
      ["wrapped_me", { semester }],
    ] as const) {
      out.push((await call(c, fn, args)).data);
    }
    for (const view of ["site_events", "site_notes", "site_semester_stats", "site_quilt"]) out.push((await c.from(view as "site_events").select("*")).data);
    return out;
  };

  it("a hidden member is an unnamed dot for members and absent from every response, for every role", async () => {
    await setVisibility(USERS.helper, { visibility_quilt: "hidden", visibility_constellation: "hidden", visibility_screens: "hidden" });
    const together = await ok<{ events: { id: string; contributors: Json[] }[] }>(await as(USERS.member), "together_data", { semester });
    const e = together.events.find((x) => x.id === event.id)!;
    expect(e.contributors).toEqual([
      { role: "oc", id: USERS.oc.id, name: USERS.oc.name, star_id: USERS.oc.id, star_name: USERS.oc.name },
      { role: "oc", id: USERS.volunteer1.id, name: USERS.volunteer1.name, star_id: USERS.volunteer1.id, star_name: USERS.volunteer1.name },
      { role: "helper", id: null, name: null, star_id: null, star_name: null },
    ]);
    for (const role of ROLES) {
      const text = JSON.stringify(await allResponses(role));
      for (const t of helperTraces) expect(text, `${role}: ${t}`).not.toContain(t);
    }
  });

  it("changes apply at once (nothing is cached)", async () => {
    await setVisibility(USERS.helper, { visibility_quilt: "public" });
    const together = await ok<{ events: { id: string; contributors: Json[] }[] }>(await as(USERS.oc), "together_data", { semester });
    expect(together.events.find((x) => x.id === event.id)!.contributors[2]).toMatchObject({ id: USERS.helper.id, name: USERS.helper.name });
    const { data } = await anonClient().from("site_quilt").select("contributors").eq("event_id", event.id).single();
    expect(data!.contributors).toEqual([
      { role: "oc", name: "Olga" },
      { role: "oc", name: "Vera" },
      { role: "helper", name: "Hugo" },
    ]);
  });

  it("'members only' is named inside the app and unnamed in public; public names need the onboarding step", async () => {
    await setVisibility(USERS.helper, { visibility_quilt: "members" });
    await setVisibility(USERS.volunteer1, { onboarding_completed_at: null });
    const members = await ok<{ events: { id: string; contributors: Json[] }[] }>(await as(USERS.member), "together_data", { semester });
    expect(members.events.find((x) => x.id === event.id)!.contributors.map((c) => c.name)).toEqual([USERS.oc.name, USERS.volunteer1.name, USERS.helper.name]);
    const quilt = (await anonClient().from("site_quilt").select("contributors").eq("event_id", event.id).single()).data!.contributors as Json[];
    expect(quilt).toEqual([
      { role: "oc", name: "Olga" },
      { role: "oc", name: null },
      { role: "helper", name: null },
    ]);
    const site = (await anonClient().from("site_events").select("organisers").eq("id", event.id).single()).data!;
    expect(site.organisers).toEqual(["Olga"]);
    const show = await ok<{ quilt: { event_id: string; contributors: Json[] }[] }>(anonClient(), "show_data", { audience: "public" });
    const shown = show.quilt.find((q) => q.event_id === event.id);
    if (shown) {
      expect(shown.contributors.map((c) => c.name)).toEqual(["Olga", null, null]);
      expect(shown.contributors.every((c) => c.id === null)).toBe(true);
    }
    await setVisibility(USERS.helper, { visibility_quilt: "public" });
    await setVisibility(USERS.volunteer1, { onboarding_completed_at: new Date().toISOString() });
  });

  describe("notes on screens", () => {
    let note: string;
    beforeAll(async () => {
      note = await ok<string>(await as(USERS.member), "send_sugar", { recipient_member: USERS.oc.id, message: "On the big screen", event: event.id });
    });
    const inPublic = async () => {
      const site = (await anonClient().from("site_notes").select("*")).data!.find((n) => n.id === note);
      const show = (await ok<{ notes: Json[] }>(anonClient(), "show_data", { audience: "public" })).notes.find((n) => n.id === note);
      return { site, show };
    };
    const inMembersShow = async () => (await ok<{ notes: Json[] }>(await as(USERS.helper), "show_data", { audience: "members" })).notes.find((n) => n.id === note);

    it("appear in public only when the recipient's screens setting is Public", async () => {
      expect((await inPublic()).site).toMatchObject({ text: "On the big screen", author_label: "Mia", recipient_label: "Olga", event_title: "Appreciation Lake Trip" });
      await setVisibility(USERS.oc, { visibility_screens: "members" });
      const pub = await inPublic();
      expect(pub.site).toBeUndefined();
      expect(pub.show).toBeUndefined();
      expect(await inMembersShow()).toMatchObject({ author_label: "Mia", recipient_label: "Olga" });
      await setVisibility(USERS.oc, { visibility_screens: "hidden" });
      expect(await inMembersShow()).toBeUndefined();
      await setVisibility(USERS.oc, { visibility_screens: "public" });
    });

    it("name an author who is not Public as 'A member', and leave out authors who chose 'Not at all'", async () => {
      await setVisibility(USERS.member, { visibility_screens: "members" });
      const pub = await inPublic();
      expect(pub.site).toMatchObject({ author_label: "A member" });
      expect(JSON.stringify(pub)).not.toContain("Mia");
      expect(await inMembersShow()).toMatchObject({ author_label: "Mia" });
      await setVisibility(USERS.member, { visibility_screens: "hidden" });
      expect((await inPublic()).site).toBeUndefined();
      expect(await inMembersShow()).toBeUndefined();
      await setVisibility(USERS.member, { visibility_screens: "public" });
    });

    it("skip private, pending, hidden and reported notes", async () => {
      const priv = await ok<string>(await as(USERS.events), "send_sugar", { recipient_member: USERS.helper.id, message: "Private screen test", is_public: false });
      const pending = await ok<string>(await as(USERS.helper), "send_sugar", { recipient_member: USERS.member.id, message: "Pending screen test", anonymous: true });
      const hidden = await ok<string>(await as(USERS.comms), "send_sugar", { recipient_member: USERS.volunteer1.id, message: "Hidden screen test" });
      await ok(await as(USERS.volunteer1), "sugar_hide", { note: hidden });
      const reported = await ok<string>(await as(USERS.helper), "send_sugar", { recipient_member: USERS.executive.id, message: "Reported screen test" });
      await ok(await as(USERS.oc), "sugar_report", { note: reported });
      const ids = [priv, pending, hidden, reported];
      for (const role of ROLES) {
        const c = await clientFor(role);
        const text = JSON.stringify([(await c.from("site_notes").select("*")).data, (await call(c, "show_data", { audience: "public" })).data, (await call(c, "show_data", { audience: "members" })).data]);
        for (const id of ids) expect(text, `${role} ${id}`).not.toContain(id);
        expect(text).not.toMatch(/Private screen test|Pending screen test|Hidden screen test|Reported screen test/);
      }
    });
  });

  it("no attendee names, keys, rows or member emails / last names in any visual or public response", async () => {
    for (const role of ROLES) {
      const text = JSON.stringify(await allResponses(role));
      for (const leak of [...LEAKS, ...participants.map((p) => p.id)]) expect(text, `${role}: ${leak}`).not.toContain(leak);
      expect(text, role).not.toMatch(/@esnmesa\.org/);
    }
    const anon = anonClient();
    const site = JSON.stringify([(await anon.from("site_events").select("*")).data, (await anon.from("site_notes").select("*")).data, (await anon.from("site_quilt").select("*")).data]);
    for (const last of ["Organiser", "Volunteer", "Helper", "Member"]) expect(site).not.toMatch(new RegExp(`"[^"]*\\b${last}\\b`));
  });

  it("site_events: the public fields of public events only", async () => {
    const { data } = await anonClient().from("site_events").select("*").eq("id", event.id).single();
    expect(data).toMatchObject({
      slug: event.slug, title: "Appreciation Lake Trip", status: "past", family: "trip", description: "Come along to the lake!",
      cover_image_url: null, organisers: ["Olga", "Vera"],
    });
    expect(Object.keys(data!).sort()).toEqual(
      ["category", "cover_image_url", "description", "details", "ends_at", "family", "id", "location", "meeting_point", "meeting_time", "organisers", "price_cents", "price_tba", "slug", "starts_at", "status", "ticket_url", "title", "updated_at"].sort()
    );
    const draft = await createEvent({ title: "Appreciation Draft", status: "draft", starts_at: daysFromNow(20) });
    await admin.from("descriptions").upsert({ event_id: draft.id, status: "approved", approved_text: "x", fields: {} });
    const noText = await createEvent({ title: "Appreciation Undescribed", starts_at: daysFromNow(20) });
    const cancelled = await createEvent({ title: "Appreciation Cancelled", status: "cancelled", starts_at: daysFromNow(20) });
    await admin.from("descriptions").upsert({ event_id: cancelled.id, status: "published", approved_text: "x", fields: {} });
    const ids = ((await anonClient().from("site_events").select("id, status")).data ?? []) as { id: string; status: string }[];
    expect(ids.some((e) => e.id === draft.id)).toBe(false);
    expect(ids.some((e) => e.id === noText.id)).toBe(false);
    expect(ids.find((e) => e.id === cancelled.id)?.status).toBe("cancelled");
  });

  it("site_semester_stats: totals only, countries under 3 people grouped", async () => {
    const { data } = await anonClient().from("site_semester_stats").select("*").eq("semester_id", semester).single();
    expect(data).toMatchObject({ label: expect.stringMatching(/^(Winter \d{4}\/\d{2}|Summer \d{4})$/) });
    expect(data!.checkins).toBeGreaterThanOrEqual(ATTENDEES.length);
    const totals = data!.country_totals as { code: string; total: number }[];
    expect(totals.every((c) => c.code === "other" || c.total >= 3)).toBe(true);
    expect(totals.at(-1)?.code === "other" || totals.every((c) => c.code !== "other")).toBe(true);
  });

  it("with the flag off: no notes, no Quilt, no organiser names, no public show", async () => {
    await admin.from("app_settings").upsert({ key: "appreciation", value: false });
    try {
      const anon = anonClient();
      expect((await anon.from("site_notes").select("id")).data).toEqual([]);
      expect((await anon.from("site_quilt").select("event_id")).data).toEqual([]);
      expect((await anon.from("site_events").select("organisers").eq("id", event.id).single()).data!.organisers).toEqual([]);
      expect((await anon.from("site_semester_stats").select("notes").eq("semester_id", semester).single()).data!.notes).toBeNull();
      expect((await call(anon, "show_data", { audience: "public" })).error?.code).toBe("42501");
      expect((await call(anon, "feedback_recent_events")).error?.code).toBe("42501");
    } finally {
      await admin.from("app_settings").upsert({ key: "appreciation", value: true });
    }
  });
});

// ── Participant feedback ────────────────────────────────────────────────────
describe("participant feedback", () => {
  const ip = () => `test-${uid()}`;
  const submit = (args: Json) => call<Json>(admin, "feedback_submit", { ip_hash: ip(), ...args });

  it("sign_in stores the browser's key (not for kiosk check-ins)", async () => {
    const live = await createEvent({ title: "Appreciation Live Event", starts_at: hoursFromNow(-1), oc: USERS.oc });
    const key = uid();
    const anon = anonClient();
    const base = { event: live.id, last_name: "Testperson", notice_version: "2026-01-01", terms_version: "2026-01-01" };
    expect((await anon.rpc("sign_in", { ...base, first_name: "Keyed", attendee_key: key })).error).toBeNull();
    // The current form without a key keeps working.
    expect((await anon.rpc("sign_in", { ...base, first_name: "Keyless" })).error).toBeNull();
    expect((await (await as(USERS.oc)).rpc("sign_in", { ...base, first_name: "Kiosk", kiosk: true, attendee_key: uid() })).error).toBeNull();
    const rows = await sql<{ first_name: string; attendee_key: string | null }>("participants", (q) => q.eq("event_id", live.id));
    expect(Object.fromEntries(rows.map((r) => [r.first_name, r.attendee_key]))).toEqual({ Keyed: key, Keyless: null, Kiosk: null });
  });

  it("a recognised browser sees its event with the OC's first names and rates it in one tap", async () => {
    const key = ATTENDEES[0]!.key!;
    const open = await ok<Json[]>(anonClient(), "feedback_open_events", { attendee: key });
    const mine = open.find((e) => e.event_id === event.id)!;
    expect(mine).toMatchObject({ title: "Appreciation Lake Trip", slug: event.slug, family: "trip", my_rating: null });
    expect((mine.oc as Json[]).map((o) => o.first_name).sort()).toEqual(["Olga", "Vera"]);
    expect(JSON.stringify(open)).not.toMatch(/Organiser|Volunteer|@esnmesa/);
    expect(await ok<Json[]>(anonClient(), "feedback_open_events", { attendee: uid() })).toEqual([]);
    // Writes only through the server (it adds the IP hash).
    expect((await call(anonClient(), "feedback_submit", { event: event.id, attendee: key, ip_hash: "x", rating: 5 })).error).not.toBeNull();
    expect((await call(await as(USERS.member), "feedback_submit", { event: event.id, attendee: key, ip_hash: "x", rating: 5 })).error).not.toBeNull();

    expect((await submit({ event: event.id, attendee: key, rating: 4 })).data).toMatchObject({ ok: true, verified: true, rated: true, notes: 0 });
    expect((await ok<Json[]>(anonClient(), "feedback_open_events", { attendee: key })).some((e) => e.event_id === event.id)).toBe(false);
    // Later submissions overwrite (one rating per check-in).
    await submit({ event: event.id, attendee: key, rating: 5, improve: "  More snacks  " });
    const rows = await sql<Json>("event_feedback", (q) => q.eq("event_id", event.id).eq("participant_id", participant("Zebulon").id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rating: 5, improve_text: "More snacks", verified: true });
    const rated = await ok<Json[]>(anonClient(), "feedback_open_events", { attendee: key, include_rated: true });
    expect(rated.find((e) => e.event_id === event.id)!.my_rating).toBe(5);
  });

  it("needs a rating before text, a check-in at the event, and an open event", async () => {
    expect((await submit({ event: event.id, attendee: ATTENDEES[2]!.key, improve: "Text first" })).error?.message).toMatch(/face first/);
    expect((await submit({ event: event.id, attendee: uid(), rating: 3 })).error?.code).toBe("22023");
    const old = await createEvent({ title: "Appreciation Long Ago", status: "completed", starts_at: daysFromNow(-9) });
    const key = uid();
    await admin.from("participants").insert({ event_id: old.id, first_name: "Old", last_name: "Timer", notice_version: "2026-01-01", terms_version: "2026-01-01", attendee_key: key });
    expect((await submit({ event: old.id, attendee: key, rating: 3 })).error?.message).toMatch(/no longer takes feedback/);
    expect(await ok<Json[]>(anonClient(), "feedback_open_events", { attendee: key })).toEqual([]);
  });

  it("an unrecognised browser picks the event and its name (first name + initial, ≥ 2 letters, ≤ 10)", async () => {
    const recent = await ok<Json[]>(anonClient(), "feedback_recent_events");
    expect(recent.some((e) => e.event_id === event.id)).toBe(true);
    expect(JSON.stringify(recent)).not.toMatch(/Kettlewhistle|Quixotefield/);
    const key = uid();
    const names = await ok<{ participant_id: string; label: string }[]>(admin, "feedback_event_names", { event: event.id, prefix: "mar", attendee: key, ip_hash: ip() });
    expect(names.map((n) => n.label)).toEqual(["Marisa B.", "Marisol K."]);
    expect((await call(admin, "feedback_event_names", { event: event.id, prefix: "M", attendee: key, ip_hash: ip() })).error?.code).toBe("22023");
    expect((await call(anonClient(), "feedback_event_names", { event: event.id, prefix: "mar", attendee: key, ip_hash: "x" })).error).not.toBeNull();

    // Marisol checked in without a key: this browser takes her row.
    const marisol = names.find((n) => n.label === "Marisol K.")!.participant_id;
    expect(await ok(admin, "feedback_claim", { event: event.id, participant: marisol, attendee: key, ip_hash: ip() })).toBe("linked");
    expect(await ok(admin, "feedback_claim", { event: event.id, participant: marisol, attendee: key, ip_hash: ip() })).toBe("already_yours");
    expect((await submit({ event: event.id, attendee: key, rating: 2 })).data).toMatchObject({ verified: true });
    // Marisa's row has another browser's key: accepted, but unverified.
    const other = uid();
    const marisa = names.find((n) => n.label === "Marisa B.")!.participant_id;
    expect(await ok(admin, "feedback_claim", { event: event.id, participant: marisa, attendee: other, ip_hash: ip() })).toBe("unverified");
    expect((await submit({ event: event.id, attendee: other, participant: marisa, rating: 1 })).data).toMatchObject({ verified: false });
    expect((await sql<Json>("participants", (q) => q.eq("id", marisa)))[0]!.attendee_key).toBe(ATTENDEES[2]!.key);
  });

  it("rate-limits by IP and by key; a filled honeypot stores nothing", async () => {
    const hash = ip();
    let limited = false;
    for (let i = 0; i < 31 && !limited; i++) {
      const r = await call(admin, "feedback_event_names", { event: event.id, prefix: "ot", attendee: uid(), ip_hash: hash });
      limited = r.error?.code === "MS429";
    }
    expect(limited).toBe(true);
    const before = (await sql("event_feedback", (q) => q.eq("event_id", event.id))).length;
    expect((await submit({ event: event.id, attendee: ATTENDEES[3]!.key, rating: 5, thanks: "Spam spam", honeypot: "http://spam.example" })).data).toMatchObject({ ok: true, notes: 0 });
    expect((await sql("event_feedback", (q) => q.eq("event_id", event.id))).length).toBe(before);
  });

  it("a public thank-you to the whole OC waits for an OC's OK, then shows once as '→ OC'", async () => {
    const key = ATTENDEES[3]!.key!;
    const res = await submit({ event: event.id, attendee: key, rating: 5, thanks: "Best trip of my exchange!", sign_as: "Otti" });
    expect(res.data).toMatchObject({ notes: 2, verified: true });
    const notes = await sql<Json>("sugar_notes", (q) => q.eq("event_id", event.id).eq("source", "participant").eq("body", "Best trip of my exchange!"));
    expect(notes.map((n) => n.recipient_member_id).sort()).toEqual([USERS.oc.id, USERS.volunteer1.id].sort());
    expect(new Set(notes.map((n) => n.batch_id)).size).toBe(1);
    expect(notes.every((n) => n.status === "pending")).toBe(true);
    const pending = (await ok<Json[]>(await as(USERS.oc), "sugar_pending_for_me")).filter((n) => n.body === "Best trip of my exchange!");
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ source: "participant", author_label: "Otti", author_name: "Otti", author_id: null, event_title: "Appreciation Lake Trip" });
    expect(JSON.stringify(pending)).not.toMatch(/Fairweatherby|Ottoline/);
    // Helpers cannot approve; the other OC can (for both copies).
    expect((await call(await as(USERS.helper), "sugar_approve", { note: notes[0]!.id })).error?.code).toBe("42501");
    await ok(await as(USERS.volunteer1), "sugar_approve", { note: notes[0]!.id });
    expect((await sql<Json>("sugar_notes", (q) => q.in("id", notes.map((n) => n.id as string)))).every((n) => n.status === "visible")).toBe(true);
    const site = (await anonClient().from("site_notes").select("*")).data!.filter((n) => n.text === "Best trip of my exchange!");
    expect(site).toHaveLength(1);
    expect(site[0]).toMatchObject({ author_label: "Otti", recipient_label: "OC", event_slug: event.slug });
    // One OC not on screens: the batch stays off public surfaces.
    await setVisibility(USERS.volunteer1, { visibility_screens: "members" });
    expect((await anonClient().from("site_notes").select("text")).data!.some((n) => n.text === "Best trip of my exchange!")).toBe(false);
    await setVisibility(USERS.volunteer1, { visibility_screens: "public" });
  });

  it("a private thank-you to one OC goes straight to their private tab", async () => {
    const key = ATTENDEES[0]!.key!;
    const res = await submit({ event: event.id, attendee: key, thanks: "Thank you Olga", thanks_to: [USERS.oc.id], thanks_public: false });
    expect(res.data).toMatchObject({ notes: 1 });
    const priv = await ok<Json[]>(await as(USERS.oc), "sugar_board", { board_kind: "member", board_id: USERS.oc.id, tab: "private" });
    expect(priv.find((n) => n.body === "Thank you Olga")).toMatchObject({ source: "participant", author_label: "A participant", status: "visible" });
    expect((await submit({ event: event.id, attendee: key, thanks: "Hi", thanks_to: [USERS.helper.id] })).error?.code).toBe("22023");
  });

  it("ratings reach only the event's OC and the Board, averages from 3 responses", async () => {
    for (const role of ROLES) {
      const res = await call<Json>(await clientFor(role), "event_feedback_summary", { event: event.id });
      expect(res.error === null, role).toBe(role === "oc" || role === "executive");
    }
    const summary = await ok<Json>(await as(USERS.oc), "event_feedback_summary", { event: event.id });
    // Verified: Zebulon 5, Marisol 2, Ottoline 5 → 3 responses; unverified: 1.
    expect(summary).toMatchObject({ responses: 4, hidden_below: 3, verified: { count: 3, average: 4, distribution: { 1: 0, 2: 1, 3: 0, 4: 0, 5: 2 } }, unverified: { count: 1, average: null } });
    expect(summary.comments).toEqual([{ text: "More snacks", verified: true, created_at: expect.any(String) }]);
    expect(JSON.stringify(summary)).not.toMatch(/Zebulon|Quixotefield|participant_id|attendee_key/);
    await admin.from("event_feedback").delete().eq("event_id", event.id).eq("participant_id", participant("Ottoline").id);
    const fewer = await ok<Json>(await as(USERS.executive), "event_feedback_summary", { event: event.id });
    expect(fewer).toMatchObject({ verified: { count: 2, average: null, distribution: null } });
  });

  it("drops the link to the check-in after the semester", async () => {
    const past = await createEvent({ title: "Appreciation Last Semester", status: "completed", starts_at: daysFromNow(-200) });
    const { data: p } = await admin.from("participants").insert({ event_id: past.id, first_name: "Past", last_name: "Person", notice_version: "2026-01-01", terms_version: "2026-01-01", attendee_key: uid() }).select().single();
    await admin.from("event_feedback").insert({ event_id: past.id, participant_id: p!.id, attendee_key: p!.attendee_key, rating: 4 });
    await ok(admin, "feedback_anonymise");
    expect((await sql<Json>("event_feedback", (q) => q.eq("event_id", past.id)))[0]).toMatchObject({ participant_id: null, attendee_key: null, rating: 4, anonymised_at: expect.any(String) });
    // The key is deleted from the check-in too (opt-in key, kept only for the semester); the name stays.
    expect((await sql<Json>("participants", (q) => q.eq("id", p!.id)))[0]).toMatchObject({ attendee_key: null, first_name: "Past" });
    // This semester's feedback keeps its link.
    expect((await sql<Json>("event_feedback", (q) => q.eq("event_id", event.id).not("participant_id", "is", null))).length).toBeGreaterThan(0);
  });
});

// ── Contributions and Wrapped ───────────────────────────────────────────────
describe("contributions", () => {
  it("together_data orders events by time and counts people, never per person", async () => {
    const data = await ok<{ semester: Json; totals: Json; events: { id: string; starts_at: string; week: number; family: string; checkins: number; countries: number }[] }>(await as(USERS.helper), "together_data", { semester });
    expect(data.semester).toMatchObject({ id: semester, weeks: expect.any(Number) });
    const starts = data.events.map((e) => e.starts_at);
    expect([...starts].sort()).toEqual(starts);
    expect(data.events.find((e) => e.id === event.id)).toMatchObject({ family: "trip", checkins: ATTENDEES.length, countries: 2 });
    expect(Object.keys(data.totals).sort()).toEqual(["attendees_approx", "checkins", "countries", "events", "people"]);
    expect((await call(anonClient(), "together_data", { semester })).error).not.toBeNull();
    expect((await call(await as(USERS.newcomer), "together_data", { semester })).error?.code).toBe("42501");
  });

  it("wrapped_me is the member's own and opens at the end of the semester", async () => {
    const past = semester.endsWith("-1") ? `${Number(semester.slice(0, 4)) - 1}-2` : `${semester.slice(0, 4)}-1`;
    const wrapped = await ok<Json>(await as(USERS.oc), "wrapped_me", { semester: past });
    expect(wrapped).toMatchObject({ available: true, name: USERS.oc.name });
    const now = await ok<Json>(await as(USERS.oc), "wrapped_me", { semester: "2999-2" });
    expect(now).toMatchObject({ available: false, opens_on: "3000-03-18" });
    expect(now).not.toHaveProperty("events");
  });
});
