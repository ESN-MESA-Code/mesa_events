// Appreciation visibility (spec "Privacy settings and onboarding"): each
// member chooses how visible they are on the Quilt, the Constellation and
// screens; the first-start step sets onboarding_completed_at (Continue or
// Skip). Only the member's own row (set_my_visibility(), complete_onboarding(),
// migration 20261213000100). Changes apply at once: every view reads them live.
import { z } from "zod";
import { dbError, defineAction, PAGES } from "@/lib/actions/core";
import { VISIBILITY_LEVELS } from "@/lib/appreciation/visibility";

const level = z.enum(VISIBILITY_LEVELS);

/** Changes one or more settings (missing ones stay). */
export const setMyVisibility = defineAction(
  z.object({ quilt: level.optional(), constellation: level.optional(), screens: level.optional() }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("set_my_visibility", { quilt: i.quilt, constellation: i.constellation, screens: i.screens })).error);
  },
  { revalidate: [PAGES.profile] }
);

/** First sign-in: the MESA Academy or straight to the app (asked once, the first answer counts). */
export const chooseFirstStart = defineAction(
  z.object({ choice: z.enum(["academy", "app"]) }),
  async (ctx, i) => {
    dbError((await ctx.supabase.rpc("choose_first_start", { choice: i.choice })).error);
  },
  { revalidate: [PAGES.home] }
);

/** Continue / Skip on the visibility step, optionally with the chosen levels; returns when it was completed. */
export const completeOnboarding = defineAction(
  z.object({ quilt: level.optional(), constellation: level.optional(), screens: level.optional() }).default({}),
  async (ctx, i) => {
    if (i.quilt || i.constellation || i.screens) {
      dbError((await ctx.supabase.rpc("set_my_visibility", { quilt: i.quilt, constellation: i.constellation, screens: i.screens })).error);
    }
    const { data, error } = await ctx.supabase.rpc("complete_onboarding");
    dbError(error);
    return data as string;
  },
  { revalidate: [PAGES.home, PAGES.profile] }
);
