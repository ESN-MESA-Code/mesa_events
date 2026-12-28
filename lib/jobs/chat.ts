// Chat jobs: spaces per event, their members, roster messages. Every step is
// idempotent (request ids, message ids, recorded members), so a retry after
// a failure halfway through finishes the work without duplicates.
import { createHash } from "node:crypto";
import type { Job, JobDeps, JobHandler } from "@/lib/jobs/runner";
import { photosIn } from "@/lib/photos";
import { refreshStatus, statusThread } from "@/lib/jobs/chatStatus";
import { descriptionDueAt } from "@/lib/reminders";
import { eventAddress, formatVenue } from "@/lib/address";
import { eventMeeting, meetingLine } from "@/lib/meeting";
import { eventDateMismatch } from "@/lib/description/prefill";
import { coerceFields } from "@/lib/description/template";
import { cancellationMessage, eventChangedMessage, eventStatusMessage, joinedMessage, remindOcMessage, rosterMessage, spaceDescription, spaceDisplayName, spaceGuidelines, welcomeMessage, type SpacePerson } from "@/lib/chatMessages";

const eventIdOf = (job: Job) => {
  const id = (job.payload as { event_id?: string }).event_id;
  if (!id) throw new Error("Job without event_id");
  return id;
};

const eventUrl = (deps: JobDeps, id: string) => `${deps.baseUrl}/events/${id}`;

async function loadEvent(deps: JobDeps, id: string) {
  const { data, error } = await deps.admin.from("events").select("id, title, starts_at, status, chat_space_name, chat_space_url").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function roster(deps: JobDeps, eventId: string): Promise<SpacePerson[]> {
  const { data, error } = await deps.admin.rpc("chat_space_roster", { event: eventId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ email: r.email, name: r.full_name, kind: r.kind as SpacePerson["kind"] }));
}

/** Adds missing members, removes people the platform added who left the roster, refreshes the details. */
async function syncMembers(deps: JobDeps, event: NonNullable<Awaited<ReturnType<typeof loadEvent>>>) {
  const space = event.chat_space_name!;
  const people = await roster(deps, event.id);
  const wanted = new Set(people.map((p) => p.email));
  const { data: recorded, error } = await deps.admin.from("event_chat_members").select("email").eq("event_id", event.id);
  if (error) throw new Error(error.message);
  const have = new Set((recorded ?? []).map((r) => r.email));

  const added: string[] = [];
  const removed: string[] = [];
  for (const email of [...wanted].sort()) {
    if (have.has(email)) continue;
    await deps.google.chat.addMember(space, email);
    const { error: e } = await deps.admin.from("event_chat_members").upsert({ event_id: event.id, email });
    if (e) throw new Error(e.message);
    added.push(email);
  }
  for (const email of [...have].sort()) {
    if (wanted.has(email)) continue;
    await deps.google.chat.removeMember(space, email);
    const { error: e } = await deps.admin.from("event_chat_members").delete().eq("event_id", event.id).eq("email", email);
    if (e) throw new Error(e.message);
    removed.push(email);
  }
  await deps.google.chat.updateSpaceDetails(space, {
    description: spaceDescription(event, people),
    guidelines: spaceGuidelines(event, people, eventUrl(deps, event.id)),
  });
  return { people, added, removed };
}

export const createSpace: JobHandler = async (job, deps) => {
  const event = await loadEvent(deps, eventIdOf(job));
  if (!event || ["draft", "dropped", "cancelled"].includes(event.status)) return { skipped: "event not running" };
  if (!event.chat_space_name) {
    const space = await deps.google.chat.createSpace({ displayName: spaceDisplayName(event), requestId: `mesa-event-${event.id}` });
    const { error } = await deps.admin.from("events").update({ chat_space_name: space.name, chat_space_url: space.url }).eq("id", event.id);
    if (error) throw new Error(error.message);
    event.chat_space_name = space.name;
    event.chat_space_url = space.url;
  }
  const { people, added } = await syncMembers(deps, event);
  // The pinned status first, so the hello below can point at it.
  await refreshStatus(deps, event.id);
  await deps.google.chat.postMessage(event.chat_space_name, welcomeMessage(event, people), `welcome-${event.id}`);
  return { space: event.chat_space_name, added: added.length };
};

