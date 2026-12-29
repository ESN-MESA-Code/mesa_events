// Weekend trips and special events on their own track (round 2026-12-20):
// the Events team adds them outside the month's schedule, sets their
// description deadline, and staffs them by hand – a call open to everyone
// or to the people it invites, members answer, the Events team picks (or
// assigns directly with the roster's assign()). The database checks who
// may do what again (supabase/migrations/20261220000800_big_events_track.sql).
//
// Internal events (round 2026-12-21) are events for members only on the same
// track: HR and the Board plan them as the Events team plans big events
// (createInternalEvent; the staffing actions below accept them for their
// event), and any event on the track can be run again (repeatEvent).
import { z } from "zod";
import { seriesFields, settleSeries } from "@/lib/actions/series";
import { ActionError, dbError, defineAction, forbidden, notFound, PAGES, requireRole, uuid, type ActionContext, type Member } from "@/lib/actions/core";
import { localDateTime } from "@/lib/actions/planning";
import { BIG_EVENT_TYPES } from "@/lib/bigEvents";
import { hasRole, isInternalPlanner } from "@/lib/roles";

const REVALIDATE = [PAGES.eventsTeam, PAGES.internalEvents, PAGES.event, PAGES.volunteer, PAGES.home, PAGES.calendar, PAGES.me];

/** The Events team plans every event on the track; HR and the Board their internal (members-only) events. */
async function requireTrackPlanner(ctx: ActionContext & { viewer: Member }, eventId: string): Promise<void> {
  if (hasRole(ctx.viewer.roles, "events")) return;
  if (isInternalPlanner(ctx.viewer.roles)) {
    const { data } = await ctx.supabase.from("events").select("audience").eq("id", eventId).maybeSingle();
    if (!data) throw notFound();
    if (data.audience === "members") return;
  }
  throw forbidden("Only the Events team can do this (HR and the Board for internal events).");
}


export const createBigEvent = defineAction(
  z.object({
    title: z.string().trim().min(1, "Give it a name.").max(200),
    /** The series it is a run of. */
    format_id: uuid.nullable().default(null),
    type: z.enum(BIG_EVENT_TYPES),
    starts_at: localDateTime,
    ends_at: localDateTime.nullable().default(null),
    location: z.string().trim().max(300).default(""),
    ocs_needed: z.number().int().min(1).max(10).default(2),
    helpers_needed: z.number().int().min(0).max(50).default(2),
    capacity: z.number().int().min(1).max(100_000).nullable().default(null),
    description_deadline: localDateTime.nullable().default(null),
    ...seriesFields,
  }),
  async (ctx, { comes_back, drive_category, ...i }) => {
    requireRole(ctx, "events");
    if (i.ends_at && i.ends_at < i.starts_at) throw new ActionError("failed", "The end is before the start.");
    if (i.description_deadline && i.description_deadline > i.starts_at) throw new ActionError("failed", "The description is due after the event starts.");
    const { data, error } = await ctx.supabase
      .from("events")
      .insert({ ...i, location: i.location || null, status: "draft", cycle_id: null })
      .select("id")
      .single();
    dbError(error);
    await settleSeries(ctx, data!.id, { comes_back, drive_category });
    return { id: data!.id };
  },
  { revalidate: REVALIDATE }
);

export const setBigEventDeadline = defineAction(
  z.object({ event_id: uuid, deadline: localDateTime.nullable() }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    const { error, count } = await ctx.supabase.from("events").update({ description_deadline: i.deadline }, { count: "exact" }).eq("id", i.event_id);
    dbError(error);
    if (!count) throw notFound();
  },
  { revalidate: REVALIDATE }
);

export const setBigEventStage = defineAction(
  z.object({ event_id: uuid, stage: z.enum(["scheduled", "confirmed"]) }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("set_big_event_stage", { event: i.event_id, stage: i.stage })).error);
  },
  { revalidate: REVALIDATE }
);

export const openBigEventCall = defineAction(
  z.object({
    event_id: uuid,
    audience: z.enum(["everyone", "invited"]),
    message: z.string().trim().max(2000).default(""),
    closes_at: localDateTime.nullable().default(null),
  }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    dbError(
      (await ctx.supabase.rpc("open_big_event_call", { event: i.event_id, audience: i.audience, message: i.message, ...(i.closes_at ? { closes_at: i.closes_at } : {}) }))
        .error
    );
  },
  { revalidate: REVALIDATE }
);

