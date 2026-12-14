import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, berlinInputToIso, formatCents, formatDate, nowMs } from "@/lib/dates";
import { addDays } from "@/lib/month";
import { hasRole } from "@/lib/roles";
import { parseSemesterKey, semesterFor } from "@/lib/internal";
import { totals, type CashRow, type ClaimRow, type LedgerRow } from "@/lib/finance";
import { loadMoney } from "@/lib/financeBalance";
import { monthly, monthsOf, type Line } from "@/lib/financeReport";
import { plural } from "@/lib/plural";
import { allRows } from "@/lib/supabase/allRows";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { MoneySum } from "@/components/finance/MoneySum";
import { SemesterNav } from "@/components/finance/SemesterNav";
import { MonthlyBars } from "@/components/finance/Charts";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finance" };

/** Days after which an account's last import is too old to trust its balance. */
const STALE_DAYS = 21;

// Finance's overview (round 2026-12-14): the money MESA has, what is
// promised already and what that leaves; what waits; and one semester's
// income and spending. Everything else is on the page it belongs to.
export default async function FinanceOverview({ searchParams }: { searchParams: Promise<{ semester?: string }> }) {
  const viewer = await requirePageRole(["finance"], { executiveMayRead: true, page: "Finance" });
  const canAct = hasRole(viewer.roles, "finance");
  const supabase = await createSessionClient();
  const today = berlinDate(new Date(nowMs()).toISOString());
  const semester = parseSemesterKey((await searchParams).semester) ?? semesterFor(today);
  const fromIso = berlinInputToIso(`${semester.from}T00:00`);
  const toIso = berlinInputToIso(`${addDays(semester.to, 1)}T00:00`);
  // Pre-approvals are the Treasurer's to decide (review 2026-12-12): first on their overview.
  const isTreasurer = viewer.roles.includes("treasurer");
  const claimsWith = (status: string) => supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("status", status);

  const [money, entries, claimsQ, paidQ, boxesQ, bookedBoxesQ, openPaymentsQ, suggestedQ, belegQ, toCheckQ, noBelegQ, preapprovalsQ, batchesQ] = await Promise.all([
    loadMoney(supabase, today),
    allRows((a, b) => supabase.from("finance_entries").select("direction, amount_cents, booked_on, category_id, event_id").gte("booked_on", semester.from).lte("booked_on", semester.to).order("id").range(a, b)),
    allRows((a, b) => supabase.from("reimbursements").select("event_id, status, suggested_cents, approved_cents, events!inner(starts_at)").gte("events.starts_at", fromIso).lt("events.starts_at", toIso).order("id").range(a, b)),
    allRows((a, b) => supabase.from("reimbursements").select("approved_cents, paid_at").eq("status", "paid").gte("paid_at", fromIso).lt("paid_at", toIso).order("id").range(a, b)),
    supabase.from("cash_reports").select("id, opening_cents, closing_cents").not("closed_at", "is", null),
    supabase.from("finance_entries").select("cash_report_id").not("cash_report_id", "is", null),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "open").or("suggested_category_id.not.is.null,suggested_ignore.neq."),
    supabase.from("finance_entries").select("id", { count: "exact", head: true }).eq("direction", "expense").eq("beleg_received", false).gte("booked_on", semester.from).lte("booked_on", semester.to),
    claimsWith("beleg_received"),
    claimsWith("not_submitted"),
    isTreasurer ? supabase.from("preapprovals").select("id", { count: "exact", head: true }).eq("status", "requested") : { count: 0 },
    supabase.from("payout_batches").select("id, month, reimbursements(approved_cents)").eq("status", "open").lt("month", `${today.slice(0, 7)}-01`),
  ]);

  // ── The semester ──
  const ledger: LedgerRow[] = entries.map((e) => ({ direction: e.direction as LedgerRow["direction"], amount_cents: e.amount_cents, category: "", event_id: e.event_id, booked_on: e.booked_on }));
  const claims: ClaimRow[] = claimsQ.map((c) => ({ event_id: c.event_id, status: c.status, suggested_cents: c.suggested_cents, approved_cents: c.approved_cents }));
  const t = totals(ledger, claims, []);
  const lines: Line[] = [
    ...entries.map((e) => ({ direction: e.direction as Line["direction"], amount_cents: e.amount_cents, booked_on: e.booked_on, category_id: e.category_id })),
    // Reimbursements in the month they were paid.
    ...paidQ.map((r) => ({ direction: "expense" as const, amount_cents: r.approved_cents ?? 0, booked_on: berlinDate(r.paid_at!), category_id: "reimbursements" })),
  ];
  const points = monthly(lines, monthsOf(semester.from, semester.to)).filter((p) => p.month <= today.slice(0, 7) || p.income || p.expenses);
  const spending = t.expenses + t.reimbursementsPaid + t.reimbursementsDue;

  // ── What waits ──
  const booked = new Set((bookedBoxesQ.data ?? []).map((b) => b.cash_report_id));
  const boxes: CashRow[] = (boxesQ.data ?? []).map((b) => ({ event_id: null, internal_event_id: null, opening_cents: b.opening_cents, closing_cents: b.closing_cents, closed: true, booked: booked.has(b.id) }));
  const boxesToBook = boxes.filter((c) => !c.booked && (c.closing_cents ?? 0) > (c.opening_cents ?? 0)).length;
  const openPayments = openPaymentsQ.count ?? 0;
  const suggested = suggestedQ.count ?? 0;
  const payouts = (batchesQ.data ?? []).filter((b) => (b.reimbursements ?? []).length > 0);
  const stale = (["bank", "paypal"] as const).map((key) => {
    const a = money.accounts.find((x) => x.account === key);
    const name = key === "bank" ? "Bank statement" : "PayPal";
    return { key, show: !a?.upTo || a.upTo < addDays(today, -STALE_DAYS), text: a?.upTo ? `${name}: known until ${formatDate(a.upTo)}` : `${name}: nothing imported yet` };
  });
  const todos = [
    { show: !!preapprovalsQ.count, now: true, href: "/team/finance/claims#preapprovals", text: `${plural(preapprovalsQ.count ?? 0, "pre-approval")} to decide`, sub: "before the purchase" },
    { show: openPayments > 0, now: true, href: "/team/finance/inbox", text: `${plural(openPayments, "payment")} to label`, sub: suggested ? `${suggested} with a suggestion` : "pick a category" },
    { show: !!toCheckQ.count, now: true, href: "/team/finance/claims#to-check", text: `${plural(toCheckQ.count ?? 0, "claim")} to check`, sub: "paper receipt is in" },
    { show: payouts.length > 0, now: true, href: payouts.length === 1 ? `/team/finance/batches/${payouts[0].id}` : "/team/finance/claims#to-pay", text: `${plural(payouts.length, "payout batch", "payout batches")} to pay`, sub: formatCents(payouts.reduce((s, b) => s + b.reimbursements.reduce((x, r) => x + (r.approved_cents ?? 0), 0), 0)) },
    ...stale.map((s) => ({ show: s.show, now: false, href: `/team/finance/import?from=${s.key}`, text: s.text, sub: "import the latest" })),
    { show: boxesToBook > 0, now: false, href: "/team/finance/cash", text: `${plural(boxesToBook, "cash box", "cash boxes")} to book`, sub: "takings not in the ledger" },
    { show: !!belegQ.count, now: false, href: "/team/finance/ledger?beleg=missing", text: `${plural(belegQ.count ?? 0, "booking")} without receipt`, sub: "file the invoice" },
    { show: !!noBelegQ.count, now: false, href: "/team/finance/claims#waiting", text: `${plural(noBelegQ.count ?? 0, "claim")} without paper receipt`, sub: "waiting for the member" },
  ].filter((x) => x.show);

  return (
    <>
      <PageHeader title="Finance" description="What MESA has, what is promised already, and what waits for you.">
        {!canAct && <Badge className="self-center" data-testid="read-only">Read-only (executive)</Badge>}
      </PageHeader>
      <FinanceTabs current="overview" />
      <div className="space-y-6">
        <MoneySum m={money} more />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card data-testid="finance-todo">
            <CardHeader>
              <CardTitle>To do</CardTitle>
            </CardHeader>
            {todos.length ? (
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {todos.map((x) => (
                  <li key={x.text}>
                    <Link href={x.href} className="flex items-center gap-3 px-5 py-2.5 hover:bg-gray-50">
                      <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", x.now ? "bg-esn-orange" : "bg-gray-300")} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm", x.now ? "font-medium text-gray-900" : "text-gray-700")}>{x.text}</span>
                        <span className="block text-xs text-gray-500">{x.sub}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <CardContent>
                <p className="flex items-center gap-2 text-sm text-emerald-800">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Nothing waits.
                </p>
              </CardContent>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Income and spending</CardTitle>
              <SemesterNav semester={semester} path="/team/finance" />
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-3" data-testid="overview-figures">
                {(
                  [
                    ["Income", t.income, "text-gray-900", `/team/finance/ledger?semester=${semester.key}&direction=income`],
                    ["Spending with claims", spending, "text-gray-900", `/team/finance/ledger?semester=${semester.key}&direction=expense`],
                    ["Result", t.net, t.net < 0 ? "text-red-700" : "text-emerald-700", `/team/finance/budget?semester=${semester.key}`],
                  ] as const
                ).map(([label, cents, tone, href]) => (
                  <div key={label} className="flex items-baseline justify-between gap-2 sm:block">
                    <dt className="text-xs text-gray-500">{label}</dt>
                    <dd>
                      <Link href={href} className={cn("text-lg font-semibold tabular-nums hover:underline", tone)}>
                        {formatCents(cents)}
                      </Link>
                    </dd>
                  </div>
                ))}
              </dl>
              {lines.length ? <MonthlyBars points={points} /> : <EmptyState>Nothing booked in {semester.name} yet.</EmptyState>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
