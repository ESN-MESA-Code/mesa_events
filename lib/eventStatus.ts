// What the checklist and the next step need about an event (lib/checklistLoad.ts),
// and the open volunteer forms, loaded with the signed-in member's client (RLS
// applies). Server components only.
import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/session";

export { checklistInput, type EventForStatus } from "@/lib/checklistLoad";

/** Open volunteer forms and whether the member answered (navigation and Home). Cached per request. */
export const volunteerForms = cache(async (viewerId: string) => {
  const supabase = await createSessionClient();
  const { data: cycles } = await supabase.from("planning_cycles").select("id, month, form_closes_at").eq("status", "form_open").order("month");
  if (!cycles?.length) return [];
  const { data: mine } = await supabase
    .from("volunteer_responses")
    .select("cycle_id, submitted_at, volunteer_choices(event_id)")
    .eq("profile_id", viewerId)
    .in("cycle_id", cycles.map((c) => c.id));
  const byCycle = new Map((mine ?? []).map((r) => [r.cycle_id, r]));
  return cycles.map((c) => {
    const r = byCycle.get(c.id);
    return { ...c, submittedAt: r?.submitted_at ?? null, events: r ? (r.volunteer_choices ?? []).length : 0 };
  });
});
