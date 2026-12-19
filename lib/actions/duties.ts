// Office hour and Stammtisch duties (round 2026-12-19): members take an
// open OC or helper slot themselves and drop it up to 48 hours before; a
// newbie only helps. HR keeps the link to the how-to guide.
import { z } from "zod";
import { dbError, defineAction, forbidden, PAGES, uuid } from "@/lib/actions/core";
import { isInternalPlanner } from "@/lib/roles";

export const takeDuty = defineAction(
  z.object({ internal_event_id: uuid, duty: z.enum(["oc", "helper"]) }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("take_duty", { internal_event: i.internal_event_id, duty: i.duty })).error);
  },
  { revalidate: [PAGES.volunteer, PAGES.me, PAGES.home, PAGES.internal, PAGES.officeHours, PAGES.internalEvent] }
);

export const dropDuty = defineAction(
  z.object({ internal_event_id: uuid }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("drop_duty", { internal_event: i.internal_event_id })).error);
  },
  { revalidate: [PAGES.volunteer, PAGES.me, PAGES.home, PAGES.internal, PAGES.officeHours, PAGES.internalEvent] }
);

export const setDutyGuide = defineAction(
  z.object({ url: z.string().trim().max(1000).default("") }),
  async (ctx, i) => {
    if (!isInternalPlanner(ctx.viewer.roles)) throw forbidden("Only HR sets the guide.");
    dbError((await ctx.supabase.rpc("set_duty_guide", { url: i.url })).error);
  },
  { revalidate: [PAGES.volunteer, PAGES.internal, PAGES.officeHours, PAGES.internalEvent] }
);
