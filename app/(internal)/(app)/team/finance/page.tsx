import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, Calculator, CheckCircle2, ChevronRight, ClipboardCheck, Wallet } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatCents } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { plural } from "@/lib/plural";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, StatCard } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finance" };

// Finance's to-do list (round 2026-12-19). The Finance position asked for
// the app to say what is waiting – budgets to approve, claims to check,
// payouts, cash boxes – and nothing more: no ledger, totals or forecasts
// (the money is kept in MESA's own accounting). Who came to which event
// is on the Team dashboard (attendance), which every position can open.
export default async function FinanceOverview() {
  const viewer = await requirePageRole(["finance"], { boardMayRead: true, page: "Finance" });
  const canAct = hasRole(viewer.roles, "finance");
  const supabase = await createSessionClient();
  // Pre-approvals are the Treasurer's to decide (review 2026-12-12).
  const isTreasurer = viewer.roles.includes("treasurer");
  const claimsWith = (status: string) => supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("status", status);

  const [budgetsQ, discussingQ, preapprovalsQ, toCheckQ, noBelegQ, approvedQ, boxesQ, checkedQ] = await Promise.all([
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "discussing"),
    isTreasurer ? supabase.from("preapprovals").select("id", { count: "exact", head: true }).eq("status", "requested") : Promise.resolve({ count: 0 }),
    claimsWith("beleg_received"),
    claimsWith("not_submitted"),
    // Approved claims: one transfer per person (round 2026-12-20; no monthly batch).
    supabase.from("reimbursements").select("claimant_id, approved_cents, payout_details(reimbursement_id)").eq("status", "checked"),
    supabase.from("cash_reports").select("id", { count: "exact", head: true }).not("closed_at", "is", null).is("checked_at", null),
    // Big events' budgets Finance checked, for the Treasurer (round 2026-12-20).
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "checked"),
  ]);
  const approved = approvedQ.data ?? [];
  const transfers = new Set(approved.filter((c) => c.payout_details).map((c) => c.claimant_id));
  const noDetails = new Set(approved.filter((c) => !c.payout_details).map((c) => c.claimant_id));
  const toTransfer = approved.filter((c) => c.payout_details).reduce((s, c) => s + (c.approved_cents ?? 0), 0);

  const todos = [
    { show: !!budgetsQ.count, now: true, href: "/team/finance/budgets", text: `${plural(budgetsQ.count ?? 0, "event budget")} to review`, sub: "approve, decline or discuss with the OC" },
    { show: !!preapprovalsQ.count, now: true, href: "/team/finance/claims#preapprovals", text: `${plural(preapprovalsQ.count ?? 0, "pre-approval")} to decide`, sub: "before the purchase" },
    { show: !!checkedQ.count, now: viewer.roles.includes("treasurer") || viewer.roles.includes("board"), href: "/team/finance/budgets#for-treasurer", text: `${plural(checkedQ.count ?? 0, "trip budget")} for the Treasurer`, sub: "checked by Finance – the Treasurer approves" },
    { show: !!toCheckQ.count, now: true, href: "/team/finance/claims?step=check", text: `${plural(toCheckQ.count ?? 0, "claim")} to check`, sub: "the paper receipt is in" },
    { show: transfers.size > 0, now: true, href: "/team/finance/claims?step=pay", text: `${plural(transfers.size, "transfer")} to make`, sub: `${formatCents(toTransfer)} to send` },
    { show: noDetails.size > 0, now: false, href: "/team/finance/claims?step=pay", text: `${plural(noDetails.size, "person", "people")} without bank details`, sub: "approved, waiting for where to send it" },
    { show: !!boxesQ.count, now: true, href: "/team/finance/cash", text: `${plural(boxesQ.count ?? 0, "cash box", "cash boxes")} to check`, sub: "signed off by the OC" },
    { show: !!discussingQ.count, now: false, href: "/team/finance/budgets#discussing", text: `${plural(discussingQ.count ?? 0, "budget")} under discussion`, sub: "in the event's Chat space" },
    { show: !!noBelegQ.count, now: false, href: "/team/finance/claims?step=check", text: `${plural(noBelegQ.count ?? 0, "claim")} without paper receipt`, sub: "waiting for the member" },
  ].filter((x) => x.show);

  return (
    <>
      <PageHeader title="Finance" description="What waits for you. Attendance numbers per event are on the Team dashboard.">
        {!canAct && (
          <Badge className="self-center" data-testid="read-only">
            Read-only (Board)
          </Badge>
        )}
      </PageHeader>
      <FinanceTabs current="overview" />
      {/* The four things Finance does, as figures (product redesign 2026-12-20). */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="finance-stats">
        <StatCard label="Budgets to review" value={String(budgetsQ.count ?? 0)} icon={Calculator} tone="blue" href="/team/finance/budgets" />
        <StatCard label="Claims to check" value={String(toCheckQ.count ?? 0)} icon={ClipboardCheck} tone="orange" href="/team/finance/claims?step=check" />
        <StatCard label="Transfers to make" value={String(transfers.size)} hint={transfers.size ? formatCents(toTransfer) : undefined} icon={Banknote} tone="green" href="/team/finance/claims?step=pay" />
        <StatCard label="Cash boxes to check" value={String(boxesQ.count ?? 0)} icon={Wallet} tone="magenta" href="/team/finance/cash" />
      </div>
      <Card data-testid="finance-todo" className="max-w-2xl">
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
      <p className="mt-4 text-sm text-gray-600">
        <Link href="/team/shared?tab=attendance" className="text-esn hover:underline">
          Attendance per event →
        </Link>
      </p>
    </>
  );
}
