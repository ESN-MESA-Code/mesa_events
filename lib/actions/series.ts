// The series of an event, settled when the event is made (2026-12-27). A series with a place in Drive brings it along by
// itself (series_on_event()); for the others – a new series, one without a place, an event that happens once – the app
// says it here, as suggested or as picked in the form, so that nobody is asked again on the event's page.
import { z } from "zod";
import { type ActionContext } from "@/lib/actions/core";
import { loadSeriesChoice } from "@/lib/playbook";
import { SERIES_CATEGORIES } from "@/lib/workspace";

/** What the forms send besides format_id (components/SeriesField.tsx). */
export const seriesFields = { comes_back: z.boolean().optional(), drive_category: z.enum(SERIES_CATEGORIES).optional() };

/**
 * Never in the way of the event itself: what cannot be settled (another event has the name in Drive) stays open, and the
 * event's page asks its team, as it does for events from before.
 */
export async function settleSeries(ctx: Pick<ActionContext, "supabase">, eventId: string, i: { comes_back?: boolean; drive_category?: (typeof SERIES_CATEGORIES)[number] } = {}): Promise<boolean> {
  const [{ data: event }, { data: workspace }] = await Promise.all([
    ctx.supabase.from("events").select("id, title, type, audience, starts_at, ends_at, category_id, format_id").eq("id", eventId).maybeSingle(),
    ctx.supabase.from("event_workspaces").select("series_id, folder_path").eq("event_id", eventId).maybeSingle(),
  ]);
  if (!event || workspace?.series_id || workspace?.folder_path) return !!event;
  const choice = await loadSeriesChoice(ctx.supabase, event, null);
  if (!event.format_id && !choice.name) return false;
  const { error } = await ctx.supabase.rpc("choose_event_series", {
    event: eventId,
    new_category: i.drive_category ?? choice.category,
    ...(event.format_id ? { series: event.format_id } : { new_name: choice.name, once: !i.comes_back }),
  });
  return !error;
}
