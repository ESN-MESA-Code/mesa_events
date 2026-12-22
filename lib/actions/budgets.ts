// Event budgets (round 2026-12-19): the OC proposes the price, the expected
// income and the costs with a reason; Finance approves, declines with
// remarks, or opens a discussion in the event's Chat space. Finance alone
// decides, in one step, for every event (round 2026-12-21).
// public.save_event_budget() / review_event_budget() check the roles again.
import { z } from "zod";
import { dbError, defineAction, forbidden, PAGES, requireEventOc, uuid, cents } from "@/lib/actions/core";
import { hasRole } from "@/lib/roles";
import { COVERED_KINDS } from "@/lib/eventPlanning";

const costLine = z.object({
  label: z.string().trim().min(1, "Each cost needs a name.").max(200),
  amount_cents: cents,
  // Kept: zod drops keys it does not know, and the deposits' dates were lost before.
  due_on: z.iso.date().optional(),
  covers: z.enum(COVERED_KINDS).optional(),
});

export const saveEventBudget = defineAction(
  z.object({
    event_id: uuid,
    /** 0 = free; null = not set yet (only for a draft). */
    price_cents: cents.nullable(),
    esncard_price_cents: cents.nullable().default(null),
    expected_participants: z.number().int().min(0).max(10000).nullable(),
    expected_income_cents: cents,
    costs: z.array(costLine).max(30),
    reason: z.string().trim().max(4000),
    submit: z.boolean().default(false),
  }),
  async (ctx, i) => {
    if (!hasRole(ctx.viewer.roles, "board")) await requireEventOc(ctx, i.event_id);
    const { data, error } = await ctx.supabase.rpc("save_event_budget", {
      event: i.event_id,
      price_cents: i.price_cents as number,
      expected_participants: i.expected_participants as number,
      expected_income_cents: i.expected_income_cents,
      costs: i.costs,
      reason: i.reason,
      submit: i.submit,
      esncard_price_cents: i.esncard_price_cents ?? undefined,
    });
    dbError(error);
    return { status: data as string };
  },
  { revalidate: [PAGES.event, PAGES.finance, PAGES.home] }
);

export const reviewEventBudget = defineAction(
  z.object({
    event_id: uuid,
    decision: z.enum(["approved", "declined", "discussing"]),
    remarks: z.string().trim().max(4000).default(""),
  }),
  async (ctx, i) => {
    if (!hasRole(ctx.viewer.roles, "finance")) throw forbidden("Only Finance reviews budgets.");
    dbError((await ctx.supabase.rpc("review_event_budget", { event: i.event_id, decision: i.decision, remarks: i.remarks })).error);
  },
  { revalidate: [PAGES.event, PAGES.finance, PAGES.home, PAGES.comms] }
);
