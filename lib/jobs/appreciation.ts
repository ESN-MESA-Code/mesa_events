// Appreciation direct messages (2026-12-13): the jobs that
// public.send_appreciation_notifications() enqueues (migration
// 20261213003000). Each handler looks again when it runs – the switch, the
// event, the counts – and skips what no longer applies. A member Chat cannot
// reach (no direct message possible: not in Chat, bot blocked) is skipped
// and recorded, not retried; other errors are retried by the runner. Message
// ids are derived from the job's key, so a retry never sends twice.
import { createHash } from "node:crypto";
import type { Job, JobDeps, JobHandler } from "@/lib/jobs/runner";
import { semesterLabel } from "@/lib/appreciation/semester";
import { featureEnabledInDb } from "@/lib/features";
import { isUnreachable, participantNotesMessage, sugarDigestMessage, thankNudgeMessage, wrappedReadyMessage } from "@/lib/together/notifications";

type Payload = { profile_id?: string; event_id?: string; semester?: string; since?: string; until?: string };

const messageId = (job: Job, suffix = "") => `appr-${createHash("sha256").update(job.idempotency_key + suffix).digest("hex").slice(0, 40)}`;

async function profile(deps: JobDeps, id: string | undefined) {
  if (!id) throw new Error("Job without profile_id");
  const { data, error } = await deps.admin.from("profiles").select("id, email").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Sends one direct message; false when Chat cannot reach the person. */
async function dm(deps: JobDeps, email: string, text: string, id: string): Promise<boolean> {
  try {
    await deps.google.chat.notify(email, text, id);
    return true;
  } catch (err) {
    if (isUnreachable(err)) return false;
    throw err;
  }
}

async function switchedOn(deps: JobDeps) {
  return featureEnabledInDb(deps.admin, "appreciation");
}

/** "Want to thank someone from <event>?" the day after, to one OC or helper. */
export const thankNudge: JobHandler = async (job, deps) => {
  const p = job.payload as Payload;
  if (!(await switchedOn(deps))) return { skipped: "appreciation off" };
  const person = await profile(deps, p.profile_id);
  if (!person) return { skipped: "member gone" };
  const { data: event, error } = await deps.admin.from("events").select("id, title, status").eq("id", p.event_id ?? "").maybeSingle();
  if (error) throw new Error(error.message);
  if (!event || event.status === "cancelled" || event.status === "dropped") return { skipped: "event gone" };
  const text = thankNudgeMessage(event.title, `${deps.baseUrl}/sugar/new?event=${event.id}`);
  return (await dm(deps, person.email, text, messageId(job))) ? { notified: person.email } : { unreachable: person.email };
};

/** Sunday evening: the week's notes on the member's own board, counts only. */
export const sugarDigest: JobHandler = async (job, deps) => {
  const p = job.payload as Payload;
  if (!(await switchedOn(deps))) return { skipped: "appreciation off" };
  const person = await profile(deps, p.profile_id);
  if (!person) return { skipped: "member gone" };
  const { data, error } = await deps.admin
    .from("sugar_notes")
    .select("id, visibility, batch_id")
    .eq("recipient_member_id", person.id)
    .eq("status", "visible")
    .gte("created_at", p.since ?? "")
    .lt("created_at", p.until ?? "");
  if (error) throw new Error(error.message);
  const notes = data ?? [];
  const text = sugarDigestMessage(
    { public: notes.filter((n) => n.visibility === "public").length, private: notes.filter((n) => n.visibility === "private").length },
    `${deps.baseUrl}/sugar`
  );
  if (!text) return { skipped: "no new notes" };
  return (await dm(deps, person.email, text, messageId(job))) ? { notified: person.email, notes: notes.length } : { unreachable: person.email };
};

/** "Your Semester Wrapped is here." once per semester. */
export const wrappedReady: JobHandler = async (job, deps) => {
  const p = job.payload as Payload;
  if (!(await switchedOn(deps))) return { skipped: "appreciation off" };
  const person = await profile(deps, p.profile_id);
  if (!person) return { skipped: "member gone" };
  const sem = p.semester && /^\d{4}-[12]$/.test(p.semester) ? p.semester : null;
  if (!sem) throw new Error("Job without semester");
  const text = wrappedReadyMessage(semesterLabel(sem), `${deps.baseUrl}/wrapped?semester=${sem}`);
  return (await dm(deps, person.email, text, messageId(job))) ? { notified: person.email } : { unreachable: person.email };
};

/** Participants' thank-yous waiting for the event's OC (the in-app badge is the Sugar Board's). */
export const participantNotes: JobHandler = async (job, deps) => {
  const p = job.payload as Payload;
  if (!(await switchedOn(deps))) return { skipped: "appreciation off" };
  const [{ data: event, error }, { data: notes, error: e2 }, { data: ocs, error: e3 }] = await Promise.all([
    deps.admin.from("events").select("id, title").eq("id", p.event_id ?? "").maybeSingle(),
    deps.admin.from("sugar_notes").select("id, batch_id").eq("event_id", p.event_id ?? "").eq("source", "participant").eq("status", "pending"),
    deps.admin.from("assignments").select("profiles(email)").eq("event_id", p.event_id ?? "").eq("role", "oc").eq("status", "active"),
  ]);
  for (const e of [error, e2, e3]) if (e) throw new Error(e.message);
  if (!event) return { skipped: "event gone" };
  // One participant's note to several OCs is one batch: one thank-you.
  const pending = new Set((notes ?? []).map((n) => n.batch_id ?? n.id)).size;
  const text = participantNotesMessage(pending, event.title, `${deps.baseUrl}/sugar`);
  if (!text) return { skipped: "nothing waiting" };
  const emails = [...new Set((ocs ?? []).flatMap((a) => {
    const prof = a.profiles as { email: string } | { email: string }[] | null;
    return (Array.isArray(prof) ? prof : prof ? [prof] : []).map((x) => x.email);
  }))].sort();
  if (!emails.length) return { skipped: "no OC" };
  const notified: string[] = [];
  const unreachable: string[] = [];
  for (const email of emails) ((await dm(deps, email, text, messageId(job, email))) ? notified : unreachable).push(email);
  return { notified, unreachable, pending };
};
