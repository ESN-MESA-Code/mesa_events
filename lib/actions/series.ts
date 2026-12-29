// The series of an event, settled when the event is made (2026-12-27). A series with a place in Drive brings it along by
// itself (series_on_event()); for the others – a new series, one without a place, an event that happens once – the app
// says it here, as suggested or as picked in the form, so that nobody is asked again on the event's page.
import { z } from "zod";
import { dbError, type ActionContext } from "@/lib/actions/core";
import { loadSeriesChoice } from "@/lib/playbook";
import { flatName } from "@/lib/folderName";
import { SERIES_CATEGORIES } from "@/lib/workspace";

/** What the forms send besides format_id (components/SeriesField.tsx). */
export const seriesFields = { comes_back: z.boolean().optional(), drive_category: z.enum(SERIES_CATEGORIES).optional() };

type Ctx = Pick<ActionContext, "supabase">;

/** Always finds an answer (settle_event_series()), because nobody is asked again on the event's page (2026-12-29). */
export async function settleSeries(ctx: Ctx, eventId: string, i: { comes_back?: boolean; drive_category?: (typeof SERIES_CATEGORIES)[number] } = {}): Promise<void> {
  const { data: event, error: gone } = await ctx.supabase.from("events").select("id, title, type, audience, starts_at, ends_at, category_id, format_id").eq("id", eventId).single();
  dbError(gone);
  const choice = await loadSeriesChoice(ctx.supabase, event!, null);
  const { error } = await ctx.supabase.rpc("settle_event_series", {
    event: eventId,
    new_category: i.drive_category ?? choice.category,
    new_name: choice.name || flatName(event!.title),
    comes_back: !!i.comes_back,
  });
  dbError(error);
}

/** After the Events team sorted events: those ahead that are left without a series' place get one. */
export async function settleOpen(ctx: Ctx, eventIds: string[]): Promise<void> {
  for (let at = 0; at < eventIds.length; at += 100) {
    const { data, error } = await ctx.supabase
      .from("events")
      .select("id, event_workspaces!event_workspaces_event_id_fkey(series_id, folder_path)")
      .in("id", eventIds.slice(at, at + 100))
      .eq("source", "platform")
      .gt("starts_at", new Date().toISOString())
      .not("status", "in", "(cancelled,dropped)")
      .order("starts_at");
    dbError(error);
    for (const e of data ?? []) {
      const w = [e.event_workspaces].flat()[0];
      if (!w?.series_id && !w?.folder_path) await settleSeries(ctx, e.id);
    }
  }
}
