// Runs the matching (lib/payments/match.ts) over open payments in the
// database, a batch at a time (the import page calls it until nothing is
// left, so a year of PayPal history never runs into a request timeout):
// books by reference and pretix order, sets aside what only moved between
// MESA's accounts and the payouts of claims, and stores suggestions for the
// "To label" queue. Server only.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { berlinDate } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { allRows } from "@/lib/supabase/allRows";
import { historyOf, matchPayment, nameKey, type MatchBatch, type MatchClaim, type MatchContext, type MatchEntry, type MatchLink, type MatchOrder, type PaymentSource } from "./match";

type Db = SupabaseClient<Database>;

export interface MatchSummary {
  checked: number;
  booked: number;
  ignored: number;
  suggested: number;
  open: number;
  /** Open payments still to check (call again). */
  remaining: number;
  errors: string[];
}

async function context(db: Db): Promise<MatchContext> {
  const [links, orders, booked, { data: cats }, claims, seen, manual] = await Promise.all([
    allRows((a, b) => db.from("payment_links").select("id, reference, title, amount_cents, category_id, event_id, internal_event_id, active, events(starts_at), internal_events(starts_at)").order("id").range(a, b)),
    allRows((a, b) => db.from("pretix_orders").select("code, event_slug, total_cents, event_id, finance_entry_id, events(title)").neq("status", "pending").order("id").range(a, b)),
    allRows((a, b) => db.from("payments").select("source, email, name, gross_cents, finance_entries(category_id, is_fee)").eq("status", "booked").order("id").range(a, b)),
    db.from("finance_categories").select("id, name, direction"),
    allRows((a, b) =>
      db
        .from("reimbursements")
        .select("id, claimant_id, status, approved_cents, paid_at, payout_method, batch_id, profiles:claimant_id(full_name, email), receipts(vendor)")
        .in("status", ["checked", "paid"])
        .gt("approved_cents", 0)
        .order("id")
        .range(a, b)
    ),
    allRows((a, b) => db.from("payments").select("reimbursement_id").not("reimbursement_id", "is", null).order("id").range(a, b)),
    // Lines without a payment: written by hand, or booked from pretix.
    allRows((a, b) =>
      db.from("finance_entries").select("id, direction, amount_cents, booked_on, description, payment_method").is("payment_id", null).in("payment_method", ["bank", "paypal"]).order("id").range(a, b)
    ),
  ]);
  const matchLinks: MatchLink[] = links.map((l) => {
    const starts = (l.events as { starts_at: string } | null)?.starts_at ?? (l.internal_events as { starts_at: string } | null)?.starts_at ?? null;
    return {
      id: l.id,
      reference: l.reference,
      title: l.title,
      amount: l.amount_cents,
      categoryId: l.category_id,
      eventId: l.event_id,
      internalEventId: l.internal_event_id,
      day: starts ? berlinDate(starts) : null,
      active: l.active,
    };
  });
  const matchOrders: MatchOrder[] = orders.map((o) => ({
    code: o.code,
    slug: o.event_slug,
    total: o.total_cents,
    eventId: o.event_id,
    eventTitle: (o.events as { title: string } | null)?.title ?? null,
    booked: !!o.finance_entry_id,
  }));
  const categoryOf = (p: (typeof booked)[number]) => ((p.finance_entries ?? []) as Array<{ category_id: string; is_fee: boolean }>).filter((e) => !e.is_fee).map((e) => e.category_id);
  const history = historyOf(booked.flatMap((p) => categoryOf(p).map((categoryId) => ({ email: p.email, categoryId }))));
  const nameHistory = historyOf(
    booked.filter((p) => p.source === "bank" && nameKey(p.name)).flatMap((p) => categoryOf(p).map((categoryId) => ({ email: `${p.gross_cents > 0 ? "in" : "out"}:${nameKey(p.name)}`, categoryId })))
  );

  const done = new Set(seen.map((p) => p.reimbursement_id));
  const methodOf = (m: string | null): PaymentSource => (m === "paypal" ? "paypal" : "bank");
  const matchClaims: MatchClaim[] = claims
    .filter((c) => !done.has(c.id))
    .map((c) => {
      const who = c.profiles as { full_name: string; email: string } | null;
      return {
        ids: [c.id],
        name: who?.full_name ?? "",
        email: who?.email ?? "",
        what: (c.receipts as { vendor: string } | null)?.vendor ?? "receipt",
        cents: c.approved_cents ?? 0,
        paidOn: c.status === "paid" && c.paid_at ? berlinDate(c.paid_at) : null,
        method: methodOf(c.payout_method),
      };
    });
  // A batch is paid with one transfer per person (app/(app)/team/finance/batches/[id]).
  const perPerson = new Map<string, typeof claims>();
  for (const c of claims) {
    if (!c.batch_id) continue;
    const key = `${c.batch_id}:${c.claimant_id}:${methodOf(c.payout_method)}:${c.status}`;
    perPerson.set(key, [...(perPerson.get(key) ?? []), c]);
  }
  const single = new Map(matchClaims.map((c) => [c.ids[0], c]));
  for (const list of perPerson.values()) {
    if (list.length < 2 || list.some((c) => done.has(c.id))) continue;
    // Before the single claims: the sum is how batches are usually paid.
    matchClaims.unshift({ ...single.get(list[0].id)!, ids: list.map((c) => c.id), what: plural(list.length, "claim"), cents: list.reduce((s, c) => s + (c.approved_cents ?? 0), 0) });
  }
  const batches = new Map<string, MatchBatch>();
  for (const c of claims) {
    if (c.status !== "paid" || !c.batch_id || !c.paid_at) continue;
    const source = methodOf(c.payout_method);
    const b = batches.get(`${c.batch_id}:${source}`) ?? { source, cents: 0, paidOn: berlinDate(c.paid_at), claims: 0 };
    batches.set(`${c.batch_id}:${source}`, { ...b, cents: b.cents + (c.approved_cents ?? 0), claims: b.claims + 1 });
  }
  const entries: MatchEntry[] = manual.map((e) => ({
    id: e.id,
    source: e.payment_method as PaymentSource,
    cents: e.direction === "income" ? e.amount_cents : -e.amount_cents,
    day: e.booked_on,
    description: e.description,
  }));
  const categories = new Map((cats ?? []).map((c) => [`${c.direction}:${c.name}`, c.id]));
  return { links: matchLinks, orders: matchOrders, history, nameHistory, categories, claims: matchClaims, batches: [...batches.values()], entries, ticketCategoryId: categories.get("income:Event revenue") ?? null };
}