export const closeBigEventCall = defineAction(
  z.object({ event_id: uuid }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("close_big_event_call", { event: i.event_id })).error);
  },
  { revalidate: REVALIDATE }
);

export const inviteToBigEvent = defineAction(
  z.object({ event_id: uuid, profile_id: uuid, invited: z.boolean().default(true) }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("invite_to_big_event", { event: i.event_id, profile: i.profile_id, invited: i.invited })).error);
  },
  { revalidate: REVALIDATE }
);

export const answerBigEventCall = defineAction(
  z.object({ event_id: uuid, wants: z.enum(["oc", "helper", "either"]), note: z.string().trim().max(1000).default("") }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("answer_big_event_call", { event: i.event_id, wants: i.wants, note: i.note })).error);
  },
  { revalidate: REVALIDATE }
);

export const withdrawBigEventAnswer = defineAction(
  z.object({ event_id: uuid }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("withdraw_big_event_answer", { event: i.event_id })).error);
  },
  { revalidate: REVALIDATE }
);

export const decideBigEventAnswer = defineAction(
  z.object({ event_id: uuid, profile_id: uuid, decision: z.enum(["oc", "helper", "not_picked"]) }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("decide_big_event_answer", { event: i.event_id, profile: i.profile_id, decision: i.decision })).error);
  },
  { revalidate: REVALIDATE }
);

// ── Internal events (round 2026-12-21) ─────────────────────────────────────────
export const createInternalEvent = defineAction(
  z.object({
    title: z.string().trim().min(1, "Give it a name.").max(200),
    /** The series it is a run of. */
    format_id: uuid.nullable().default(null),
    type: z.enum(["standard", "special", "day_trip", "weekend_trip"]).default("standard"),
    starts_at: localDateTime,
    ends_at: localDateTime.nullable().default(null),
    location: z.string().trim().max(300).default(""),
    ocs_needed: z.number().int().min(1).max(10).default(1),
    helpers_needed: z.number().int().min(0).max(50).default(1),
    capacity: z.number().int().min(1).max(100_000).nullable().default(null),
    description_deadline: localDateTime.nullable().default(null),
  }),
  async (ctx, i) => {
    if (!hasRole(ctx.viewer.roles, "events") && !isInternalPlanner(ctx.viewer.roles)) throw forbidden("HR, the Board or the Events team plan internal events.");
    if (i.ends_at && i.ends_at < i.starts_at) throw new ActionError("failed", "The end is before the start.");
    if (i.description_deadline && i.description_deadline > i.starts_at) throw new ActionError("failed", "The description is due after the event starts.");
    const { data, error } = await ctx.supabase.rpc("create_internal_event", {
      title: i.title,
      type: i.type,
      starts_at: i.starts_at,
      ...(i.ends_at ? { ends_at: i.ends_at } : {}),
      location: i.location,
      ocs_needed: i.ocs_needed,
      helpers_needed: i.helpers_needed,
      ...(i.capacity !== null ? { capacity: i.capacity } : {}),
      ...(i.description_deadline ? { description_deadline: i.description_deadline } : {}),
    });
    dbError(error);
    if (i.format_id) dbError((await ctx.supabase.from("events").update({ format_id: i.format_id }).eq("id", data as string)).error);
    await settleSeries(ctx, data as string);
    return { id: data as string };
  },
  { revalidate: REVALIDATE }
);

/** "Run it again": a draft copy on a new date, in the same series, with its pricing as a draft. */
export const repeatEvent = defineAction(
  z.object({ event_id: uuid, starts_at: localDateTime }),
  async (ctx, i) => {
    await requireTrackPlanner(ctx, i.event_id);
    const { data, error } = await ctx.supabase.rpc("repeat_event", { event: i.event_id, starts_at: i.starts_at });
    dbError(error);
    // It has come back: a series, if it was none.
    await settleSeries(ctx, data as string, { comes_back: true });
    return { id: data as string };
  },
  { revalidate: REVALIDATE }
);
