// Actual money and planned balance (round 2026-12-14).
//
//   Actual money    what is on the accounts and in the cash boxes now
// − already promised  open claims, what is still planned for events (trip
//                     budgets, pre-approvals, event budgets), money set
//                     aside in the budget, and payments that have been made
//                     but are not on a statement yet
// = planned balance   what MESA can still decide about
//
// Income that is only expected is never counted. Every euro is taken off
// once: a claim uses up its event's plan, and a paid one has left the
// account. Pure (tests/unit/financeMoney.test.ts); lib/financeBalance.ts
// loads the rows.
import { addDays } from "@/lib/month";

export type AccountKey = "bank" | "paypal" | "other";

export const ACCOUNT_LABELS: Record<AccountKey, string> = { bank: "Bank account", paypal: "PayPal", other: "Other account" };

/** A balance somebody read off: noted by hand, or given with an import. */
export interface KnownBalance {
  account: AccountKey;
  cents: number;
  day: string;
  createdAt: string;
  /** The import it came with (null: noted by hand). */
  importId: string | null;
}

/** An imported payment: what it changed on its account (with the fee). */
export interface Movement {
  account: AccountKey;
  cents: number;
  day: string;
  createdAt: string;
  importId: string | null;
}

export interface AccountNow {
  account: AccountKey;
  /** Null: no balance is known yet. */
  cents: number | null;
  known: KnownBalance | null;
  /** Imported payments after that balance. */
  since: { count: number; cents: number };
  /** The last day the app knows about this account. */
  upTo: string | null;
  /** Payments of this account are imported (and not only balances noted). */
  imported: boolean;
}

/** The money on one account: the latest known balance and what was imported after it. */
export function accountNow(account: AccountKey, balances: KnownBalance[], movements: Movement[], importedUpTo: string | null): AccountNow {
  const known =
    balances
      .filter((b) => b.account === account)
      .sort((a, b) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt))
      .at(0) ?? null;
  const after = known
    ? movements.filter(
        (m) =>
          m.account === account &&
          // A noted balance is the one at the end of its day; one of an import is
          // the one after the import's last payment – later files may add to that day.
          (m.day > known.day || (m.day === known.day && known.importId !== null && m.importId !== known.importId && m.createdAt > known.createdAt))
      )
    : [];
  const cents = after.reduce((s, m) => s + m.cents, 0);
  const days = [known?.day, importedUpTo].filter((d): d is string => !!d).sort();
  return { account, cents: known ? known.cents + cents : null, known, since: { count: after.length, cents }, upTo: days.at(-1) ?? null, imported: importedUpTo !== null };
}

export interface OpenClaim {
  id: string;
  who: string;
  vendor: string;
  event: string;
  cents: number;
  /** The amount is approved (otherwise: what the rules suggest). */
  approved: boolean;
}

export interface PlannedEvent {
  id: string;
  title: string;
  day: string;
  tripBudget: number;
  preapproved: number;
  /** Planned spending lines of the event's budget. */
  budget: number;
  /** Spending in the ledger for the event (without payment fees). */
  spent: number;
  /** Claims for the event, open and paid (not rejected). */
  claimed: number;
}

export interface EventLeft extends PlannedEvent {
  planned: number;
  /** The part of the plan that is used up. */
  used: number;
  left: number;
}

/** Days after an event in which its invoices and claims still come in. */
export const EVENT_GRACE_DAYS = 30;

/**
 * What is still planned for each event – until a month after it. Trip
 * budgets and pre-approvals are for claims; the event's budget is for what
 * MESA pays itself, and for claims beyond the trip budget.
 */
export function eventsLeft(events: PlannedEvent[], today: string): EventLeft[] {
  const since = addDays(today, -EVENT_GRACE_DAYS);
  return events
    .filter((e) => e.day >= since)
    .map((e) => {
      const forClaims = e.tripBudget + e.preapproved;
      const beyond = Math.max(e.claimed - forClaims, 0);
      const left = Math.max(forClaims - e.claimed, 0) + Math.max(e.budget - e.spent - beyond, 0);
      const planned = forClaims + e.budget;
      return { ...e, planned, used: planned - left, left };
    })
    .filter((e) => e.planned > 0)
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title));
}

export interface AsideLine {
  semester: string;
  categoryId: string;
  category: string;
  label: string;
  cents: number;
}

export interface AsideLeft {
  semester: string;
  categoryId: string;
  category: string;
  labels: string[];
  planned: number;
  used: number;
  left: number;
}