export const syncSpaceMembers: JobHandler = async (job, deps) => {
  const event = await loadEvent(deps, eventIdOf(job));
  if (!event) return { skipped: "event gone" };
  if (!event.chat_space_name) {
    // The space is still being created; that job syncs the members too.
    return { skipped: "no space yet" };
  }
  const { added, removed } = await syncMembers(deps, event);
  return { added, removed };
};

/**
 * Someone joined after the space was made (private.chat_on_joined(), 2026-12-28):
 * mentioned in the main conversation, however they got the slot. The space's
 * members first – a mention reaches only people who are in it.
 */
export const joined: JobHandler = async (job, deps) => {
  const event = await loadEvent(deps, eventIdOf(job));
  if (!event?.chat_space_name) return { skipped: "no space" };
  if (!["confirmed", "understaffed"].includes(event.status) || Date.parse(event.starts_at) <= Date.now()) return { skipped: "event over or not running" };
  const { data: a, error } = await deps.admin
    .from("assignments")
    .select("id, role, status, profiles(email)")
    .eq("id", (job.payload as { assignment_id: string }).assignment_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const email = (a?.profiles as { email: string } | null)?.email;
  if (!a || a.status !== "active" || !email) return { skipped: "not on the team any more" };
  await syncMembers(deps, event);
  await deps.google.chat.postMessage(event.chat_space_name, joinedMessage(event.title, email, a.role as "oc" | "helper", eventUrl(deps, event.id)), `joined-${a.id}-${a.role}`);
  return { welcomed: email };
};

export const rosterChange: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; kind: "dropout" | "claim"; profile_id: string; role: "oc" | "helper"; assignment_id: string };
  const event = await loadEvent(deps, p.event_id);
  if (!event) return { skipped: "event gone" };
  const [{ data: person }, people, { data: setting }] = await Promise.all([
    deps.admin.from("profiles").select("full_name, email").eq("id", p.profile_id).single(),
    roster(deps, event.id),
    deps.admin.from("app_settings").select("value").eq("key", "chat_notifications").maybeSingle(),
  ]);
  const ocs = people.filter((x) => x.kind === "oc" && x.email !== person?.email).map((x) => x.email);
  const text = (tell: string[] | null) => rosterMessage(p.kind, person?.full_name ?? "Someone", p.role, tell, eventUrl(deps, event.id), event.title);
  const out: Record<string, boolean> = { posted: false, notified: false };
  // A dropout needs someone to step in; who took a slot shows in the status message (2026-12-25).
  if (event.chat_space_name && p.kind === "dropout") {
    await deps.google.chat.postMessage(event.chat_space_name, text(ocs), `roster-${p.kind}-${p.assignment_id}`);
    out.posted = true;
  }
  if (ocs.length && setting?.value !== false) {
    // Every OC (several per event since 2026-11-04); the first keeps the old message id.
    for (const [i, email] of ocs.entries()) await deps.google.chat.notify(email, text(null), `roster-dm-${p.kind}-${p.assignment_id}${i ? `-${email}` : ""}`);
    out.notified = true;
  }
  return out;
};

/**
 * An event was cancelled or reopened: a message to its space, @-mentioning
 * OC and helpers; without a space, a direct message to each of them (the
 * only way they hear of it, so not switched off by chat_notifications).
 */
