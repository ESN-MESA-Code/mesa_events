// ESN Activities (brief 2026-10-29, B): the OC's event report, the
// executive board's upload status (round 2026-10-30; it was Comms') (manual link) and personal access tokens for the browser
// script.
import { z } from "zod";
import { dbError, defineAction, PAGES, plansMembersOnly, requireEventOc, requireRole, uuid } from "@/lib/actions/core";
import { isEsnActivityUrl } from "@/lib/esn/formData";

/** The report after the event; participants (attendance list) and organisers (roster) are counted, not typed (round 2026-12-20). With the debrief for the next team since 2026-12-21. */
export const saveEventReport = defineAction(
  z.object({
    event_id: uuid,
    goals_reached: z.boolean(),
    went_well: z.string().trim().min(1, "Tell us in 1–2 sentences what went well.").max(1000),
    could_be_better: z.string().trim().max(2000).default(""),
    access_needs: z.boolean().default(false),
    access_note: z.string().trim().max(1000).default(""),
    // The debrief for the next team (2026-12-21, later: moved here from the Playbook).
    verdict: z.enum(["again", "changes", "not_again"]).nullable().default(null),
    recommendations: z.string().trim().max(2000).default(""),
    helpers_recommended: z.number().int().min(0).max(50).nullable().default(null),
    contacts: z.string().trim().max(1000).default(""),
    money_note: z.string().trim().max(1000).default(""),
  }),
  async (ctx, i) => {
    // The OC or the Events team; for an internal event (members only) HR and the Board too – save_event_report() checks again.
    if (!(await plansMembersOnly(ctx, i.event_id))) await requireEventOc(ctx, i.event_id);
    const { error } = await ctx.supabase.rpc("save_event_report", {
      event: i.event_id,
      goals_reached: i.goals_reached,
      went_well: i.went_well,
      could_be_better: i.could_be_better,
      access_needs: i.access_needs,
      access_note: i.access_note,
      verdict: i.verdict ?? undefined,
      recommendations: i.recommendations,
      helpers_recommended: i.helpers_recommended ?? undefined,
      contacts: i.contacts,
      money_note: i.money_note,
    });
    dbError(error);
  },
  { revalidate: [PAGES.event, PAGES.home, PAGES.comms, PAGES.eventsTeam] }
);

export const markEsnUploaded = defineAction(
  z.object({ event_id: uuid, url: z.string().trim().refine(isEsnActivityUrl, "Paste the link of the saved activity (https://activities.esn.org/activity/…).") }),
  async (ctx, i) => {
    requireRole(ctx, "executive");
    dbError((await ctx.supabase.rpc("mark_esn_uploaded", { event: i.event_id, url: i.url })).error);
  },
  { revalidate: [PAGES.event, PAGES.comms, PAGES.esn, PAGES.home] }
);

export const unmarkEsnUploaded = defineAction(z.object({ event_id: uuid }), async (ctx, i) => {
  requireRole(ctx, "executive");
  dbError((await ctx.supabase.rpc("unmark_esn_uploaded", { event: i.event_id })).error);
}, { revalidate: [PAGES.event, PAGES.comms, PAGES.esn, PAGES.home] });

/** Returns the token – the only time it is shown. */
export const createEsnToken = defineAction(
  z.object({ label: z.string().trim().min(1, "Name it, e.g. \"My laptop\"").max(60), valid_days: z.union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)]) }),
  async (ctx, i) => {
    requireRole(ctx, "executive");
    const { data, error } = await ctx.supabase.rpc("create_esn_token", { label: i.label, valid_days: i.valid_days });
    dbError(error);
    return { token: data as string };
  },
  { revalidate: [] }
);

export const revokeEsnToken = defineAction(z.object({ token_id: uuid }), async (ctx, i) => {
  dbError((await ctx.supabase.rpc("revoke_esn_token", { token: i.token_id })).error);
}, { revalidate: [PAGES.esn] });
