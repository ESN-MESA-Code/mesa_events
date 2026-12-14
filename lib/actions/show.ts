// Show mode (appreciation M4, 2026-12-13): an executive makes the signed link
// for an open audience (no login, expires after 24 hours,
// lib/together/showLink.ts). Members-only links need no signature: /show
// checks the session instead.
import { z } from "zod";
import { defineAction, forbidden, requireRole } from "@/lib/actions/core";
import { featureEnabled } from "@/lib/features";
import { SLIDE_KINDS, SPEEDS } from "@/lib/together/show";
import { signShowLink } from "@/lib/together/showLink";

/** "/show?audience=public&…&exp=…&sig=…" for the given settings. */
export const createShowLink = defineAction(
  z.object({
    slides: z.array(z.enum(SLIDE_KINDS)).min(1).max(SLIDE_KINDS.length),
    speed: z.number().refine((n) => (SPEEDS as readonly number[]).includes(n)),
    window: z.enum(["two_weeks", "four_weeks", "semester"]),
  }),
  async (ctx, i) => {
    requireRole(ctx, "executive");
    if (!(await featureEnabled("appreciation"))) throw forbidden("Show mode is not available.");
    const { url, expiresAt } = signShowLink({ audience: "public", slides: [...new Set(i.slides)], speed: i.speed, window: i.window });
    return { url: `/show?${url}`, expiresAt };
  },
  { revalidate: [] }
);