export const eventStatusChange: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; kind: "cancelled" | "reopened"; at: string };
  const { data: event, error } = await deps.admin.from("events").select("id, title, starts_at, status, chat_space_name, cancel_reason").eq("id", p.event_id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!event) return { skipped: "event gone" };
  // Reopened (or cancelled again) since: the newer job tells the newer news.
  if ((p.kind === "cancelled") !== (event.status === "cancelled")) return { skipped: "status changed since" };
  const people = await roster(deps, event.id);
  const text = eventStatusMessage(p.kind, event, people, eventUrl(deps, event.id), p.kind === "cancelled" ? event.cancel_reason : null);
  // Chat message ids are at most 63 characters: one per event and cancellation/reopening.
  const id = `status-${p.kind}-${createHash("sha256").update(`${event.id}:${p.at}`).digest("hex").slice(0, 32)}`;
  if (event.chat_space_name) {
    await deps.google.chat.postMessage(event.chat_space_name, text, id);
    return { posted: true };
  }
  const staff = people.filter((x) => x.kind !== "team");
  for (const person of staff) await deps.google.chat.notify(person.email, text, `${id}-${person.email}`);
  return { posted: false, notified: staff.length };
};

type Facts = Parameters<typeof eventAddress>[0] & Parameters<typeof eventMeeting>[0] & { starts_at: string; location: string | null };
const factsOf = (e: Facts) => ({ startsAt: e.starts_at, place: formatVenue(e.location, eventAddress(e)), meeting: meetingLine(eventMeeting(e)) });

/**
 * The event moved, was renamed, or its place changed (2026-12-26,
 * private.chat_event_changed()): the space's name and description follow, and
 * the team is told – of a new date always, of a new place once the
 * description is out (before that it is still being decided). `was`: the
 * event before the first of several changes in a row.
 */
export const eventChanged: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; was: Facts };
  const { data: event, error } = await deps.admin.from("events").select("*, descriptions(fields, published_at)").eq("id", p.event_id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!event?.chat_space_name) return { skipped: "no space" };
  if (!["confirmed", "understaffed"].includes(event.status)) return { skipped: "event not running" };
  const people = await roster(deps, event.id);
  await deps.google.chat.renameSpace(event.chat_space_name, spaceDisplayName(event));
  await deps.google.chat.updateSpaceDetails(event.chat_space_name, {
    description: spaceDescription(event, people),
    guidelines: spaceGuidelines(event, people, eventUrl(deps, event.id)),
  });
  const description = event.descriptions as unknown as { fields: unknown; published_at: string | null } | null;
  const now = factsOf(event);
  const before = factsOf(p.was);
  const was = description?.published_at ? before : { ...now, startsAt: before.startsAt };
  const moved = Date.parse(was.startsAt) !== Date.parse(now.startsAt);
  const text = eventChangedMessage(event.title, was, now, people, eventUrl(deps, event.id), moved && !!description && !!eventDateMismatch(coerceFields(description.fields), event.starts_at));
  if (!text) return { renamed: true, posted: false };
  const id = `changed-${createHash("sha256").update(`${event.id}${JSON.stringify([was, now])}`).digest("hex").slice(0, 32)}`;
  await deps.google.chat.postMessage(event.chat_space_name, text, id);
  return { posted: true };
};

/**
 * The automatic reminder to the OC (send_oc_reminders(), round 2026-11-03):
 * in the event's space, @-mentioning the OC; without a space, a direct
 * message to the OC. At most one per event, topic and day. A hand-in
 * reminder names what is still missing – and is skipped once nothing is.
 */
