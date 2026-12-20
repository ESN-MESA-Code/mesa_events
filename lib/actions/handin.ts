// Hand-in (receipts, photos, pre-approvals) and Finance (Beleg, checks,
// payouts, budgets) and the Treasurer (rules, pre-approvals).
import { z } from "zod";
import { dbError, defineAction, PAGES, forbidden, requireEventOc, requireEventStaff, requireRole, uuid, cents } from "@/lib/actions/core";
import { isValidIban } from "@/lib/reimbursement";
import { isTeam } from "@/lib/roles";

const kind = z.enum(["ticket", "food_allowance", "ancillary", "travel_accommodation", "further_expenses", "social_ancillary"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");
const iban = z
  .string()
  .transform((s) => s.replace(/\s+/g, "").toUpperCase())
  .refine(isValidIban, "This IBAN is not valid");
const payout = z.discriminatedUnion("payout_method", [
  z.object({ payout_method: z.literal("bank"), account_holder: z.string().trim().min(1).max(200), iban, paypal_email: z.undefined().optional() }),
  z.object({ payout_method: z.literal("paypal"), paypal_email: z.email().max(200), account_holder: z.string().trim().max(200).optional(), iban: z.undefined().optional() }),
]);

export const registerReceipt = defineAction(
  z.object({
    event_id: uuid,
    kind,
    vendor: z.string().trim().min(1, "Who did you pay?").max(200),
    amount_cents: cents.min(1, "Enter the amount"),
    purchased_on: date,
    description: z.string().trim().max(500).default(""),
    days: z.number().int().min(1).max(31).nullable().optional(),
    preapproval_id: uuid.nullable().optional(),
    payout: payout.nullable().optional(),
    /**
     * Also save the payout details on the member's profile (round 2026-11-07):
     * they are then copied onto all their open claims and every later one, so
     * nobody types their IBAN twice. The receipt form always sends it.
     */
    remember: z.boolean().optional(),
  }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id, null);
    if (i.remember && i.payout) {
      // Profile first: the new claim then gets the details like every other claim.
      const saved = await ctx.supabase.rpc("set_my_payout_details", {
        method: i.payout.payout_method,
        account_holder: i.payout.account_holder,
        iban: i.payout.payout_method === "bank" ? i.payout.iban : undefined,
        paypal_email: i.payout.payout_method === "paypal" ? i.payout.paypal_email : undefined,
      });
      dbError(saved.error);
    }
    const { data, error } = await ctx.supabase.rpc("register_receipt", {
      event: i.event_id,
      kind: i.kind,
      vendor: i.vendor,
      amount_cents: i.amount_cents,
      purchased_on: i.purchased_on,
      description: i.description,
      days: i.days ?? undefined,
      preapproval: i.preapproval_id ?? undefined,
      // Remembered details reach the claim from the profile (the insert trigger).
      ...(i.remember || !i.payout
        ? {}
        : {
            payout_method: i.payout.payout_method,
            account_holder: i.payout.account_holder,
            iban: i.payout.payout_method === "bank" ? i.payout.iban : undefined,
            paypal_email: i.payout.payout_method === "paypal" ? i.payout.paypal_email : undefined,
          }),
    });
    dbError(error);
    return { claim_id: data as string };
  },
  { revalidate: [PAGES.event, PAGES.me, PAGES.reimbursements, PAGES.finance, PAGES.home] }
);

/**
 * An expense outside any event (round 2026-12-20): pens for the office, a
 * cable for the projector. Any member; no rule, so Finance approves the
 * amount. The profile's payout details reach the claim on their own.
 */
export const registerGeneralReceipt = defineAction(
  z.object({
    description: z.string().trim().min(3, "Say what you bought it for").max(500),
    vendor: z.string().trim().min(1, "Who did you pay?").max(200),
    amount_cents: cents.min(1, "Enter the amount"),
    purchased_on: date,
  }),
  async (ctx, i) => {
    const { data, error } = await ctx.supabase.rpc("register_general_receipt", {
      vendor: i.vendor,
      amount_cents: i.amount_cents,
      purchased_on: i.purchased_on,
      description: i.description,
    });
    dbError(error);
    return { claim_id: data as string };
  },
  { revalidate: [PAGES.reimbursements, PAGES.finance, PAGES.home] }
);

export const setPayoutDetails = defineAction(z.object({ claim_id: uuid }).and(payout), async (ctx, i) => {
  const { error } = await ctx.supabase.rpc("set_payout_details", {
    claim: i.claim_id,
    method: i.payout_method,
    account_holder: i.account_holder,
    iban: i.payout_method === "bank" ? i.iban : undefined,
    paypal_email: i.payout_method === "paypal" ? i.paypal_email : undefined,
  });
  dbError(error);
}, { revalidate: [PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.finance, PAGES.home] });

/** The member's own IBAN or PayPal, on their profile (round 2026-10-30); copied onto their open claims. */
export const setMyPayoutDetails = defineAction(payout, async (ctx, i) => {
  const { data, error } = await ctx.supabase.rpc("set_my_payout_details", {
    method: i.payout_method,
    account_holder: i.account_holder,
    iban: i.payout_method === "bank" ? i.iban : undefined,
    paypal_email: i.payout_method === "paypal" ? i.paypal_email : undefined,
  });
  dbError(error);
  return { claims: (data as number) ?? 0 };
}, { revalidate: [PAGES.all, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.finance] });

/** Deletes them from the profile and from the claims Finance has not checked yet. */
export const deleteMyPayoutDetails = defineAction(z.object({}), async (ctx) => {
  const { data, error } = await ctx.supabase.rpc("delete_my_payout_details");
  dbError(error);
  return { claims: (data as number) ?? 0 };
}, { revalidate: [PAGES.all, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.finance] });

export const withdrawReceipt = defineAction(z.object({ claim_id: uuid }), async (ctx, i) => {
  dbError((await ctx.supabase.rpc("withdraw_receipt", { claim: i.claim_id })).error);
}, { revalidate: [PAGES.event, PAGES.me, PAGES.reimbursements, PAGES.finance, PAGES.home] });

// Photos go straight into the event's Drive folder (brief 2026-10-29, A);
// the platform counts them, or the OC ticks them when Drive cannot be read.
export const markPhotosUploaded = defineAction(z.object({ event_id: uuid, uploaded: z.boolean() }), async (ctx, i) => {
  await requireEventOc(ctx, i.event_id);
  dbError((await ctx.supabase.rpc("mark_photos_uploaded", { event: i.event_id, uploaded: i.uploaded })).error);
}, { revalidate: [PAGES.event, PAGES.home, PAGES.eventsTeam] });

/**
 * "No photos taken" (round 2026-11-07): photos are not a must – when nobody
 * took any, the OC, a helper or the Events team says so (reason optional)
 * and the photo step is done. `declared: false` takes it back.
 */
export const declareNoPhotos = defineAction(
  z.object({ event_id: uuid, declared: z.boolean(), reason: z.string().trim().max(300, "Keep it under 300 characters").default("") }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id);
    dbError((await ctx.supabase.rpc("declare_no_photos", { event: i.event_id, declared: i.declared, reason: i.declared && i.reason ? i.reason : undefined })).error);
  },
  { revalidate: [PAGES.event, PAGES.home, PAGES.eventsTeam] }
);

