// Comms' advertising to-do list (round 2026-12-19): who advertises which
// event where and when, ticked off when done. The database checks who may
// do what again (public.save_comms_todo() and friends).
import { z } from "zod";
import { dbError, defineAction, PAGES, requireRole, uuid } from "@/lib/actions/core";
import { berlinInputToIso } from "@/lib/dates";

const REVALIDATE = [PAGES.commsTodos, PAGES.comms, PAGES.home];

export const saveCommsTodo = defineAction(
  z.object({
    task_id: uuid.nullable().default(null),
    event_id: uuid.nullable().default(null),
    what: z.string().trim().min(1, "Say what to post and where.").max(200),
    assignee: z.union([z.literal(""), z.email()]).default(""),
    due: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
    note: z.string().trim().max(1000).default(""),
  }),
  async (ctx, i) => {
    requireRole(ctx, "comms");
    const { data, error } = await ctx.supabase.rpc("save_comms_todo", {
      what: i.what,
      due_at: berlinInputToIso(i.due),
      note: i.note,
      ...(i.event_id ? { event: i.event_id } : {}),
      ...(i.assignee ? { assignee: i.assignee } : {}),
      ...(i.task_id ? { task: i.task_id } : {}),
    });
    dbError(error);
    return { id: data as string };
  },
  { revalidate: REVALIDATE }
);

export const checkCommsTodo = defineAction(
  z.object({ task_id: uuid, done: z.boolean() }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("check_comms_todo", { task: i.task_id, done: i.done })).error);
  },
  { revalidate: REVALIDATE }
);

export const deleteCommsTodo = defineAction(
  z.object({ task_id: uuid }),
  async (ctx, i) => {
    requireRole(ctx, "comms");
    dbError((await ctx.supabase.rpc("delete_comms_todo", { task: i.task_id })).error);
  },
  { revalidate: REVALIDATE }
);
