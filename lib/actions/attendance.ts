// Attendance lists: sign-off with a headcount. The risk notice is written in the description (2026-12-25).
import { z } from "zod";
import { dbError, defineAction, PAGES, notFound, requireEventOc, uuid } from "@/lib/actions/core";

/** The OC closes the list with the number of people counted (final). */
export const signOffList = defineAction(z.object({ event_id: uuid, headcount: z.number().int().min(0).max(10_000) }), async (ctx, i) => {
  await requireEventOc(ctx, i.event_id);
  // signed_off_at / signed_off_by are set by the database (guard_attendance_list).
  const { error, count } = await ctx.supabase
    .from("attendance_lists")
    .update({ headcount: i.headcount, signed_off_at: new Date().toISOString(), signed_off_by: ctx.viewer.email }, { count: "exact" })
    .eq("event_id", i.event_id);
  dbError(error);
  if (!count) throw notFound();
}, { revalidate: [PAGES.event, PAGES.me, PAGES.home] });
