import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, formatCents, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { plural } from "@/lib/plural";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui";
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
  const today = berlinDate(new Date(nowMs()).toISOString());
  // Pre-approvals are the Treasurer's to decide (review 2026-12-12).
  const isTreasurer = viewer.roles.includes("treasurer");
  const claimsWith = (status: string) => supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("status", status);

  const [budgetsQ, discussingQ, preapprovalsQ, toCheckQ, noBelegQ, batchesQ, boxesQ] = await Promise.all([
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "discussing"),
    isTreasurer ? supabase.from("preapprovals").select("id", { count: "exact", head: true }).eq("status", "requested") : Promise.resolve({ count: 0 }),
    claimsWith("beleg_received"),
    claimsWith("not_submitted"),
    supabase.from("payout_batches").select("id, month, reimbursements(approved_cents)").eq("status", "open").lt("month", `${today.slice(0, 7)}-01`),
    supabase.from("cash_reports").select("id", { count: "exact", head: true }).not("closed_at", "is", null).is("checked_at", null),
  ]);

  const payouts = (batchesQ.data ?? []).filter((b) => (b.reimbursements ?? []).length > 0);
  const todos = [
    { show: !!budgetsQ.count, now: true, href: "/team/finance/budgets", text: `${plural(budgetsQ.count ?? 0, "event budget")} to review`, sub: "approve, decline or discuss with the OC" },
    { show: !!preapprovalsQ.count, now: true, href: "/team/finance/claims#preapprovals", text: `${plural(preapprovalsQ.count ?? 0, "pre-approval")} to decide`, sub: "before the purchase" },
    { show: !!toCheckQ.count, now: true, href: "/team/finance/claims#to-check", text: `${plural(toCheckQ.count ?? 0, "claim")} to check`, sub: "paper receipt is in" },
    {
      show: payouts.length > 0,
      now: true,
      href: payouts.length === 1 ? `/team/finance/batches/${payouts[0].id}` : "/team/finance/claims#to-pay",
      text: `${plural(payouts.length, "payout batch", "payout batches")} to pay`,
      sub: formatCents(payouts.reduce((s, b) => s + b.reimbursements.reduce((x, r) => x + (r.approved_cents ?? 0), 0), 0)),
    },
    { show: !!boxesQ.count, now: true, href: "/team/finance/cash", text: `${plural(boxesQ.count ?? 0, "cash box", "cash boxes")} to check`, sub: "signed off by the OC" },
    { show: !!discussingQ.count, now: false, href: "/team/finance/budgets#discussing", text: `${plural(discussingQ.count ?? 0, "budget")} under discussion`, sub: "in the event's Chat space" },
    { show: !!noBelegQ.count, now: false, href: "/team/finance/claims#waiting", text: `${plural(noBelegQ.count ?? 0, "claim")} without paper receipt`, sub: "waiting for the member" },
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
