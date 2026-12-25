// Members' Google calendars (migration 20261226000200, lib/googleCalendar.ts):
//   calendar.enrol       – members without a calendar get one; nightly all are looked over
//   calendar.sync_member – one member's whole calendar (created when missing, removed when turned off)
//   calendar.sync_item   – one event or internal event in everybody's calendar, after a change
// google_calendar_entries remembers what was written, so only changes are sent.
import { createHash } from "node:crypto";
import type { JobDeps, JobHandler } from "@/lib/jobs/runner";
import { CalendarGoneError, NoCalendarAccountError } from "@/lib/google/calendar";
import { CALENDAR_DESCRIPTION, CALENDAR_NAME, LABELS, calendarEntry, entryId, googleCalendarSync, type CalendarItem } from "@/lib/googleCalendar";

/** Requests to Google at the same time. */
const PARALLEL = 5;
/** Entries older than this stay in the calendar as they are (google_calendar_items() looks 30 days back). */
const FORGET_MS = 29 * 86_400_000;
const OFF = { skipped: "GOOGLE_CALENDAR_SYNC is off" };

type Target = { profile_id: string; email: string; calendar_id: string };
type Entry = { uid: string; content_hash: string; starts_at: string };

const text = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 500);

async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) await work(next);
    })
  );
}

/** Writes, changes or removes one entry; true when something was sent. */
async function syncEntry({ admin, google, baseUrl }: JobDeps, to: Target, item: CalendarItem | null, before: Entry | undefined): Promise<boolean> {
  if (!item) {
    if (!before) return false;
    if (Date.parse(before.starts_at) > Date.now() - FORGET_MS) await google.calendar.deleteEntry(to.email, to.calendar_id, entryId(before.uid));
    const { error } = await admin.from("google_calendar_entries").delete().eq("profile_id", to.profile_id).eq("uid", before.uid);
    if (error) throw new Error(error.message);
    return true;
  }
  const body = calendarEntry(item, baseUrl);
  const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 32);
  if (before?.content_hash === hash) return false;
  await google.calendar.putEntry(to.email, to.calendar_id, entryId(item.uid), body);
  const { error } = await admin.from("google_calendar_entries").upsert({ profile_id: to.profile_id, uid: item.uid, content_hash: hash, starts_at: item.starts_at });
  if (error) throw new Error(error.message);
  return true;
}

async function update(deps: JobDeps, profileId: string, patch: { enabled?: boolean; calendar_id?: string | null; synced_at?: string; last_error?: string | null }) {
  const { error } = await deps.admin.from("google_calendars").update(patch).eq("profile_id", profileId);
  if (error) throw new Error(error.message);
}

async function forget(deps: JobDeps, profileId: string) {
  const { error } = await deps.admin.from("google_calendar_entries").delete().eq("profile_id", profileId);
  if (error) throw new Error(error.message);
}

/** The member deleted the calendar in Google: that is their "off". They can turn it on again in the app. */
async function removedInGoogle(deps: JobDeps, profileId: string) {
  await forget(deps, profileId);
  await update(deps, profileId, { enabled: false, calendar_id: null, last_error: null });
}

export const enrolCalendars: JobHandler = async (job, deps) => {
  if (!googleCalendarSync(deps.env)) return OFF;
  const { data, error } = await deps.admin.rpc("enrol_google_calendars", { everyone: (job.payload as { everyone?: boolean }).everyone === true });
  if (error) throw new Error(error.message);
  return { queued: data };
};

export const syncMemberCalendar: JobHandler = async (job, deps) => {
  if (!googleCalendarSync(deps.env)) return OFF;
  const id = (job.payload as { profile_id?: string }).profile_id;
  if (!id) throw new Error("Job without profile_id");
  const { admin, google } = deps;
  const { data: row, error } = await admin.from("google_calendars").select("*, profiles(email)").eq("profile_id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return { skipped: "no calendar wanted" };
  const email = (row.profiles as unknown as { email: string }).email;
  try {
    if (!row.enabled) {
      if (row.calendar_id) await google.calendar.deleteCalendar(email, row.calendar_id);
      await forget(deps, id);
      await update(deps, id, { calendar_id: null, last_error: null });
      return { removed: !!row.calendar_id };
    }
    const { data: rows, error: e1 } = await admin.rpc("google_calendar_items", { member: id });
    if (e1) throw new Error(e1.message);
    if (!rows?.length) return { skipped: "no access" };
    let calendarId = row.calendar_id;
    if (!calendarId) {
      calendarId = await google.calendar.createCalendar(email, { summary: CALENDAR_NAME, description: CALENDAR_DESCRIPTION, labels: Object.values(LABELS) });
      // Saved at once: a retry must not make a second one.
      await forget(deps, id);
      await update(deps, id, { calendar_id: calendarId });
    }
    const { data: entries, error: e2 } = await admin.from("google_calendar_entries").select("uid, content_hash, starts_at").eq("profile_id", id);
    if (e2) throw new Error(e2.message);
    const to = { profile_id: id, email, calendar_id: calendarId };
    const before = new Map((entries ?? []).map((e) => [e.uid, e]));
    const items = rows.filter((r) => r.uid) as CalendarItem[];
    const wanted = new Set(items.map((i) => i.uid));
    let sent = 0;
    await each(
      [...items.map((item) => ({ item, was: before.get(item.uid) })), ...[...before.values()].filter((e) => !wanted.has(e.uid)).map((was) => ({ item: null, was }))],
      async ({ item, was }) => {
        if (await syncEntry(deps, to, item, was)) sent++;
      }
    );
    await update(deps, id, { synced_at: new Date().toISOString(), last_error: null });
    return { sent };
  } catch (err) {
    if (err instanceof CalendarGoneError) {
      await removedInGoogle(deps, id);
      return { skipped: "deleted in Google" };
    }
    await update(deps, id, { last_error: text(err) });
    // Suspended or gone: nothing to repeat, the nightly run tries again.
    if (err instanceof NoCalendarAccountError) return { skipped: "no Google account" };
    throw err;
  }
};

export const syncCalendarItem: JobHandler = async (job, deps) => {
  if (!googleCalendarSync(deps.env)) return OFF;
  const uid = (job.payload as { uid?: string }).uid;
  if (!uid) throw new Error("Job without uid");
  const { admin } = deps;
  const [{ data: rows, error }, { data: entries, error: e2 }] = await Promise.all([
    admin.rpc("google_calendar_items", { item: uid }),
    admin.from("google_calendar_entries").select("profile_id, uid, content_hash, starts_at").eq("uid", uid),
  ]);
  if (error ?? e2) throw new Error((error ?? e2)!.message);
  const before = new Map((entries ?? []).map((e) => [e.profile_id, e]));
  let sent = 0;
  let failed = 0;
  await each(rows ?? [], async (r) => {
    try {
      if (await syncEntry(deps, r as Target, r.uid ? (r as CalendarItem) : null, before.get(r.profile_id))) sent++;
    } catch (err) {
      if (err instanceof CalendarGoneError) return removedInGoogle(deps, r.profile_id);
      // One member's trouble does not hold up the others: their own job repeats it.
      failed++;
      const { error: e } = await admin.rpc("enqueue_google_calendar", { member: r.profile_id, wait_seconds: 60 });
      if (e) throw new Error(e.message);
    }
  });
  return { sent, failed };
};
