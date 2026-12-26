// The personal calendar subscription (round 2026-10-30): a secret feed link
// for calendar apps, shown once, replaced or turned off by its owner. Retired
// once the Google Calendar sync is on (2026-12-26): then the member only
// switches their Google calendar on and off.
import { z } from "zod";
import { ActionError, dbError, defineAction, PAGES } from "@/lib/actions/core";
import { feedUrl } from "@/lib/calendarFeed";
import { googleCalendarSync } from "@/lib/googleCalendar";

/** A new link (the old one stops working). Returned once – the database keeps only its hash. */
export const createCalendarFeed = defineAction(
  z.object({}),
  async (ctx) => {
    if (googleCalendarSync()) throw new ActionError("failed", "Calendar links are gone: your events are in your Google Calendar.");
    const { data, error } = await ctx.supabase.rpc("create_calendar_feed");
    dbError(error);
    return { url: feedUrl(data as string) };
  },
  { revalidate: [PAGES.calendar] }
);

export const revokeCalendarFeed = defineAction(
  z.object({}),
  async (ctx) => {
    dbError((await ctx.supabase.rpc("revoke_calendar_feed")).error);
  },
  { revalidate: [PAGES.calendar] }
);

/** "MESA Events" in the member's own Google Calendar, on or off (a job creates or removes it). */
export const setMyGoogleCalendar = defineAction(
  z.object({ on: z.boolean() }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("set_my_google_calendar", { turn_on: i.on })).error);
  },
  { revalidate: [PAGES.calendar] }
);
