// The pretix link per event (round 2026-10-31; since round 2026-12-19 a
// field on the event, events.pretix_url – the advertising schedule is
// gone). Comms only; the database checks again.
import { z } from "zod";
import { dbError, defineAction, PAGES, requireRole, uuid } from "@/lib/actions/core";

/** The event's pretix page is up (with its link) – or not after all. */
// The link is the "Get tickets" button on the public website, which only links to https pages.
export const setPretixReady = defineAction(
  z.object({ event_id: uuid, ready: z.boolean(), link: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Paste the link of the pretix page" }).max(500)]).default("") }),
  async (ctx, i) => {
    requireRole(ctx, "comms");
    dbError((await ctx.supabase.rpc("set_pretix_ready", { event: i.event_id, ready: i.ready, link: i.link.replace(/^http:/i, "https:") })).error);
  },
  { revalidate: [PAGES.comms, PAGES.home, PAGES.event, PAGES.pretix] }
);
