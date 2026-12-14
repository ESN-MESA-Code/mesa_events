// Matching imported PayPal and bank payments (round 2026-11-11, the bank
// 2026-12-14), in this order:
// 1. money that only moved: PayPal's own bookkeeping (withdrawals to the
//    bank, holds …), and on the statement what came from PayPal → ignored;
//    cash paid in or taken out, and what PayPal collected → suggested;
// 2. the payout of a claim (its claimant's name and its amount) → ignored:
//    a paid claim is spending already;
// 3. a payment link's reference in the note → booked to the link's event
//    and category straight away;
// 4. a pretix order code (pretix's PayPal payments name the order) of a
//    linked event → booked as that event's ticket revenue;
// 5. otherwise a suggestion for Finance's "To label" queue: to set it aside
//    because the ledger has it already, or where to book it – a link with
//    the same amount around its event's day, the bank's own charges, or the
//    category this payer's earlier payments were booked in.
// Pure (tests/unit/payments.test.ts, tests/unit/bank.test.ts).
import { findReferences } from "./links";
import { isTransfer } from "./paypal";
import { nameWords } from "./bank";
import { plural } from "@/lib/plural";

export type PaymentSource = "paypal" | "bank";

export interface MatchPayment {
  source?: PaymentSource;
  name?: string;
  gross: number;
  /** "2026-11-11" */
  day: string;
  type: string;
  subject: string;
  note: string;
  invoice: string;
  email: string;
}

export interface MatchLink {
  id: string;
  reference: string;
  title: string;
  amount: number | null;
  categoryId: string;
  eventId: string | null;
  internalEventId: string | null;
  /** The day of its event or office hour (null: a link of its own, e.g. merch). */
  day: string | null;
  active: boolean;
}

export interface MatchOrder {
  code: string;
  slug: string;
  total: number;
  eventId: string | null;
  eventTitle: string | null;
  /** Its ticket money is in the ledger already ("Book the rest" on the import page). */
  booked?: boolean;
}

/**
 * A payout: a claim that is paid, or checked and waiting for it – or all
 * claims of one person in a batch, which leave the account as one transfer.
 */
export interface MatchClaim {
  ids: string[];
  name: string;
  email: string;
  /** "Rewe", or "3 claims". */
  what: string;
  cents: number;
  /** The day it was marked paid (null: not yet). */
  paidOn: string | null;
  method: PaymentSource;
}

/** A whole payout batch, for banks that show a collective transfer as one sum. */
export interface MatchBatch {
  source: PaymentSource;
  cents: number;
  paidOn: string;
  claims: number;
}

/** A line Finance wrote into the ledger by hand, or booked from pretix. */
export interface MatchEntry {
  id: string;
  source: PaymentSource;
  /** Income > 0, spending < 0. */
  cents: number;
  day: string;
  description: string;
}

export type Match =
  | { kind: "transfer"; reason: string }
  | { kind: "claim"; claimId: string; reason: string }
  /** Probably not new income or spending: Finance confirms with "Set aside". */
  | { kind: "aside"; reason: string; hint: string }
  | { kind: "reference"; link: MatchLink }
  | { kind: "pretix"; order: MatchOrder & { eventId: string } }
  | { kind: "suggestion"; linkId: string | null; categoryId: string | null; eventId: string | null; internalEventId: string | null; reason: string }
  | { kind: "none" };

export interface MatchContext {
  links: MatchLink[];
  orders: MatchOrder[];
  /** Category of earlier booked payments per payer email (lower case), most used first. */
  history: Map<string, string>;
  /** The "Event revenue" category, for pretix orders. */
  ticketCategoryId: string | null;
  /** The same per payer name (nameKey) – a bank statement has no email addresses. */
  nameHistory?: Map<string, string>;
  /** Category IDs by "income:Donations". */
  categories?: Map<string, string>;
  /** Each payout and ledger line counts for one payment: matched ones are taken out. */
  claims?: MatchClaim[];
  batches?: MatchBatch[];
  entries?: MatchEntry[];
}

/** A payer's name as a key: its words in order of the alphabet. */
export const nameKey = (name: string) => nameWords(name).sort().join(" ");

/** "Müller, Anna" is "Anna Maria Mueller": every word of the shorter name is in the longer one (two at least). */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [nameWords(a), nameWords(b)].sort((p, q) => p.length - q.length);
  return x.length >= 2 && x.every((w) => y.includes(w));
}

const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const germanDay = (iso: string) => iso.split("-").reverse().join(".");

