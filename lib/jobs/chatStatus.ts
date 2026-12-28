// The status message of an event's Chat space (job 'chat.status_card',
// migration 20261225000100): posted and pinned once, then edited whenever the
// roster, the description, the pricing, the list, the photos, the hand-in or
// the clock moves the event on. Idempotent: nothing is sent when it already
// says the right thing.
import { createHash } from "node:crypto";
import { folderUsable } from "@/lib/driveProblems";
import type { JobDeps, JobHandler } from "@/lib/jobs/runner";
import { checklistInput } from "@/lib/checklistLoad";
import type { RoomStatus } from "@/lib/eventPlanning";
import { eventStatus } from "@/lib/chatStatus";
import { eventAddress, formatVenue, hasAddress } from "@/lib/address";
import { eventMeeting, meetingShort } from "@/lib/meeting";

/** `deps`: only Chat of the Google clients – the demo seed (lib/staging/seed.ts) uses this too. */
export async function refreshStatus(deps: Pick<JobDeps, "admin" | "baseUrl"> & { google: Pick<JobDeps["google"], "chat"> }, eventId: string) {
  const { admin, google } = deps;
  const { data: event, error } = await admin.from("events").select("*, planning_cycles(description_deadline), event_categories(emoji)").eq("id", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!event) return { skipped: "event gone" };
  if (!event.chat_space_name) return { skipped: "no space yet" };
  const deadline = event.description_deadline ?? (event.planning_cycles as { description_deadline: string | null } | null)?.description_deadline ?? null;
  const [input, { data: team, error: e1 }, { data: folder }, { data: claims, error: e2 }, { data: posted, error: e3 }, { data: workspace }, { data: room }] = await Promise.all([
    checklistInput(admin, event, deadline),
    admin.from("assignments").select("role, profiles(full_name, email)").eq("event_id", eventId).eq("status", "active").order("created_at").order("id"),
    admin.from("event_photo_folders").select("folder_url, drive_problem").eq("event_id", eventId).maybeSingle(),
    // event_claims_summary() answers members only, not this job.
    admin.from("reimbursements").select("status").eq("event_id", eventId),
    admin.from("event_chat_status").select("*").eq("event_id", eventId).maybeSingle(),
    admin.from("event_workspaces").select("folder_url, drive_problem").eq("event_id", eventId).maybeSingle(),
    admin.from("room_requests").select("status").eq("event_id", eventId).neq("status", "cancelled").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const failed = e1 ?? e2 ?? e3;
  if (failed) throw new Error(failed.message);
  const missing = (claims ?? []).filter((c) => c.status === "not_submitted").length;
  const names = (role: string) =>
    (team ?? [])
      .filter((a) => a.role === role)
      .map((a) => {
        const p = a.profiles as { full_name: string; email: string } | null;
        return p?.full_name || p?.email || "?";
      });
  const address = eventAddress(event);
  const content = eventStatus(
    {
      title: event.title,
      emoji: (event.event_categories as { emoji: string | null } | null)?.emoji ?? "",
      startsAt: event.starts_at,
      endsAt: event.ends_at,
      place: formatVenue(event.location, address),
      meeting: meetingShort(eventMeeting(event)),
      mapUrl: hasAddress(address) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatVenue(null, address))}` : null,
      url: `${deps.baseUrl}/events/${event.id}`,
      workspaceUrl: folderUsable(workspace?.drive_problem) ? (workspace?.folder_url ?? null) : null,
      room: (room?.status ?? null) as RoomStatus | null,
      photosUrl: folderUsable(folder?.drive_problem) ? (folder?.folder_url ?? null) : null,
      ocs: names("oc"),
      helpers: names("helper"),
    },
    // Counted for the OC: the whole team's receipts are waited for.
    { ...input, receipts: claims?.length ?? 0, belegeMissing: missing, myBelegeMissing: 0 }
  );
  const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 32);

  let name = posted?.message_name ?? null;
  let postedAs = (posted?.posted_as ?? "user") as "user" | "app";
  let pinned = posted?.pinned ?? false;
  let what: "posted" | "updated" | "unchanged" = "unchanged";
  // Posted as text before the Chat app could send cards: the card takes its place (2026-12-28).
  if (name && postedAs === "user") {
    const card = await google.chat.upgradeStatus(event.chat_space_name, content, `card-${event.id}`);
    if (card) {
      // With replies Google keeps it: then it points to the card.
      if (!(await google.chat.deleteMessage(name))) await google.chat.updateMessage(name, "📌 The status moved: it is the pinned card now.");
      ({ name } = card);
      postedAs = "app";
      pinned = false;
      what = "posted";
    }
  }
  if (name && what === "unchanged" && posted!.content_hash !== hash) {
    if (await google.chat.updateStatus(name, postedAs, content)) what = "updated";
    // Deleted in Chat: a new one below.
    else name = null;
  }
  if (!name) {
    // Chat keeps the id of a deleted message: the replacement gets its own.
    const again = posted ? `-${Date.parse(posted.updated_at).toString(36)}` : "";
    ({ name, postedAs } = await google.chat.postStatus(event.chat_space_name, content, `status-${event.id}${again}`));
    pinned = false;
    what = "posted";
  }
  // Pinning is a convenience: without it the message still works, and the next update tries again.
  let pinError: string | undefined;
  if (!pinned) {
    try {
      await google.chat.pinMessage(name);
      pinned = true;
    } catch (err) {
      pinError = (err instanceof Error ? err.message : String(err)).slice(0, 300);
    }
  }
  if (what !== "unchanged" || pinned !== posted?.pinned) {
    const { error: e } = await admin
      .from("event_chat_status")
      .upsert({ event_id: event.id, message_name: name, posted_as: postedAs, pinned, content_hash: hash, updated_at: new Date().toISOString() }, { onConflict: "event_id" });
    if (e) throw new Error(e.message);
  }
  return { status: what, as: postedAs === "app" ? "card" : "text", pinned, ...(pinError && { pinError }) };
}

/**
 * Where the organising details go (2026-12-28): the thread below the pinned
 * status. News for everybody – a dropout, a new date, a cancellation, photos –
 * stays in the main conversation, where people see it without following a thread.
 */
export async function statusThread(admin: JobDeps["admin"], eventId: string) {
  const { data, error } = await admin.from("event_chat_status").select("message_name").eq("event_id", eventId).maybeSingle();
  if (error) throw new Error(error.message);
  return { replyTo: data?.message_name ?? null };
}

export const statusCard: JobHandler = async (job, deps) => {
  const id = (job.payload as { event_id?: string }).event_id;
  if (!id) throw new Error("Job without event_id");
  return refreshStatus(deps, id);
};