/** "Check again": a job counts the folder's files now (the page refreshes until it did). */
export const checkPhotosAgain = defineAction(z.object({ event_id: uuid }), async (ctx, i) => {
  await requireEventStaff(ctx, i.event_id, null).catch(() => {
    if (!isTeam(ctx.viewer.roles)) throw forbidden("Only the event's OC and helpers and the teams can do this.");
  });
  dbError((await ctx.supabase.rpc("request_photo_count", { event: i.event_id })).error);
}, { revalidate: [] });

export const requestPreapproval = defineAction(
  z.object({ event_id: uuid, description: z.string().trim().min(1).max(1000), estimated_cents: cents }),
  async (ctx, i) => {
    await requireEventStaff(ctx, i.event_id, null);
    const { data, error } = await ctx.supabase.rpc("request_preapproval", { event: i.event_id, description: i.description, estimated: i.estimated_cents });
    dbError(error);
    return { id: data as string };
  },
  { revalidate: [PAGES.event, PAGES.finance] }
);

// ── Finance ─────────────────────────────────────────────────────────────────

export const markBelegReceived = defineAction(z.object({ claim_id: uuid }), async (ctx, i) => {
  requireRole(ctx, "finance");
  dbError((await ctx.supabase.rpc("mark_beleg_received", { claim: i.claim_id })).error);
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

export const checkReimbursement = defineAction(z.object({ claim_id: uuid, approved_cents: cents, note: z.string().trim().max(1000).default("") }), async (ctx, i) => {
  requireRole(ctx, "finance");
  dbError((await ctx.supabase.rpc("check_reimbursement", { claim: i.claim_id, approved: i.approved_cents, note: i.note })).error);
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

export const rejectReimbursement = defineAction(z.object({ claim_id: uuid, reason: z.string().trim().min(1, "Give a reason").max(1000) }), async (ctx, i) => {
  requireRole(ctx, "finance");
  dbError((await ctx.supabase.rpc("reject_reimbursement", { claim: i.claim_id, reason: i.reason })).error);
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

export const payEarly = defineAction(z.object({ claim_id: uuid }), async (ctx, i) => {
  requireRole(ctx, "finance");
  dbError((await ctx.supabase.rpc("pay_early", { claim: i.claim_id })).error);
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

/**
 * Finance sent the money to one person (round 2026-12-20): marks their
 * approved claims paid. Replaces the monthly batch's all-at-once "paid" and
 * "Pay early" (which marked a claim paid – deleting the bank details – before
 * the transfer). The database checks the claims have details.
 */
export const payClaims = defineAction(z.object({ claim_ids: z.array(uuid).min(1).max(200) }), async (ctx, i) => {
  requireRole(ctx, "finance");
  const { data, error } = await ctx.supabase.rpc("pay_claims", { claims: i.claim_ids });
  dbError(error);
  return { paid: data as number };
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

export const payBatch = defineAction(z.object({ batch_id: uuid }), async (ctx, i) => {
  requireRole(ctx, "finance");
  const { data, error } = await ctx.supabase.rpc("pay_batch", { batch: i.batch_id });
  dbError(error);
  return { paid: data as number };
}, { revalidate: [PAGES.finance, PAGES.me, PAGES.reimbursements, PAGES.event, PAGES.home] });

export const setTripBudget = defineAction(z.object({ event_id: uuid, amount_cents: cents, note: z.string().trim().max(500).default("") }), async (ctx, i) => {
  requireRole(ctx, "finance");
  dbError((await ctx.supabase.rpc("set_trip_budget", { event: i.event_id, amount: i.amount_cents, note: i.note })).error);
}, { revalidate: [PAGES.finance, PAGES.event] });

// ── Treasurer ───────────────────────────────────────────────────────────────

export const decidePreapproval = defineAction(z.object({ id: uuid, approve: z.boolean(), note: z.string().trim().max(1000).default("") }), async (ctx, i) => {
  requireRole(ctx, "treasurer");
  dbError((await ctx.supabase.rpc("decide_preapproval", { preapproval: i.id, approve: i.approve, decision_note: i.note })).error);
}, { revalidate: [PAGES.finance, PAGES.event] });

const ruleSchema = z.object({
  event_type: z.enum(["standard", "special", "day_trip", "weekend_trip", "any"]),
  expense_kind: kind,
  category: z.enum(["team_costs", "ancillary_costs"]),
  oc_rate_bp: z.number().int().min(0).max(10_000),
  helper_rate_bp: z.number().int().min(0).max(10_000),
  oc_cap_cents: cents.nullable(),
  helper_cap_cents: cents.nullable(),
  per_day: z.boolean(),
  requires_preapproval: z.boolean(),
  within_trip_budget: z.boolean(),
  condition_note: z.string().trim().max(500),
});

/** The Treasurer publishes a new version of the rules (the old one stays for its claims). */
export const publishPolicy = defineAction(
  z.object({
    effective_from: date,
    notes: z.string().trim().max(2000).default(""),
    rules: z
      .array(ruleSchema)
      .min(1)
      .max(50)
      .refine((rs) => new Set(rs.map((r) => `${r.event_type}/${r.expense_kind}`)).size === rs.length, "Each event type and expense kind once"),
  }),
  async (ctx, i) => {
    requireRole(ctx, "treasurer");
    const { data, error } = await ctx.supabase.rpc("publish_policy", { rules: i.rules, effective_from: i.effective_from, notes: i.notes });
    dbError(error);
    return { version: data as number };
  },
  { revalidate: [PAGES.finance] }
);