/** Money that moved between MESA's own accounts and cash boxes, as a bank statement shows it. */
function bankTransfer(p: MatchPayment): Match | null {
  if (/pay\s?pal/i.test(p.name ?? "")) {
    if (p.gross > 0) return { kind: "transfer", reason: "Transfer from the PayPal account" };
    return { kind: "aside", reason: "Collected by PayPal", hint: "PayPal collected this – the purchase itself is in the PayPal import" };
  }
  if (/bargeld|geldautomat|bareinzahlung|barauszahlung|\bga nr/i.test(p.type))
    return { kind: "aside", reason: p.gross > 0 ? "Cash paid into the account" : "Cash taken out", hint: p.gross > 0 ? "Cash paid in – the takings are booked with the cash boxes" : "Cash taken out, e.g. for a cash box" };
  return null;
}

/** The claim (or payout batch) this outgoing payment paid. */
function claimOf(p: MatchPayment, ctx: MatchContext): Match | null {
  if (p.gross >= 0) return null;
  const source = p.source ?? "paypal";
  const cents = -p.gross;
  const near = (day: string) => {
    const d = diffDays(day, p.day);
    // Often paid first and ticked off in the app some days later.
    return d >= -10 && d <= 14;
  };
  const same = (c: MatchClaim) => c.cents === cents && c.method === source && (sameName(c.name, p.name ?? "") || (!!p.email && c.email.toLowerCase() === p.email.toLowerCase()));
  const claims = ctx.claims ?? [];
  const c = claims.find((x) => x.paidOn !== null && near(x.paidOn) && same(x));
  if (c) {
    // Paid once: neither these claims nor a sum with one of them matches again.
    ctx.claims = claims.filter((x) => !x.ids.some((id) => c.ids.includes(id)));
    return { kind: "claim", claimId: c.ids[0], reason: `Reimbursement of ${c.name} (${c.what})` };
  }
  const due = claims.find((c) => c.paidOn === null && same(c));
  if (due) return { kind: "aside", reason: `Reimbursement of ${due.name} (${due.what})`, hint: `Looks like the reimbursement of ${due.name} (${due.what}) – mark ${due.ids.length > 1 ? "those claims" : "that claim"} as paid too` };
  const batch = (ctx.batches ?? []).find((b) => b.source === source && b.claims > 1 && b.cents === cents && near(b.paidOn));
  if (batch) return { kind: "aside", reason: `Payout of ${plural(batch.claims, "claim")}`, hint: `Same amount as the payout of ${plural(batch.claims, "claim")} marked paid on ${germanDay(batch.paidOn)}` };
  // Another name on the account, but the sum and the days fit.
  const alike = claims.find((c) => c.paidOn !== null && near(c.paidOn) && c.cents === cents && c.method === source);
  if (alike) return { kind: "aside", reason: `Reimbursement of ${alike.name} (${alike.what})`, hint: `Same amount as the reimbursement of ${alike.name} (${alike.what}), paid on ${germanDay(alike.paidOn!)}` };
  return null;
}

/** What the bank itself books, and words that say what a payment is for. */
const KEYWORDS: Array<{ dir: "income" | "expense"; category: string; test: RegExp; reason: string }> = [
  { dir: "income", category: "Interest", test: /\b(guthaben)?zins(en)?\b/i, reason: "Interest from the bank" },
  { dir: "expense", category: "Bank and payment fees", test: /entgelt|geb(ü|ue)hr|abschluss|kontof(ü|ue)hrung/i, reason: "Charges of the bank" },
  { dir: "income", category: "Membership fees", test: /mitgliedsbeitrag|mitgliedschaft|membership fee/i, reason: "The purpose names a membership fee" },
  { dir: "income", category: "Donations", test: /\b(geld)?spende\b|donation/i, reason: "The purpose names a donation" },
];

