// Members' Google calendars (migration 20261226000200, lib/jobs/googleCalendar.ts),
// written to the fake Google Calendar: what is in them, one job per change,
// only changes sent, on and off.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TEST_TAG, USERS, admin, as, createEvent, daysFromNow, type SeedUser } from "../helpers/local";
import { actionContext } from "./actionContext";
import { createCalendarFeed, setMyGoogleCalendar } from "@/lib/actions/calendar";
import { googleClients } from "@/lib/google";
import { NoCalendarAccountError } from "@/lib/google/calendar";
import { LABELS, entryId } from "@/lib/googleCalendar";
import { enrolCalendars, syncCalendarItem, syncMemberCalendar } from "@/lib/jobs/googleCalendar";
import type { JobDeps } from "@/lib/jobs/runner";

const deps: JobDeps = { admin, google: googleClients(admin, { GOOGLE_MODE: "fake" }), env: { GOOGLE_CALENDAR_SYNC: "on" }, baseUrl: "https://events.example" };
const PEOPLE = [USERS.oc, USERS.member, USERS.executive, USERS.comms];
let event: { id: string };
let board: string;

const job = (payload: object) => ({ payload }) as never;
const syncMember = (u: SeedUser, d = deps) => syncMemberCalendar(job({ profile_id: u.id }), d);
const syncEvent = (d = deps) => syncCalendarItem(job({ uid: `event-${event.id}@mesa` }), d);
const calendarOf = async (u: SeedUser) => (await admin.from("google_calendars").select("*").eq("profile_id", u.id).maybeSingle()).data;
async function entry(u: SeedUser, uid = `event-${event.id}@mesa`) {
  const cal = await calendarOf(u);
  if (!cal?.calendar_id) return null;
  const { data } = await admin.from("fake_calendar_events").select("body, writes").eq("calendar_id", cal.calendar_id).eq("id", entryId(uid)).maybeSingle();
  return data && { ...(data.body as Record<string, unknown>), writes: data.writes };
}
const queued = async (key: string) => (await admin.from("jobs").select("status").eq("idempotency_key", key).maybeSingle()).data;
async function clean() {
  await admin.from("google_calendars").delete().not("profile_id", "is", null);
  await admin.from("fake_calendars").delete().like("id", "fake-%");
  await admin.from("jobs").delete().like("kind", "calendar.%");
}

beforeAll(async () => {
  await clean();
  event = await createEvent({ title: "Calendar sync quiz", starts_at: daysFromNow(6), oc: USERS.oc, helpers_needed: 0 });
  board = (await admin.from("internal_events").insert({ kind: "board_meeting", title: "Calendar sync board", starts_at: daysFromNow(5), created_by: TEST_TAG }).select("id").single()).data!.id;
});
beforeEach(async () => {
  await clean();
  await admin.from("google_calendars").insert(PEOPLE.map((u) => ({ profile_id: u.id })));
  await admin.from("events").update({ title: "Calendar sync quiz", status: "confirmed", starts_at: daysFromNow(6) }).eq("id", event.id);
});
afterAll(async () => {
  await admin.from("internal_events").delete().eq("id", board);
  await admin.from("events").delete().eq("id", event.id);
  await clean();
});

