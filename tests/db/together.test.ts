// Appreciation M3/M4 (Together): together_details() and the notification
// selection in send_appreciation_notifications() (nudges, weekly digest,
// Wrapped is here, participants' notes for the OC), plus the job handlers
// with a stand-in Chat client. Every call names its members (`members`) so
// other people's data on the shared local database stays out of it; what the
// tests create is deleted again.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { USERS, admin, anonClient, as, createEvent, TEST_TAG } from "../helpers/local";
import { semesterIdOf } from "@/lib/appreciation/semester";
import { participantNotes, sugarDigest, thankNudge, wrappedReady } from "@/lib/jobs/appreciation";
import type { Job, JobDeps } from "@/lib/jobs/runner";

const DAY = 86_400_000;
const KINDS = ["chat.thank_nudge", "chat.sugar_digest", "chat.wrapped_ready", "chat.participant_notes"];
let before = new Set<number>(); // jobs of these kinds that were there already
const mine: string[] = [USERS.volunteer2.id, USERS.helper.id];
let flagBefore: unknown = false;
let recent: { id: string }; // ended yesterday (Berlin)
let older: { id: string }; // ended two days ago
const noteIds: string[] = [];

/** 12:00 Berlin (11:00 UTC in winter, 10:00 in summer) on the given day. */
function berlinNoon(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 11));
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "numeric", hourCycle: "h23" }).format(t));
  return new Date(t.getTime() - (hour - 12) * 3_600_000);
}
const noon = berlinNoon(new Date());

async function send(at: Date, members = mine) {
  const { data, error } = await admin.rpc("send_appreciation_notifications", { at: at.toISOString(), members });
  if (error) throw new Error(error.message);
  return data as Record<string, number>;
}
async function jobs(kind: string) {
  const { data } = await admin.from("jobs").select("id, kind, payload, idempotency_key, event_id").eq("kind", kind);
  return (data ?? []).filter((j) => !before.has(j.id)).filter((j) => mine.includes((j.payload as { profile_id?: string }).profile_id ?? "") || [recent?.id, older?.id].includes(j.event_id ?? ""));
}
async function cleanJobs() {
  for (const kind of KINDS) {
    const ids = (await jobs(kind)).map((j) => j.id);
    if (ids.length) await admin.from("jobs").delete().in("id", ids);
  }
}

beforeAll(async () => {
  // Left over from an earlier, interrupted run of this file: ours by key.
  for (const id of mine) await admin.from("jobs").delete().in("kind", KINDS).like("idempotency_key", `%${id}%`);
  before = new Set(((await admin.from("jobs").select("id").in("kind", KINDS)).data ?? []).map((j) => j.id));
  flagBefore = (await admin.from("app_settings").select("value").eq("key", "appreciation").maybeSingle()).data?.value ?? false;
  await admin.from("app_settings").upsert({ key: "appreciation", value: true });
  recent = await createEvent({ title: "Together Nudge Recent", status: "completed", starts_at: new Date(noon.getTime() - DAY - 3 * 3_600_000).toISOString(), oc: USERS.volunteer2, helpers: [USERS.helper] });
  older = await createEvent({ title: "Together Nudge Older", status: "completed", starts_at: new Date(noon.getTime() - 2 * DAY - 3 * 3_600_000).toISOString(), oc: USERS.volunteer2 });
});

afterAll(async () => {
  await cleanJobs();
  if (noteIds.length) await admin.from("sugar_notes").delete().in("id", noteIds);
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", "Together %");
  await admin.from("app_settings").upsert({ key: "appreciation", value: flagBefore as never });
});

describe("together_details", () => {
  it("is for members only and carries no names", async () => {
    expect((await anonClient().rpc("together_details", {})).error).not.toBeNull();
    const { data, error } = await (await as(USERS.member)).rpc("together_details", { semester: semesterIdOf(noon) });
    expect(error).toBeNull();
    const rows = data as { id: string; ends_at: string | null; returning: number; country_codes: string[] }[];
    const row = rows.find((r) => r.id === recent.id)!;
    expect(row).toBeDefined();
    expect(Object.keys(row).sort()).toEqual(["country_codes", "ends_at", "id", "returning"]);
    expect(JSON.stringify(rows)).not.toContain(USERS.volunteer2.name);
    expect((await (await as(USERS.member)).rpc("together_details", { semester: "nope" })).error?.code).toBe("22023");
  });
});

