// Feedback on the app itself (round 2026-12-20): any member sends an idea or
// a problem from the header's "Feedback" button; IT reads them on the Admin
// page and ticks them off. The database checks who may do what again
// (public.send_app_feedback(), public.check_app_feedback()).
import { z } from "zod";
import { dbError, defineAction, PAGES, requireRole, uuid } from "@/lib/actions/core";

export const sendAppFeedback = defineAction(
  z.object({
    kind: z.enum(["idea", "problem"]).default("idea"),
    message: z.string().trim().min(1, "Write what you would like to see.").max(2000, "Keep it under 2,000 characters."),
    // The page they were on: a path, never a full address (no other site's URL ends up here).
    page: z
      .string()
      .max(500)
      .default("")
      .transform((p) => (p.startsWith("/") ? p : "")),
  }),
  async (ctx, i) => {
    const { data, error } = await ctx.supabase.rpc("send_app_feedback", { message: i.message, page: i.page, kind: i.kind });
    dbError(error);
    return { id: data as string };
  },
  { revalidate: [PAGES.admin] }
);

export const checkAppFeedback = defineAction(
  z.object({ feedback_id: uuid, done: z.boolean() }),
  async (ctx, i) => {
    requireRole(ctx, "admin");
    dbError((await ctx.supabase.rpc("check_app_feedback", { feedback: i.feedback_id, done: i.done })).error);
  },
  { revalidate: [PAGES.admin] }
);
