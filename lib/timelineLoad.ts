// The cycle timeline as the pages load it (round 2026-11-02): the usual days
// (members read the setting under RLS; the defaults when it is missing) and
// the months with their own dates (the "Dates" step, 2026-12-22).
import type { Db } from "@/lib/supabase/session";
import { parseTimelineDays, type PlannedDates, type TimelineDays } from "@/lib/timeline";

export async function loadTimelineDays(supabase: Db): Promise<TimelineDays> {
  const [{ data }, { data: cycles }] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "cycle_timeline").maybeSingle(),
    supabase.from("planning_cycles").select("month, ideas_due_at, form_opens_at, form_due_at, descriptions_due_at").not("dates_set_at", "is", null),
  ]);
  const months: Record<string, PlannedDates> = {};
  for (const c of cycles ?? []) {
    months[c.month] = { ideasDue: c.ideas_due_at, formOpens: c.form_opens_at, formCloses: c.form_due_at, descriptionsDue: c.descriptions_due_at };
  }
  return { ...parseTimelineDays(data?.value), months };
}