/** Matches up to `limit` open payments not checked yet (of one import, or all). */
export async function matchOpenPayments(db: Db, opts: { importId?: string; limit?: number } = {}): Promise<MatchSummary> {
  const limit = opts.limit ?? 120;
  let q = db
    .from("payments")
    .select("id, source, gross_cents, booked_on, type, subject, note, invoice, email, name")
    .eq("status", "open")
    .is("checked_at", null)
    .order("occurred_at")
    .limit(limit);
  if (opts.importId) q = q.eq("import_id", opts.importId);
  const { data: open, error } = await q;
  if (error) throw new Error(error.message);
  const summary: MatchSummary = { checked: 0, booked: 0, ignored: 0, suggested: 0, open: 0, remaining: 0, errors: [] };
  if (open?.length) {
    const ctx = await context(db);
    const now = new Date().toISOString();
    for (const p of open) {
      summary.checked++;
      const m = matchPayment({ source: p.source as PaymentSource, name: p.name, gross: p.gross_cents, day: p.booked_on, type: p.type, subject: p.subject, note: p.note, invoice: p.invoice, email: p.email }, ctx);
      let failed: string | null = null;
      if (m.kind === "transfer" || m.kind === "claim") {
        const { error: e } = await db.rpc("ignore_payment", { payment: p.id, reason: m.reason.slice(0, 200) });
        if (e) failed = e.message;
        else summary.ignored++;
      } else if (m.kind === "reference") {
        const { error: e } = await db.rpc("book_payment", {
          payment: p.id,
          category: m.link.categoryId,
          event: m.link.eventId ?? undefined,
          internal_event: m.link.internalEventId ?? undefined,
          link: m.link.id,
          description: `${m.link.title} (${m.link.reference})`,
          matched_by: "reference",
        });
        if (e) failed = e.message;
        else summary.booked++;
      } else if (m.kind === "pretix") {
        const { error: e } = await db.rpc("book_payment", {
          payment: p.id,
          category: ctx.ticketCategoryId!,
          event: m.order.eventId,
          description: `Ticket ${m.order.code}${m.order.eventTitle ? ` – ${m.order.eventTitle}` : ""} (pretix)`,
          matched_by: "pretix",
        });
        if (e) failed = e.message;
        else {
          summary.booked++;
          await db.from("pretix_orders").update({ payment_id: p.id }).ilike("event_slug", m.order.slug).eq("code", m.order.code);
        }
      }
      if (failed) summary.errors.push(`${p.name || p.email || p.id}: ${failed}`);
      const open = m.kind === "suggestion" || m.kind === "aside" || m.kind === "none" || failed;
      const none = { suggested_link_id: null, suggested_category_id: null, suggested_event_id: null, suggested_internal_event_id: null, suggested_ignore: "" };
      const suggestion = failed
        ? { ...none, suggestion: `Could not book: ${failed}`.slice(0, 300) }
        : m.kind === "suggestion"
          ? { ...none, suggested_link_id: m.linkId, suggested_category_id: m.categoryId, suggested_event_id: m.eventId, suggested_internal_event_id: m.internalEventId, suggestion: m.reason.slice(0, 300) }
          : m.kind === "aside"
            ? { ...none, suggested_ignore: m.reason.slice(0, 200), suggestion: m.hint.slice(0, 300) }
            : { ...none, suggestion: "" };
      if (open) {
        if ((m.kind === "suggestion" || m.kind === "aside") && !failed) summary.suggested++;
        else summary.open++;
      }
      await db
        .from("payments")
        .update({ ...(open ? suggestion : {}), ...(m.kind === "claim" && !failed ? { reimbursement_id: m.claimId } : {}), checked_at: now })
        .eq("id", p.id);
    }
  }
  let rq = db.from("payments").select("id", { count: "exact", head: true }).eq("status", "open").is("checked_at", null);
  if (opts.importId) rq = rq.eq("import_id", opts.importId);
  summary.remaining = (await rq).count ?? 0;
  return summary;
}

/** Marks every open payment to be matched again (after new links or pretix orders). */
export async function resetOpenPayments(db: Db): Promise<number> {
  const { count, error } = await db.from("payments").update({ checked_at: null }, { count: "exact" }).eq("status", "open");
  if (error) throw new Error(error.message);
  return count ?? 0;
}