describe("send_appreciation_notifications", () => {
  it("is for the service role only and does nothing while the switch is off", async () => {
    expect((await (await as(USERS.executive)).rpc("send_appreciation_notifications", {})).error).not.toBeNull();
    await admin.from("app_settings").upsert({ key: "appreciation", value: false });
    expect(await send(noon)).toEqual({ off: true });
    await admin.from("app_settings").upsert({ key: "appreciation", value: true });
  });

  it("nudges OC and helpers the day after, at most once per member and day, and never twice for an event", async () => {
    await cleanJobs();
    const first = await send(noon);
    expect(first.nudges).toBe(2);
    const nudges = await jobs("chat.thank_nudge");
    const byProfile = Object.fromEntries(nudges.map((j) => [(j.payload as { profile_id: string }).profile_id, j.event_id]));
    // The most recent event wins for the OC of both.
    expect(byProfile).toEqual({ [USERS.volunteer2.id]: recent.id, [USERS.helper.id]: recent.id });
    expect((await send(new Date(noon.getTime() + 3_600_000))).nudges).toBe(0);
    // Not at night.
    await cleanJobs();
    expect((await send(new Date(noon.getTime() - 8 * 3_600_000))).nudges).toBe(0);
    // The next day: the older event is out of its window, the recent one already sent.
    await send(noon);
    expect((await send(new Date(noon.getTime() + DAY))).nudges).toBe(0);
  });

  it("sends the weekly digest on Sunday evening for notes of that week, once", async () => {
    await cleanJobs();
    const comms = await as(USERS.comms);
    const { data: noteId, error } = await comms.rpc("send_sugar", { recipient_member: USERS.helper.id, message: "Together digest test" });
    expect(error).toBeNull();
    noteIds.push(noteId as string);
    // The coming Sunday, 20:30 Berlin (after the nudge hours), whose week holds the note.
    let sunday = new Date(noon);
    while (new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" }).format(sunday) !== "Sun") sunday = new Date(sunday.getTime() + DAY);
    const at = new Date(sunday.getTime() + 8.5 * 3_600_000);
    expect((await send(new Date(at.getTime() - DAY))).digests).toBe(0); // Saturday
    expect((await send(at, [USERS.helper.id])).digests).toBe(1);
    expect((await send(at, [USERS.helper.id])).digests).toBe(0);
    const [digest] = await jobs("chat.sugar_digest");
    expect(digest!.payload).toMatchObject({ profile_id: USERS.helper.id });

    // The handler sends counts only, never the note's text.
    const sent: { email: string; text: string }[] = [];
    const deps = fakeDeps(sent);
    expect(await sugarDigest(digest as unknown as Job, deps)).toMatchObject({ notified: USERS.helper.email });
    expect(sent[0]!.text).not.toContain("Together digest test");
    expect(sent[0]!.text).toContain("http://app.test/sugar");
  });

  it("tells members their Wrapped is here once per semester, from two weeks before its end", async () => {
    await cleanJobs();
    const sem = semesterIdOf(noon);
    const { data: bounds } = await admin.rpc("semester_bounds", { semester: sem });
    const endsOn = (Array.isArray(bounds) ? bounds[0] : bounds) as { ends_on: string };
    const end = berlinNoon(new Date(`${endsOn.ends_on}T12:00:00Z`));
    expect((await send(new Date(end.getTime() - 20 * DAY), [USERS.volunteer2.id])).wrapped).toBe(0);
    expect((await send(new Date(end.getTime() - 5 * DAY), [USERS.volunteer2.id])).wrapped).toBe(1);
    expect((await send(new Date(end.getTime() - 4 * DAY), [USERS.volunteer2.id])).wrapped).toBe(0);
    const [job] = await jobs("chat.wrapped_ready");
    expect(job!.idempotency_key).toBe(`chat.wrapped_ready:${USERS.volunteer2.id}:${sem}`);
    const sent: { email: string; text: string }[] = [];
    expect(await wrappedReady(job as unknown as Job, fakeDeps(sent))).toMatchObject({ notified: USERS.volunteer2.email });
    expect(sent[0]!.text).toMatch(/Your Semester Wrapped is here\./);
  });

  it("tells the OC about participants' notes waiting, once per new batch", async () => {
    await cleanJobs();
    const { data: p } = await admin
      .from("participants")
      .insert({ event_id: recent.id, first_name: "Pia", last_name: "Participant", notice_version: "2026-01-01", terms_version: "2026-01-01", attendee_key: crypto.randomUUID() })
      .select("id")
      .single();
    const { data: n, error } = await admin
      .from("sugar_notes")
      .insert({ body: "Thanks for the trip!", source: "participant", status: "pending", event_id: recent.id, author_participant_id: p!.id, author_display_name: "Pia", recipient_member_id: USERS.volunteer2.id, semester: semesterIdOf(noon), created_at: new Date(Math.min(noon.getTime(), Date.now()) - 3_600_000).toISOString() })
      .select("id")
      .single();
    expect(error).toBeNull();
    noteIds.push(n!.id);
    expect((await send(noon, [USERS.volunteer2.id])).participant_notes).toBe(1);
    expect((await send(new Date(noon.getTime() + DAY), [USERS.volunteer2.id])).participant_notes).toBe(0);
    const [job] = await jobs("chat.participant_notes");
    const sent: { email: string; text: string }[] = [];
    expect(await participantNotes(job as unknown as Job, fakeDeps(sent))).toBeTruthy();
    expect(sent.map((s) => s.email)).toContain(USERS.volunteer2.email);
    expect(sent[0]!.text).not.toContain("Thanks for the trip!");
  });
});

describe("handlers", () => {
  it("skip members Chat cannot reach instead of failing", async () => {
    const job = { id: "x", kind: "chat.thank_nudge", idempotency_key: "chat.thank_nudge:test", payload: { profile_id: USERS.helper.id, event_id: recent.id } } as unknown as Job;
    const unreachable = fakeDeps([], new Error("Chat DM failed (403)"));
    expect(await thankNudge(job, unreachable)).toEqual({ unreachable: USERS.helper.email });
    await expect(thankNudge(job, fakeDeps([], new Error("boom")))).rejects.toThrow("boom");
    const sent: { email: string; text: string }[] = [];
    expect(await thankNudge(job, fakeDeps(sent))).toEqual({ notified: USERS.helper.email });
    expect(sent[0]!.text).toContain(`http://app.test/sugar/new?event=${recent.id}`);
  });
});

function fakeDeps(sent: { email: string; text: string }[], fail?: Error): JobDeps {
  return {
    admin,
    baseUrl: "http://app.test",
    google: {
      chat: {
        notify: async (email: string, text: string) => {
          if (fail) throw fail;
          sent.push({ email, text });
        },
      },
    },
  } as unknown as JobDeps;
}
