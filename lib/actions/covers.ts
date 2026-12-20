// The event's cover photo for the public website (2026-12-13): uploaded by
// the browser straight to the public bucket event-covers
// ("<event id>/<uuid>.<ext>", storage policies: Events and
// Comms, migration 20261219001600), then set here through public.set_event_cover() (migration
// 20261213002000), which checks the file exists; the replaced file is
// removed. The website shows it from site_events.cover_image_url within its
// revalidation time (10 minutes).
import { z } from "zod";
import { ActionError, dbError, defineAction, PAGES, uuid } from "@/lib/actions/core";
import { COVER_BUCKET, isCoverPath } from "@/lib/covers";

/** Sets (path of the uploaded object) or removes (empty path) the cover. */
export const setEventCover = defineAction(
  z.object({
    event_id: uuid,
    path: z
      .string()
      .trim()
      .max(200)
      .refine((p) => p === "" || isCoverPath(p), "Upload the photo again.")
      .default(""),
  }),
  async (ctx, i) => {
    if (i.path && !i.path.startsWith(`${i.event_id}/`)) throw new ActionError("failed", "Upload the photo again.");
    const { data: before, error } = await ctx.supabase.rpc("set_event_cover", { event: i.event_id, path: i.path });
    dbError(error);
    if (before && before !== i.path) await ctx.supabase.storage.from(COVER_BUCKET).remove([before]);
  },
  { revalidate: [PAGES.event] }
);