export const remindOc: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; about: "description" | "handin" | "report" };
  const { data: event, error } = await deps.admin.from("events").select("id, title, starts_at, status, chat_space_name, description_deadline, planning_cycles(description_deadline)").eq("id", p.event_id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!event) return { skipped: "event gone" };
  let missing: string[] = [];
  if (p.about === "handin") {
    const [{ data: list }, { data: folder }, { data: report }] = await Promise.all([
      deps.admin.from("attendance_lists").select("signed_off_at").eq("event_id", event.id).maybeSingle(),
      deps.admin.from("event_photo_folders").select("photo_count, marked_uploaded_at, no_photos_at").eq("event_id", event.id).maybeSingle(),
      deps.admin.from("event_reports").select("event_id").eq("event_id", event.id).maybeSingle(),
    ]);
    missing = [!list?.signed_off_at && "the signed-off attendance list", !photosIn(folder) && "the photos", !report && "the event report"].filter(Boolean) as string[];
    if (!missing.length) return { skipped: "handed in" };
  }
  const ocs = (await roster(deps, event.id)).filter((x) => x.kind === "oc").map((x) => x.email);
  const deadline = event.description_deadline ?? (event.planning_cycles as { description_deadline: string | null } | null)?.description_deadline ?? null;
  // A description Comms sent back has its own due date (round 2026-11-03).
  let due = deadline;
  let sentBack = false;
  if (p.about === "description") {
    const [{ data: d }, { data: review }, { data: fix }] = await Promise.all([
      deps.admin.from("descriptions").select("status, submitted_at").eq("event_id", event.id).maybeSingle(),
      deps.admin.from("reviews").select("created_at").eq("event_id", event.id).eq("decision", "changes_requested").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      deps.admin.from("app_settings").select("value").eq("key", "description_fix_days").maybeSingle(),
    ]);
    sentBack = !!d?.submitted_at;
    due = descriptionDueAt({ deadline, status: d?.status ?? "missing", submittedAt: d?.submitted_at ?? null, sentBackAt: review?.created_at ?? null, startsAt: event.starts_at, fixDays: typeof fix?.value === "number" ? fix.value : 4 });
    if (!due) return { skipped: "description in" };
  }
  const text = remindOcMessage(p.about, event.title, ocs, eventUrl(deps, event.id), due, missing, sentBack);
  const id = `remind-${p.about}-${createHash("sha256").update(job.idempotency_key).digest("hex").slice(0, 32)}`;
  if (event.chat_space_name) {
    await deps.google.chat.postMessage(event.chat_space_name, text, id, await statusThread(deps.admin, event.id));
    return { posted: true };
  }
  if (!ocs.length) return { skipped: "no space and no OC" };
  for (const [i, email] of ocs.entries()) await deps.google.chat.notify(email, text, i ? `${id}-${email}` : id);
  return { notified: ocs.join(", ") };
};

/**
 * A cancellation request (round 2026-11-03): "requested" mentions the
 * Events team in the event's space (without a space, a direct message to
 * each of them); "declined" tells the OC why the event stays on.
 */
export const cancellation: JobHandler = async (job, deps) => {
  const p = job.payload as { request_id: string; kind: "requested" | "declined" };
  const { data: r, error } = await deps.admin.from("cancellation_requests").select("id, event_id, reason, decision, decision_note").eq("id", p.request_id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!r) return { skipped: "request gone" };
  if (p.kind === "requested" && r.decision) return { skipped: "decided since" };
  const event = await loadEvent(deps, r.event_id);
  if (!event) return { skipped: "event gone" };
  const people = await roster(deps, event.id);
  const ocs = people.filter((x) => x.kind === "oc");
  const { data: team, error: e2 } = await deps.admin.from("role_members").select("email").eq("role", "events");
  if (e2) throw new Error(e2.message);
  const events = [...new Set((team ?? []).map((t) => t.email))].sort();
  const text = cancellationMessage(p.kind, event, { oc: ocs.map((x) => x.name).join(" and ") || null, ocEmail: ocs.map((x) => x.email), events }, p.kind === "requested" ? r.reason : (r.decision_note ?? ""), eventUrl(deps, event.id));
  const id = `cancel-${p.kind}-${createHash("sha256").update(r.id).digest("hex").slice(0, 32)}`;
  if (event.chat_space_name) {
    await deps.google.chat.postMessage(event.chat_space_name, text, id);
    return { posted: true };
  }
  const to = p.kind === "requested" ? events : ocs.map((x) => x.email);
  for (const email of to) await deps.google.chat.notify(email, text, `${id}-${email}`);
  return { posted: false, notified: to.length };
};