/** How the import treats one payment. */
export function matchPayment(p: MatchPayment, ctx: MatchContext): Match {
  const bank = p.source === "bank";
  if (!bank && isTransfer(p.type)) return { kind: "transfer", reason: `PayPal: ${p.type}` };
  const moved = (bank ? bankTransfer(p) : null) ?? claimOf(p, ctx);
  if (moved) return moved;
  const texts = [p.subject, p.note, p.invoice];
  const byRef = new Map(ctx.links.map((l) => [l.reference, l]));
  const refs = findReferences(texts, new Set(byRef.keys()));
  if (refs.length === 1 && p.gross > 0) return { kind: "reference", link: byRef.get(refs[0])! };
  if (refs.length) {
    const l = byRef.get(refs[0])!;
    return {
      kind: "suggestion",
      linkId: p.gross > 0 ? l.id : null,
      categoryId: p.gross > 0 ? l.categoryId : null,
      eventId: l.eventId,
      internalEventId: l.internalEventId,
      reason: p.gross < 0 ? `Money back? The note names ${refs.join(", ")} (${l.title})` : `The note names several references: ${refs.join(", ")}`,
    };
  }

  const order = findOrder(p, texts, ctx.orders);
  if (order?.booked && p.gross > 0) return { kind: "aside", reason: `Ticket ${order.code} is in the ledger already`, hint: `pretix order ${order.code}${order.eventTitle ? ` (${order.eventTitle})` : ""} is in the ledger already` };
  if (order && p.gross > 0 && order.eventId && ctx.ticketCategoryId) return { kind: "pretix", order: order as MatchOrder & { eventId: string } };
  if (order)
    return {
      kind: "suggestion",
      linkId: null,
      categoryId: p.gross > 0 ? ctx.ticketCategoryId : null,
      eventId: order.eventId,
      internalEventId: null,
      reason: order.eventId ? `Refund of pretix order ${order.code} (${order.eventTitle})?` : `pretix order ${order.code} of “${order.slug}” – no event is linked to that pretix page yet`,
    };

  // Written into the ledger by hand before the import: booking it again would count it twice.
  const entries = ctx.entries ?? [];
  const known = entries.findIndex((e) => e.source === (p.source ?? "paypal") && e.cents === p.gross && Math.abs(diffDays(e.day, p.day)) <= 10);
  if (known >= 0) {
    const [e] = entries.splice(known, 1);
    return { kind: "aside", reason: `Already in the ledger: ${e.description}`, hint: `The ledger has the same amount already: “${e.description}” on ${germanDay(e.day)}` };
  }

  // The links are PayPal's: a bank transfer of the same amount is a coincidence.
  if (p.gross > 0 && !bank) {
    const candidates = ctx.links
      .filter((l) => l.active && l.amount === p.gross)
      .map((l) => ({ l, d: l.day ? diffDays(l.day, p.day) : null }))
      // Paid up to a week before its event or three days after; links of their own any time.
      .filter(({ d }) => d === null || (d >= -7 && d <= 3))
      .sort((a, b) => (a.d === null ? 99 : Math.abs(a.d)) - (b.d === null ? 99 : Math.abs(b.d)));
    if (candidates.length) {
      const { l } = candidates[0];
      const others = candidates.length - 1;
      return {
        kind: "suggestion",
        linkId: l.id,
        categoryId: l.categoryId,
        eventId: l.eventId,
        internalEventId: l.internalEventId,
        reason: `No reference – same amount as ${l.reference} (${l.title})${others ? ` and ${plural(others, "more link")}` : ""}`,
      };
    }
  }

  if (bank) {
    const dir = p.gross > 0 ? "income" : "expense";
    // The bank's own charges say so in their type; a purchase may name a "Gebühr" in its purpose.
    const word = KEYWORDS.find((k) => k.dir === dir && k.test.test(dir === "expense" ? p.type : `${p.type} ${p.subject}`));
    const categoryId = word && ctx.categories?.get(`${dir}:${word.category}`);
    if (word && categoryId) return { kind: "suggestion", linkId: null, categoryId, eventId: null, internalEventId: null, reason: word.reason };
  }

  // Their earlier payments, in the same direction (a refund is not what the payer paid for).
  const earlier = p.email ? ctx.history.get(p.email.toLowerCase()) : bank && nameKey(p.name ?? "") ? ctx.nameHistory?.get(`${p.gross > 0 ? "in" : "out"}:${nameKey(p.name ?? "")}`) : undefined;
  if (earlier) return { kind: "suggestion", linkId: null, categoryId: earlier, eventId: null, internalEventId: null, reason: "Booked like this payer's earlier payments" };
  return { kind: "none" };
}

/** A pretix order the payment names (its code in the texts), preferring one of the same amount. */
function findOrder(p: MatchPayment, texts: string[], orders: MatchOrder[]): MatchOrder | null {
  if (!orders.length) return null;
  const text = texts.join(" ").toUpperCase();
  const tokens = new Set(text.match(/[A-Z0-9]{4,30}/g) ?? []);
  // pretix writes e.g. "esn-mesa-kayaking26-ABC12": the code is the last part.
  for (const m of text.matchAll(/-([A-Z0-9]{4,30})(?![A-Z0-9])/g)) tokens.add(m[1]);
  const hits = orders.filter((o) => tokens.has(o.code.toUpperCase()));
  if (!hits.length) return null;
  return hits.find((o) => o.total === Math.abs(p.gross)) ?? (hits.length === 1 ? hits[0] : null);
}

/** The most used category per payer email from earlier bookings. */
export function historyOf(rows: Array<{ email: string; categoryId: string }>): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.email) continue;
    const key = r.email.toLowerCase();
    const m = counts.get(key) ?? new Map<string, number>();
    m.set(r.categoryId, (m.get(r.categoryId) ?? 0) + 1);
    counts.set(key, m);
  }
  const out = new Map<string, string>();
  for (const [email, m] of counts) out.set(email, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  return out;
}
