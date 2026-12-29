// The series of an event, settled when the event is made (2026-12-27). Every event is in one (2026-12-29): the one picked
// in the form, else the one of its name, else a new one – so that nobody is asked on the event's page, and an event that
// comes back finds what the first one left.
import { z } from "zod";
import { dbError, type ActionContext } from "@/lib/actions/core";
import { loadSeriesChoice, unsortedRuns } from "@/lib/playbook";
import { CAUSE, SERIES_CATEGORIES, seriesFor } from "@/lib/workspace";

/** What the forms send besides format_id (components/SeriesField.tsx). */
export const seriesFields = { drive_category: z.enum(SERIES_CATEGORIES).optional() };

type Ctx = Pick<ActionContext, "supabase">;
interface Settle {
  drive_category?: (typeof SERIES_CATEGORIES)[number];
  /** A series of its own, also when there is one of its name. */
  apart?: boolean;
  /** The series' name, if not from the event's title. */
  name?: string;
}

/** Always finds an answer (settle_event_series()), because nobody is asked again on the event's page (2026-12-29). */
export async function settleSeries(ctx: Ctx, eventId: string, i: Settle = {}): Promise<void> {
  const { data: event, error: gone } = await ctx.supabase.from("events").select("id, title, type, audience, starts_at, ends_at, category_id, format_id").eq("id", eventId).single();
  dbError(gone);
  const [choice, earlier] = await Promise.all([loadSeriesChoice(ctx.supabase, event!, null), event!.format_id || i.apart || i.name ? [] : unsortedRuns(ctx.supabase, event!)]);
  const category = i.drive_category ?? choice.category;
  const found = seriesFor(event!.title, category, choice.formats, choice.name.endsWith(CAUSE));
  const { error } = await ctx.supabase.rpc("settle_event_series", {
    event: eventId,
    new_category: category,
    new_name: i.name ?? found.name,
    apart: !!i.apart,
    earlier,
  });
  dbError(error);
}

/**
 * Events without a series get theirs, by the same rule as a new one (2026-12-29): the newest first, so that its earlier
 * runs join it. Imported ones, and what a form left behind; every night (the 'series.settle' job), after an import and
 * in the demo. `createdBy`: only events of that tag.
 */
export async function settleLeftOver(ctx: Ctx, opts: { createdBy?: string } = {}): Promise<number> {
  const open = () => {
    const q = ctx.supabase.from("events").select("id").is("format_id", null).not("status", "in", "(cancelled,dropped)").order("starts_at", { ascending: false }).order("id").limit(1000);
    return opts.createdBy ? q.eq("created_by", opts.createdBy) : q;
  };
  let settled = 0;
  for (;;) {
    const { data, error } = await open();
    dbError(error);
    const before = data!.length;
    if (!before) return settled;
    for (const { id } of data!) {
      // Joined by a later run meanwhile?
      const { data: now } = await ctx.supabase.from("events").select("format_id").eq("id", id).maybeSingle();
      if (now && !now.format_id) await settleSeries(ctx, id);
    }
    settled += before;
  }
}

/** After an event was moved: one ahead that is left without a series, or without its place, gets one. */
export async function settleOpen(ctx: Ctx, eventIds: string[]): Promise<void> {
  for (let at = 0; at < eventIds.length; at += 100) {
    const { data, error } = await ctx.supabase
      .from("events")
      .select("id, format_id, event_workspaces!event_workspaces_event_id_fkey(series_id, folder_path)")
      .in("id", eventIds.slice(at, at + 100))
      .eq("source", "platform")
      .gt("starts_at", new Date().toISOString())
      .not("status", "in", "(cancelled,dropped)")
      .order("starts_at");
    dbError(error);
    for (const e of data ?? []) {
      const w = [e.event_workspaces].flat()[0];
      if (!e.format_id || (!w?.series_id && !w?.folder_path)) await settleSeries(ctx, e.id);
    }
  }
}

/**
 * An event put into another series, or – null – one of its own. A series that was started for this event alone and is
 * left empty goes along: it is merged into the other, so that its name leads there and the list holds nothing empty.
 */
export async function moveToSeries(ctx: Ctx, eventId: string, to: string | null): Promise<void> {
  const { data: event, error } = await ctx.supabase.from("events").select("id, format_id, created_at").eq("id", eventId).single();
  dbError(error);
  const from = event!.format_id;
  if (from && from === to) return;
  if (from) {
    const [{ count, error: ce }, { data: series, error: se }] = await Promise.all([
      ctx.supabase.from("events").select("id", { count: "exact", head: true }).eq("format_id", from).neq("id", eventId),
      ctx.supabase.from("event_formats").select("created_at, event_series_texts(format_id)").eq("id", from).single(),
    ]);
    dbError(ce ?? se);
    const alone = !count;
    // On its own already.
    if (alone && !to) return;
    if (alone && !([series!.event_series_texts].flat()[0]) && Date.parse(series!.created_at) >= Date.parse(event!.created_at)) {
      dbError((await ctx.supabase.rpc("merge_formats", { from_format: from, into_format: to! })).error);
      return settleOpen(ctx, [eventId]);
    }
  }
  dbError((await ctx.supabase.from("events").update({ format_id: to }).eq("id", eventId)).error);
  if (to) await settleOpen(ctx, [eventId]);
  else await settleSeries(ctx, eventId, { apart: !!from });
}