/** Money set aside per category: the plan less what was spent in that category without an event. */
export function asideLeft(lines: AsideLine[], spent: (semester: string, categoryId: string) => number): AsideLeft[] {
  const out = new Map<string, AsideLeft>();
  for (const l of lines) {
    const key = `${l.semester}:${l.categoryId}`;
    const r = out.get(key) ?? { semester: l.semester, categoryId: l.categoryId, category: l.category, labels: [], planned: 0, used: 0, left: 0 };
    r.planned += l.cents;
    if (l.label) r.labels.push(l.label);
    out.set(key, r);
  }
  return [...out.values()].map((r) => {
    const used = Math.min(spent(r.semester, r.categoryId), r.planned);
    return { ...r, used, left: r.planned - used };
  });
}

export interface PaidClaim {
  id: string;
  claimantId: string;
  who: string;
  vendor: string;
  cents: number;
  paidOn: string;
  account: "bank" | "paypal";
  batchId: string | null;
  /** Its payment was found on a statement. */
  seen: boolean;
}

export interface HandEntry {
  id: string;
  description: string;
  cents: number;
  day: string;
  account: "bank" | "paypal";
}

export interface OnTheWay {
  id: string;
  label: string;
  cents: number;
  day: string;
  account: "bank" | "paypal";
}

/** Transfers need up to three days until they are on the statement. */
const TRANSFER_DAYS = 3;

/**
 * Payments that were made but are not in the actual money yet: claims marked
 * as paid, and spending written into the ledger by hand, after the last day
 * the app knows of the account.
 */
export function onTheWay(accounts: AccountNow[], claims: PaidClaim[], entries: HandEntry[], movements: Movement[]): OnTheWay[] {
  const out: OnTheWay[] = [];
  for (const key of ["bank", "paypal"] as const) {
    const a = accounts.find((x) => x.account === key);
    // No known balance: nothing to take it off.
    if (!a || a.cents === null || !a.upTo) continue;
    const upTo = a.upTo;
    const from = a.imported ? addDays(upTo, -TRANSFER_DAYS) : addDays(upTo, 1);
    // Amounts that left the account, so a payout whose name did not match still counts as seen.
    const left = movements.filter((m) => m.account === key && m.cents < 0).map((m) => ({ cents: -m.cents, day: m.day }));
    const take = (cents: number, paidOn: string) => {
      const i = left.findIndex((m) => m.cents === cents && m.day >= addDays(paidOn, -10));
      if (i < 0) return false;
      left.splice(i, 1);
      return true;
    };
    let pending = claims.filter((c) => c.account === key && !c.seen && c.paidOn >= from);
    // A batch leaves as one transfer per person, or as one collective transfer.
    for (const groupOf of [(c: PaidClaim) => `${c.batchId}:${c.claimantId}`, (c: PaidClaim) => `${c.batchId}`]) {
      const groups = new Map<string, PaidClaim[]>();
      for (const c of pending) if (c.batchId) groups.set(groupOf(c), [...(groups.get(groupOf(c)) ?? []), c]);
      for (const list of groups.values()) {
        if (list.length > 1 && take(list.reduce((s, c) => s + c.cents, 0), list[0].paidOn)) pending = pending.filter((c) => !list.includes(c));
      }
    }
    for (const c of pending) if (!take(c.cents, c.paidOn)) out.push({ id: c.id, label: `Reimbursement of ${c.who} (${c.vendor})`, cents: c.cents, day: c.paidOn, account: key });
    for (const e of entries) if (e.account === key && e.day > upTo) out.push({ id: e.id, label: e.description, cents: e.cents, day: e.day, account: key });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}

export interface Money {
  accounts: AccountNow[];
  boxes: Array<{ name: string; cents: number }>;
  claims: OpenClaim[];
  events: EventLeft[];
  aside: AsideLeft[];
  onTheWay: OnTheWay[];
  sums: { accounts: number; cash: number; claims: number; events: number; aside: number; onTheWay: number };
  /** Accounts and cash boxes together. */
  actual: number;
  promised: number;
  /** actual − promised */
  planned: number;
  /** No bank balance is known: the figures leave the bank out. */
  bankUnknown: boolean;
}

const sum = <T,>(rows: T[], of: (r: T) => number) => rows.reduce((s, r) => s + of(r), 0);

export function money(parts: Pick<Money, "accounts" | "boxes" | "claims" | "events" | "aside" | "onTheWay">): Money {
  const sums = {
    accounts: sum(parts.accounts, (a) => a.cents ?? 0),
    cash: sum(parts.boxes, (b) => b.cents),
    claims: sum(parts.claims, (c) => c.cents),
    events: sum(parts.events, (e) => e.left),
    aside: sum(parts.aside, (a) => a.left),
    onTheWay: sum(parts.onTheWay, (o) => o.cents),
  };
  const actual = sums.accounts + sums.cash;
  const promised = sums.claims + sums.events + sums.aside + sums.onTheWay;
  return { ...parts, sums, actual, promised, planned: actual - promised, bankUnknown: !parts.accounts.some((a) => a.account === "bank" && a.cents !== null) };
}
