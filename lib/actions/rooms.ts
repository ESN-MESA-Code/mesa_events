// University rooms through HR (round 2026-12-19): the OC asks for one or
// more rooms, HR books them (or declines with a note). The database checks
// who may do what again (public.request_room() and friends).
import { z } from "zod";
import { dbError, defineAction, forbidden, PAGES, requireEventOc, uuid } from "@/lib/actions/core";
import { berlinInputToIso } from "@/lib/dates";
import { isInternalPlanner } from "@/lib/roles";

/** "2026-12-24T18:00" in Berlin time. */
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time.");

export const requestRoom = defineAction(
  z.object({
    event_id: uuid,
    request_id: uuid.nullable().default(null),
    starts: localDateTime,
    ends: localDateTime,
    people: z.number({ error: "How many people?" }).int().min(1, "At least one person.").max(2000),
    size: z.enum(["small", "medium", "large", "hall"]),
    requirements: z.string().trim().max(2000).default(""),
  }),
  async (ctx, i) => {
    await requireEventOc(ctx, i.event_id);
    const startsAt = berlinInputToIso(i.starts);
    const endsAt = berlinInputToIso(i.ends);
    if (endsAt <= startsAt) throw forbidden("The end must be after the start.");
    const { data, error } = await ctx.supabase.rpc("request_room", {
      event: i.event_id,
      starts_at: startsAt,
      ends_at: endsAt,
      people: i.people,
      size: i.size,
      requirements: i.requirements,
      ...(i.request_id ? { request: i.request_id } : {}),
    });
    dbError(error);
    return { id: data as string };
  },
  { revalidate: [PAGES.event, PAGES.rooms, PAGES.home] }
);

export const cancelRoomRequest = defineAction(
  z.object({ request_id: uuid }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("cancel_room_request", { request: i.request_id })).error);
  },
  { revalidate: [PAGES.event, PAGES.rooms, PAGES.home] }
);

export const handleRoomRequest = defineAction(
  z.object({
    request_id: uuid,
    decision: z.enum(["booked", "declined"]),
    room: z.string().trim().max(200).default(""),
    street: z.string().trim().max(200).default(""),
    postal_code: z.string().trim().max(10).default(""),
    city: z.string().trim().max(100).default(""),
    note: z.string().trim().max(2000).default(""),
  }),
  async (ctx, i) => {
    if (!isInternalPlanner(ctx.viewer.roles)) throw forbidden("Only HR books rooms.");
    dbError(
      (
        await ctx.supabase.rpc("handle_room_request", {
          request: i.request_id,
          decision: i.decision,
          room: i.room,
          street: i.street,
          postal_code: i.postal_code,
          city: i.city,
          note: i.note,
        })
      ).error
    );
  },
  { revalidate: [PAGES.event, PAGES.rooms, PAGES.home] }
);
