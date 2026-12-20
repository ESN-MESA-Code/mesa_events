// Weekend trips and special events on their own track (round 2026-12-20):
// the Events team adds them outside the month's schedule, sets their
// description deadline, and staffs them by hand – a call open to everyone
// or to the people it invites, members answer, the Events team picks (or
// assigns directly with the roster's assign()). The database checks who
// may do what again (supabase/migrations/20261220000800_big_events_track.sql).
import { z } from "zod";
import { ActionError, dbError, defineAction, notFound, PAGES, requireRole, uuid } from "@/lib/actions/core";
import { localDateTime } from "@/lib/actions/planning";
import { BIG_EVENT_TYPES } from "@/lib/bigEvents";

const REVALIDATE = [PAGES.eventsTeam, PAGES.event, PAGES.volunteer, PAGES.home, PAGES.calendar, PAGES.me];


export const createBigEvent = defineAction(
  z.object({
    title: z.string().trim().min(1, "Give it a name.").max(200),
    type: z.enum(BIG_EVENT_TYPES),
    starts_at: localDateTime,
    ends_at: localDateTime.nullable().default(null),
    location: z.string().trim().max(300).default(""),
    ocs_needed: z.number().int().min(1).max(10).default(2),
    helpers_needed: z.number().int().min(0).max(50).default(2),
    capacity: z.number().int().min(1).max(100_000).nullable().default(null),
    description_deadline: localDateTime.nullable().default(null),
  }),
  async (ctx, i) => {
    requireRole(ctx, "events");
    if (i.ends_at && i.ends_at < i.starts_at) throw new ActionError("failed", "The end is before the start.");
    if (i.description_deadline && i.description_deadline > i.starts_at) throw new ActionError("failed", "The description is due after the event starts.");
    const { data, error } = await ctx.supabase
      .from("events")
      .insert({ ...i, location: i.location || null, status: "draft", cycle_id: null })
      .select("id")
      .single();
    dbError(error);
    return { id: data!.id };
  },
  { revalidate: REVALIDATE }
);

export const setBigEventDeadline = defineAction(
  z.object({ event_id: uuid, deadline: localDateTime.nullable() }),
  async (ctx, i) => {
    requireRole(ctx, "events");
    const { error, count } = await ctx.supabase.from("events").update({ description_deadline: i.deadline }, { count: "exact" }).eq("id", i.event_id);
    dbError(error);
    if (!count) throw notFound();
  },
  { revalidate: REVALIDATE }
);

export const setBigEventStage = defineAction(
  z.object({ event_id: uuid, stage: z.enum(["scheduled", "confirmed"]) }),
  async (ctx, i) => {
    requireRole(ctx, "events");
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
    requireRole(ctx, "events");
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
    requireRole(ctx, "events");
    dbError((await ctx.supabase.rpc("close_big_event_call", { event: i.event_id })).error);
  },
  { revalidate: REVALIDATE }
);

export const inviteToBigEvent = defineAction(
  z.object({ event_id: uuid, profile_id: uuid, invited: z.boolean().default(true) }),
  async (ctx, i) => {
    requireRole(ctx, "events");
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
    requireRole(ctx, "events");
    dbError((await ctx.supabase.rpc("decide_big_event_answer", { event: i.event_id, profile: i.profile_id, decision: i.decision })).error);
  },
  { revalidate: REVALIDATE }
);
