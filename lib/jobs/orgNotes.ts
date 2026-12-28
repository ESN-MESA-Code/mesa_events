// Chat messages of round 2026-12-19: Finance's budget decisions and room
// requests. Posted in the event's Chat space when it has one, otherwise as
// direct messages to the OCs; new room requests go to HR directly.
import type { JobHandler, JobDeps } from "@/lib/jobs/runner";
import { budgetReviewMessage, roomRequestMessage } from "@/lib/chatMessages";
import type { ChatPost } from "@/lib/chatMarkup";
import { statusThread } from "@/lib/jobs/chatStatus";
import { formatDateTime } from "@/lib/dates";

const SIZE_LABELS: Record<string, string> = { small: "small (up to ~20)", medium: "medium (~20–50)", large: "large (~50–120)", hall: "lecture hall" };

async function ocsOf(deps: JobDeps, eventId: string): Promise<string[]> {
  const { data, error } = await deps.admin.rpc("chat_space_roster", { event: eventId });
  if (error) throw new Error(error.message);
  return (data ?? []).filter((r) => r.kind === "oc").map((r) => r.email);
}

async function toEvent(deps: JobDeps, event: { id: string; chat_space_name: string | null }, ocs: string[], text: ChatPost, id: string) {
  if (event.chat_space_name) {
    await deps.google.chat.postMessage(event.chat_space_name, text, id, await statusThread(deps.admin, event.id));
    return "space";
  }
  for (const email of ocs) await deps.google.chat.notify(email, text, `${id}-${email}`);
  return "dm";
}

export const budgetReview: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; decision: "checked" | "approved" | "declined" | "discussing" };
  const [{ data: event, error }, { data: budget }] = await Promise.all([
    deps.admin.from("events").select("id, title, chat_space_name").eq("id", p.event_id).maybeSingle(),
    deps.admin.from("event_budgets").select("status, remarks, reviewed_by").eq("event_id", p.event_id).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!event || !budget) return { skipped: "gone" };
  // Decided differently (or sent again) since: the newer job tells the newer news, with its own remarks.
  if (p.decision !== "checked" && budget.status !== p.decision) return { skipped: "changed since" };
  const ocs = await ocsOf(deps, event.id);
  const text = budgetReviewMessage(p.decision, event.title, ocs, budget.remarks, `${deps.baseUrl}/events/${event.id}#budget`, budget.reviewed_by, !!event.chat_space_name);
  return { posted: await toEvent(deps, event, ocs, text, `budget-${p.decision}-${job.id}`) };
};

export const roomRequest: JobHandler = async (job, deps) => {
  const p = job.payload as { request_id: string; what: "requested" | "booked" | "declined" | "cancelled" };
  const { data: r, error } = await deps.admin
    .from("room_requests")
    .select("id, starts_at, ends_at, people, size, requirements, room, hr_note, events(id, title, chat_space_name)")
    .eq("id", p.request_id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const event = r?.events as { id: string; title: string; chat_space_name: string | null } | null;
  if (!r || !event) return { skipped: "gone" };
  const facts = {
    title: event.title,
    when: `${formatDateTime(r.starts_at)} – ${formatDateTime(r.ends_at)}`,
    people: r.people,
    size: SIZE_LABELS[r.size] ?? r.size,
    requirements: r.requirements,
    room: r.room,
    note: r.hr_note,
  };
  const id = `room-${p.what}-${job.id}`;
  if (p.what === "requested" || p.what === "cancelled") {
    // HR is not in every event's space: a direct message to each HR member.
    const { data: hr } = await deps.admin.from("role_members").select("email").eq("role", "hr");
    const emails = [...new Set((hr ?? []).map((h) => h.email))];
    const text = roomRequestMessage(p.what, facts, null, `${deps.baseUrl}/team/internal/rooms`);
    for (const email of emails) await deps.google.chat.notify(email, text, `${id}-${email}`);
    return { notified: emails.length };
  }
  const ocs = await ocsOf(deps, event.id);
  return { posted: await toEvent(deps, event, ocs, roomRequestMessage(p.what, facts, ocs, `${deps.baseUrl}/events/${event.id}#rooms`), id) };
};
