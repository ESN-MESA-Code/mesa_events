// The event's playbook (2026-12-21): the materials and the prep work for this
// run and the next. Written by the event's OC and helpers or the Events team
// (save_event_playbook() checks again). The debrief is part of the hand-in's
// report since 2026-12-21, later (saveEventReport).
import { z } from "zod";
import { dbError, defineAction, PAGES, requireEventStaff, uuid } from "@/lib/actions/core";

const material = z.object({
  name: z.string().trim().max(200),
  qty: z.string().trim().max(40).default(""),
  note: z.string().trim().max(300).default(""),
  ready: z.boolean().default(false),
});

const prepStep = z.object({
  task: z.string().trim().max(300),
  lead_days: z.number().int().min(0, "A step starts on the day or before.").max(180, "A step starts at most 180 days before."),
  done: z.boolean().default(false),
});

export const savePlaybook = defineAction(
  z.object({
    event_id: uuid,
    materials: z.array(material).max(80, "At most 80 materials.").default([]),
    prep: z.array(prepStep).max(80, "At most 80 prep steps.").default([]),
    copied_from: uuid.nullable().default(null),
  }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    const { error } = await ctx.supabase.rpc("save_event_playbook", {
      event: i.event_id,
      materials: i.materials.filter((m) => m.name),
      prep: i.prep.filter((p) => p.task),
      copied_from: i.copied_from ?? undefined,
    });
    dbError(error);
  },
  { revalidate: [PAGES.event] }
);

/** The event's Drive workspace (2026-12-21): made, or the app's Docs exported and the files listed again, now. */
export const syncWorkspace = defineAction(
  z.object({ event_id: uuid }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("request_workspace_sync", { event: i.event_id })).error);
  },
  { revalidate: [PAGES.event] }
);

/** The team's files of another run copied into this event's workspace (a subfolder "From the run on …"). */
export const copyWorkspaceMaterial = defineAction(
  z.object({ event_id: uuid, from_event_id: uuid }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("copy_workspace_material", { event: i.event_id, from_event: i.from_event_id })).error);
  },
  { revalidate: [PAGES.event] }
);
