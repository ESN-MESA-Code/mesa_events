// Loads what the planned balance is made of (lib/financeMoney.ts). Server
// only; RLS decides what the viewer may read (Finance and executives).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { berlinDate, berlinInputToIso } from "@/lib/dates";
import { addDays } from "@/lib/month";
import { parseSemesterKey, semesterFor } from "@/lib/internal";
import { allRows } from "@/lib/supabase/allRows";
import {
  accountNow,
  asideLeft,
  eventsLeft,
  EVENT_GRACE_DAYS,
  money,
  onTheWay,
  type AccountKey,
  type HandEntry,
  type KnownBalance,
  type Money,
  type Movement,
  type PaidClaim,
  type PlannedEvent,
} from "@/lib/financeMoney";

/** The account an import's source is of. */
const ACCOUNT_OF: Record<string, AccountKey> = { bank_csv: "bank", paypal: "paypal" };

export async function loadMoney(db: SupabaseClient<Database>, today: string): Promise<Money> {
  const semester = semesterFor(today);
  const eventsFrom = berlinInputToIso(`${addDays(today, -EVENT_GRACE_DAYS)}T00:00`);

  const [noted, imports, { data: boxes }, claims, seen, lines, trips, approvals] = await Promise.all([
    allRows((a, b) => db.from("account_balances").select("id, account, as_of, cents, created_at").order("as_of", { ascending: false }).order("id").range(a, b)),
    allRows((a, b) => db.from("payment_imports").select("id, source, period_to, balance_cents, balance_on, created_at").in("source", ["paypal", "bank_csv"]).order("id").range(a, b)),
    db.from("cash_boxes").select("name, cents").is("removed_at", null).order("position"),
    allRows((a, b) =>
      db
        .from("reimbursements")
        .select("id, claimant_id, event_id, status, suggested_cents, approved_cents, paid_at, payout_method, batch_id, profiles:claimant_id(full_name), events(title), receipts(vendor)")
        .neq("status", "rejected")
        .order("id")
        .range(a, b)
    ),
    allRows((a, b) => db.from("payments").select("reimbursement_id, gross_cents").not("reimbursement_id", "is", null).order("id").range(a, b)),
    allRows((a, b) => db.from("budget_lines").select("semester, category_id, event_id, label, planned_cents, set_aside, finance_categories(name, direction)").order("id").range(a, b)),
    allRows((a, b) => db.from("trip_budgets").select("event_id, amount_cents").order("event_id").range(a, b)),
    allRows((a, b) => db.from("preapprovals").select("event_id, estimated_cents").eq("status", "approved").order("id").range(a, b)),
  ]);

  // ── Actual money ──
  const balances: KnownBalance[] = [
    ...noted.map((b) => ({ account: b.account as AccountKey, cents: b.cents, day: b.as_of, createdAt: b.created_at, importId: null })),
    ...imports.filter((i) => i.balance_cents !== null && i.balance_on).map((i) => ({ account: ACCOUNT_OF[i.source], cents: i.balance_cents!, day: i.balance_on!, createdAt: i.created_at, importId: i.id })),
  ];
  const latest = (account: AccountKey) => balances.filter((b) => b.account === account).map((b) => b.day).sort().at(-1);
  // Payments after the older of the two balances, and the weeks before it to recognise payouts.
  const from = [latest("bank"), latest("paypal")].filter((d): d is string => !!d).sort().at(0);
  const payments = from
    ? await allRows((a, b) => db.from("payments").select("source, booked_on, gross_cents, fee_cents, created_at, import_id").gte("booked_on", addDays(from, -14)).order("id").range(a, b))
    : [];
  const movements: Movement[] = payments.map((p) => ({ account: p.source as AccountKey, cents: p.gross_cents + p.fee_cents, day: p.booked_on, createdAt: p.created_at, importId: p.import_id }));
  const importedUpTo = (account: AccountKey) => imports.filter((i) => ACCOUNT_OF[i.source] === account && i.period_to).map((i) => i.period_to!).sort().at(-1) ?? null;
  const accounts = (["bank", "paypal", "other"] as const).map((k) => accountNow(k, balances, movements, importedUpTo(k))).filter((a) => a.account !== "other" || a.cents !== null);

  // ── Events with a plan ──
  const direction = (l: (typeof lines)[number]) => (l.finance_categories as { direction: string } | null)?.direction;
  const eventLines = lines.filter((l) => l.event_id && direction(l) === "expense");
  const planned = [...new Set([...eventLines.map((l) => l.event_id!), ...trips.map((t) => t.event_id), ...approvals.map((p) => p.event_id)])];
  const events: Array<{ id: string; title: string; starts_at: string }> = [];
  for (let i = 0; i < planned.length; i += 100) {
    const { data, error } = await db.from("events").select("id, title, starts_at").in("id", planned.slice(i, i + 100)).not("status", "in", "(draft,dropped,cancelled)").gte("starts_at", eventsFrom);
    if (error) throw new Error(error.message);
    events.push(...(data ?? []));
  }
  const asideLines = lines.filter((l) => l.set_aside && !l.event_id && direction(l) === "expense" && l.semester >= semester.key);
  // Spending that uses up a plan: for those events, and in the semesters with money set aside.
  const [ofEvents, general, byHand] = await Promise.all([
    events.length
      ? allRows((a, b) => db.from("finance_entries").select("event_id, amount_cents").eq("direction", "expense").eq("is_fee", false).in("event_id", events.map((e) => e.id)).order("id").range(a, b))
      : [],
    asideLines.length
      ? allRows((a, b) => db.from("finance_entries").select("category_id, amount_cents, booked_on").eq("direction", "expense").is("event_id", null).gte("booked_on", semester.from).order("id").range(a, b))
      : [],
    // Written by hand: not on a statement yet when it is younger than the account's last known day.
    allRows((a, b) =>
      db.from("finance_entries").select("id, description, amount_cents, booked_on, payment_method").eq("direction", "expense").is("payment_id", null).in("payment_method", ["bank", "card", "paypal"]).gte("booked_on", from ?? today).order("id").range(a, b)
    ),
  ]);
  const of = (rows: Array<{ event_id: string | null; cents: number }>, id: string) => rows.filter((r) => r.event_id === id).reduce((s, r) => s + r.cents, 0);
  const costOf = (c: (typeof claims)[number]) => c.approved_cents ?? c.suggested_cents;
  const plannedEvents: PlannedEvent[] = events.map((e) => ({
    id: e.id,
    title: e.title,
    day: berlinDate(e.starts_at),
    tripBudget: of(trips.map((t) => ({ event_id: t.event_id, cents: t.amount_cents })), e.id),
    preapproved: of(approvals.map((p) => ({ event_id: p.event_id, cents: p.estimated_cents })), e.id),
    budget: of(eventLines.map((l) => ({ event_id: l.event_id, cents: l.planned_cents })), e.id),
    spent: of(ofEvents.map((x) => ({ event_id: x.event_id, cents: x.amount_cents })), e.id),
    claimed: of(claims.map((c) => ({ event_id: c.event_id, cents: costOf(c) })), e.id),
  }));

  // ── Claims ──
  // Found on a statement: the claim of the payment, and with it the other claims of that person's transfer.
  const done = new Set(seen.map((p) => p.reimbursement_id));
  for (const p of seen) {
    const c = claims.find((x) => x.id === p.reimbursement_id);
    if (!c?.batch_id || c.approved_cents === -p.gross_cents) continue;
    const together = claims.filter((x) => x.batch_id === c.batch_id && x.claimant_id === c.claimant_id && x.payout_method === c.payout_method && x.status === "paid");
    if (together.reduce((t, x) => t + (x.approved_cents ?? 0), 0) === -p.gross_cents) for (const x of together) done.add(x.id);
  }
  const who = (c: (typeof claims)[number]) => (c.profiles as { full_name: string } | null)?.full_name ?? "?";
  const vendor = (c: (typeof claims)[number]) => (c.receipts as { vendor: string } | null)?.vendor ?? "receipt";
  const paid: PaidClaim[] = claims
    .filter((c) => c.status === "paid" && c.paid_at && (c.approved_cents ?? 0) > 0)
    .map((c) => ({ id: c.id, claimantId: c.claimant_id, who: who(c), vendor: vendor(c), cents: c.approved_cents!, paidOn: berlinDate(c.paid_at!), account: c.payout_method === "paypal" ? "paypal" : "bank", batchId: c.batch_id, seen: done.has(c.id) }));
  const entries: HandEntry[] = byHand.map((e) => ({ id: e.id, description: e.description, cents: e.amount_cents, day: e.booked_on, account: e.payment_method === "paypal" ? "paypal" : "bank" }));

  return money({
    accounts,
    boxes: boxes ?? [],
    claims: claims
      .filter((c) => c.status !== "paid" && costOf(c) > 0)
      .map((c) => ({ id: c.id, who: who(c), vendor: vendor(c), event: (c.events as { title: string } | null)?.title ?? "", cents: costOf(c), approved: c.approved_cents !== null }))
      .sort((a, b) => b.cents - a.cents),
    events: eventsLeft(plannedEvents, today),
    aside: asideLeft(
      asideLines.map((l) => ({ semester: l.semester, categoryId: l.category_id, category: (l.finance_categories as { name: string } | null)?.name ?? "?", label: l.label, cents: l.planned_cents })),
      (key, categoryId) => {
        const s = parseSemesterKey(key);
        return s ? general.filter((x) => x.category_id === categoryId && x.booked_on >= s.from && x.booked_on <= s.to).reduce((t, x) => t + x.amount_cents, 0) : 0;
      }
    ),
    onTheWay: onTheWay(accounts, paid, entries, movements),
  });
}
