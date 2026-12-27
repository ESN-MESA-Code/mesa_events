// What the checklist and the next step need about an event. With a signed-in
// member's client RLS applies (lib/eventStatus.ts); the Chat status message
// loads it with the service role (lib/jobs/chatStatus.ts).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { nowMs } from "@/lib/dates";
import type { ChecklistInput } from "@/lib/checklist";
import { photosIn } from "@/lib/photos";

type Db = SupabaseClient<Database>;

export interface EventForStatus {
  id: string;
  status: string;
  starts_at: string;
  helpers_needed: number;
  chat_space_name: string | null;
  chat_space_requested_at: string | null;
}

/** With `viewerId`, the member's own missing Belege are counted apart (usability review #5). */
export async function checklistInput(supabase: Db, event: EventForStatus, descriptionDeadline: string | null, viewerId?: string): Promise<ChecklistInput> {
  const [{ data: assignments }, { data: description }, { data: list }, { data: photos }, { data: report }, { data: claims }, { count: mine }, { data: cash }, { data: budget }, { data: workspace }] = await Promise.all([
    supabase.from("assignments").select("role").eq("event_id", event.id).eq("status", "active"),
    supabase.from("descriptions").select("status").eq("event_id", event.id).maybeSingle(),
    supabase.from("attendance_lists").select("signed_off_at").eq("event_id", event.id).maybeSingle(),
    supabase.from("event_photo_folders").select("photo_count, marked_uploaded_at, no_photos_at").eq("event_id", event.id).maybeSingle(),
    supabase.from("event_reports").select("event_id").eq("event_id", event.id).maybeSingle(),
    supabase.rpc("event_claims_summary", { event: event.id }),
    viewerId
      ? supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("claimant_id", viewerId).eq("status", "not_submitted")
      : Promise.resolve({ count: null }),
    supabase.from("cash_reports").select("opening_counted_at, closed_at").eq("event_id", event.id).maybeSingle(),
    supabase.from("event_budgets").select("status").eq("event_id", event.id).maybeSingle(),
    supabase.from("event_workspaces").select("series_id, folder_path").eq("event_id", event.id).maybeSingle(),
  ]);
  const c = (claims ?? {}) as { receipts?: number; belege_missing?: number };
  return {
    status: event.status,
    startsAt: event.starts_at,
    now: nowMs(),
    hasOc: (assignments ?? []).some((a) => a.role === "oc"),
    helpers: (assignments ?? []).filter((a) => a.role === "helper").length,
    helpersNeeded: event.helpers_needed,
    chatSpace: event.chat_space_name ? "created" : event.chat_space_requested_at ? "requested" : "none",
    description: (description?.status as ChecklistInput["description"]) ?? "missing",
    descriptionDeadline,
    listSignedOff: !!list?.signed_off_at,
    photos: photos?.photo_count ?? null,
    photosIn: photosIn(photos),
    noPhotos: !!photos?.no_photos_at && !photos.photo_count,
    reportIn: !!report,
    receipts: c.receipts ?? 0,
    belegeMissing: c.belege_missing ?? 0,
    myBelegeMissing: mine ?? c.belege_missing ?? 0,
    cashBox: cash?.closed_at ? "closed" : cash?.opening_counted_at ? "open" : "none",
    // Events already published before budgets existed need none (round 2026-12-19).
    budget: budget ? (budget.status as ChecklistInput["budget"]) : description?.status === "published" ? undefined : "missing",
    // A workspace from before the series has its place already; nor is it asked for long after the event.
    series: workspace?.series_id ? "chosen" : workspace?.folder_path || Date.parse(event.starts_at) < nowMs() - 30 * 86_400_000 ? undefined : "missing",
  };
}
