// The event's playbook (2026-12-21): the materials and the prep work for this
// run and the next. Written by the event's OC and helpers or the Events team
// (save_event_playbook() checks again). The debrief is part of the hand-in's
// report since 2026-12-21, later (saveEventReport).
import { hasRole } from "@/lib/roles";
import { z } from "zod";
import { flatName, seriesTitle } from "@/lib/folderName";
import { SERIES_CATEGORIES } from "@/lib/workspace";
import { dbError, defineAction, PAGES, requireEventStaff, requireRole, uuid } from "@/lib/actions/core";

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
    if (!hasRole(ctx.viewer.roles, "admin")) await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("request_workspace_sync", { event: i.event_id })).error);
  },
  { revalidate: [PAGES.event, PAGES.admin] }
);

/** The app stopped at a folder in Drive (2026-12-27): a new one, or – IT – the one of the same name. */
export const resolveEventFolder = defineAction(
  z.object({ event_id: uuid, kind: z.enum(["workspace", "photos"]), choice: z.enum(["new", "use"]) }),
  async (ctx, i) => {
    if (i.choice === "use") requireRole(ctx, "admin");
    else await requireEventStaff(ctx, i.event_id, "admin");
    dbError((await ctx.supabase.rpc("resolve_event_folder", { event: i.event_id, folder_kind: i.kind, choice: i.choice })).error);
  },
  { revalidate: [PAGES.event, PAGES.admin] }
);

/** Which series the event is a run of, and with it its place in Drive (2026-12-27): one there is, a new one, or none (it happens once). */
export const chooseEventSeries = defineAction(
  z.object({
    event_id: uuid,
    series_id: uuid.nullable().default(null),
    category: z.enum(SERIES_CATEGORIES).optional(),
    once: z.boolean().default(false),
    // The same name for all its runs.
    name: z
      .string()
      .trim()
      .max(100, "At most 100 characters.")
      .optional(),
  }).refine((i) => i.once || !i.name || seriesTitle(i.name) === flatName(i.name), { message: "The name of a series has no date and no semester: it is the same for all its runs.", path: ["name"] }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("choose_event_series", { event: i.event_id, series: i.series_id ?? undefined, new_category: i.category, new_name: i.name, once: i.once })).error);
  },
  { revalidate: [PAGES.event, PAGES.eventsTeam, PAGES.ideas] }
);

/** Drive has a folder of the series' name: IT says that it is the one. */
export const chooseSeriesFolder = defineAction(
  z.object({ event_id: uuid }),
  async (ctx, i) => {
    requireRole(ctx, "admin");
    dbError((await ctx.supabase.rpc("choose_series_folder", { event: i.event_id })).error);
  },
  { revalidate: [PAGES.event, PAGES.admin] }
);

/** The app cannot find a Doc or shortcut of its own; somebody looked, and it is made again. */
export const remakeEventFile = defineAction(
  z.object({ event_id: uuid, file: z.enum(["description", "info", "photos_link", "plan"]) }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("resolve_event_file", { event: i.event_id, file_kind: i.file })).error);
  },
  { revalidate: [PAGES.event] }
);

/** Which document is the event's plan: the team says so, by its link. The app never writes into it. */
export const chooseEventPlan = defineAction(
  z.object({
    event_id: uuid,
    // The link as copied in Google Docs, or the id alone.
    document: z
      .string()
      .trim()
      .transform((s) => /\/document\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(s)?.[1] ?? s)
      .refine((s) => /^[\w-]{8,100}$/.test(s), "Paste the link of a Google Doc."),
  }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("choose_event_plan", { event: i.event_id, file_id: i.document })).error);
  },
  { revalidate: [PAGES.event] }
);

/** The team's files of another run copied into this event's workspace (a subfolder "From the run on …"). */
export const copyWorkspaceMaterial = defineAction(
  z.object({ event_id: uuid, from_event_id: uuid, with_plan: z.boolean().default(false) }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("copy_workspace_material", { event: i.event_id, from_event: i.from_event_id, with_plan: i.with_plan })).error);
  },
  { revalidate: [PAGES.event] }
);