describe("a member's calendar", () => {
  it("is theirs, with their duties apart from the other events and nothing they may not see", async () => {
    for (const u of PEOPLE) await syncMember(u);
    const cal = await calendarOf(USERS.oc);
    expect((await admin.from("fake_calendars").select("email, summary").eq("id", cal!.calendar_id!).single()).data).toEqual({ email: USERS.oc.email, summary: "MESA Events" });
    expect(await entry(USERS.oc)).toMatchObject({ summary: "OC: Calendar sync quiz", eventLabelId: LABELS.oc.id, transparency: "opaque" });
    expect(await entry(USERS.member)).toMatchObject({ summary: "Calendar sync quiz", eventLabelId: LABELS.event.id, transparency: "transparent" });
    expect(await entry(USERS.member, `internal-${board}@mesa`)).toBeNull();
    expect(await entry(USERS.executive, `internal-${board}@mesa`)).toMatchObject({ eventLabelId: LABELS.internal.id });
    // Every position sees board meetings in the app (sees_board_meetings()), so in the calendar too (2026-12-26).
    expect((await (await as(USERS.comms)).rpc("sees_board_meetings")).data).toBe(true);
    expect(await entry(USERS.comms, `internal-${board}@mesa`)).toMatchObject({ eventLabelId: LABELS.internal.id });
    // Again: nothing is sent, no second calendar.
    expect(await syncMember(USERS.oc)).toEqual({ sent: 0 });
    expect((await calendarOf(USERS.oc))!.calendar_id).toBe(cal!.calendar_id);
  });

  it("follows a moved event, a roster change, a cancellation and a dropped event", async () => {
    for (const u of PEOPLE) await syncMember(u);
    const key = `calendar.sync_item:event-${event.id}@mesa`;
    await admin.from("jobs").delete().eq("idempotency_key", key);
    const later = daysFromNow(8);
    await admin.from("events").update({ starts_at: later }).eq("id", event.id);
    expect(await queued(key)).toEqual({ status: "pending" });
    expect(await syncEvent()).toEqual({ sent: 4, failed: 0 });
    expect(await entry(USERS.member)).toMatchObject({ start: { dateTime: later } });

    await admin.from("jobs").delete().eq("idempotency_key", key);
    const { data: a } = await admin.from("assignments").insert({ event_id: event.id, profile_id: USERS.member.id, role: "helper" }).select("id").single();
    expect(await queued(key)).not.toBeNull();
    // Only the one whose part changed.
    expect(await syncEvent()).toEqual({ sent: 1, failed: 0 });
    expect(await entry(USERS.member)).toMatchObject({ summary: "Helper: Calendar sync quiz", eventLabelId: LABELS.helper.id });
    await admin.from("assignments").delete().eq("id", a!.id);
    await syncEvent();
    expect(await entry(USERS.member)).toMatchObject({ summary: "Calendar sync quiz" });

    await admin.from("events").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: USERS.events.email, cancel_reason: "Storm" }).eq("id", event.id);
    await syncEvent();
    expect(await entry(USERS.oc)).toMatchObject({ summary: "Cancelled: OC: Calendar sync quiz", transparency: "transparent" });
    await admin.from("events").update({ status: "dropped" }).eq("id", event.id);
    await syncEvent();
    expect(await entry(USERS.oc)).toBeNull();
  });

  it("one member's trouble does not hold up the others", async () => {
    for (const u of PEOPLE) await syncMember(u);
    await admin.from("events").update({ title: "Calendar sync quiz 2" }).eq("id", event.id);
    const real = deps.google.calendar;
    const flaky = Object.create(real) as typeof real;
    flaky.putEntry = async (email, ...rest) => {
      if (email === USERS.oc.email) throw new Error("503");
      return real.putEntry(email, ...rest);
    };
    expect(await syncEvent({ ...deps, google: { ...deps.google, calendar: flaky } })).toEqual({ sent: 3, failed: 1 });
    expect(await queued(`calendar.sync_member:${USERS.oc.id}`)).toEqual({ status: "pending" });
    await syncMember(USERS.oc);
    expect(await entry(USERS.oc)).toMatchObject({ summary: "OC: Calendar sync quiz 2" });
  });

  it("without a Google account it waits quietly; a setup fault fails the job", async () => {
    const real = deps.google.calendar;
    const broken = (err: Error) => {
      const c = Object.create(real) as typeof real;
      c.createCalendar = async () => {
        throw err;
      };
      return { ...deps, google: { ...deps.google, calendar: c } };
    };
    expect(await syncMember(USERS.member, broken(new NoCalendarAccountError("invalid_grant")))).toEqual({ skipped: "no Google account" });
    await expect(syncMember(USERS.member, broken(new Error("unauthorized_client")))).rejects.toThrow("unauthorized_client");
    expect((await calendarOf(USERS.member))!.last_error).toBe("unauthorized_client");
  });
});

describe("on and off", () => {
  it("off removes the calendar, on brings it back; deleting it in Google counts as off", async () => {
    await syncMember(USERS.member);
    const first = (await calendarOf(USERS.member))!.calendar_id!;
    expect((await setMyGoogleCalendar(await actionContext(USERS.member), { on: false })).ok).toBe(true);
    expect(await syncMember(USERS.member)).toEqual({ removed: true });
    expect((await admin.from("fake_calendars").select("id").eq("id", first)).data).toEqual([]);
    expect((await setMyGoogleCalendar(await actionContext(USERS.member), { on: true })).ok).toBe(true);
    await syncMember(USERS.member);
    const second = (await calendarOf(USERS.member))!.calendar_id!;
    expect(await entry(USERS.member)).not.toBeNull();

    await admin.from("fake_calendars").delete().eq("id", second);
    await admin.from("events").update({ title: "Calendar sync quiz 3" }).eq("id", event.id);
    await syncEvent();
    expect(await calendarOf(USERS.member)).toMatchObject({ enabled: false, calendar_id: null });
  });

  it("members with access get one by themselves, those without the rules accepted do not", async () => {
    await clean();
    await enrolCalendars(job({}), deps);
    expect(await calendarOf(USERS.helper)).toMatchObject({ enabled: true, calendar_id: null });
    expect(await calendarOf(USERS.newcomer)).toBeNull();
    expect(await queued(`calendar.sync_member:${USERS.helper.id}`)).toEqual({ status: "pending" });
    // Access lost afterwards: the calendar is left alone, not emptied.
    await admin.from("google_calendars").insert({ profile_id: USERS.newcomer.id });
    expect(await syncMember(USERS.newcomer)).toEqual({ skipped: "no access" });
  });

  it("switched off, nothing is sent and the iCal link works; switched on, there are no new links", async () => {
    const off = { ...deps, env: {} };
    expect(await syncMember(USERS.member, off)).toMatchObject({ skipped: expect.any(String) });
    expect(await enrolCalendars(job({}), off)).toMatchObject({ skipped: expect.any(String) });
    process.env.GOOGLE_CALENDAR_SYNC = "on";
    try {
      expect((await createCalendarFeed(await actionContext(USERS.member), {})).ok).toBe(false);
    } finally {
      delete process.env.GOOGLE_CALENDAR_SYNC;
    }
    // Members see only their own row.
    const { data } = await (await as(USERS.member)).from("google_calendars").select("profile_id");
    expect(data).toEqual([{ profile_id: USERS.member.id }]);
  });
});
