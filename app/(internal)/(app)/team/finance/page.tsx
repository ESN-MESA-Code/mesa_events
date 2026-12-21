import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, BookOpen, Calculator, CheckCircle2, ChevronRight, ClipboardCheck, History, Landmark, MessagesSquare, Plane, Receipt, ShieldCheck, Users, Wallet } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatCents } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { plural } from "@/lib/plural";
import { Badge, Card, CardContent, PageHeader, StatCard } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";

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
  // Pre-approvals are Finance's to decide (review 2026-12-12; the Treasurer is Finance since 2026-12-21).
  const decides = hasRole(viewer.roles, "finance");
  const claimsWith = (status: string) => supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("status", status);

  const [budgetsQ, discussingQ, preapprovalsQ, toCheckQ, noBelegQ, approvedQ, boxesQ, checkedQ] = await Promise.all([
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "discussing"),
    decides ? supabase.from("preapprovals").select("id", { count: "exact", head: true }).eq("status", "requested") : Promise.resolve({ count: 0 }),
    claimsWith("beleg_received"),
    claimsWith("not_submitted"),
    // Approved claims: one transfer per person (round 2026-12-20; no monthly batch).
    supabase.from("reimbursements").select("claimant_id, approved_cents, payout_details(reimbursement_id)").eq("status", "checked"),
    supabase.from("cash_reports").select("id", { count: "exact", head: true }).not("closed_at", "is", null).is("checked_at", null),
    // Big events' budgets Finance checked, for a second look (round 2026-12-20).
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "checked"),
  ]);
  const approved = approvedQ.data ?? [];
  const transfers = new Set(approved.filter((c) => c.payout_details).map((c) => c.claimant_id));
  const noDetails = new Set(approved.filter((c) => !c.payout_details).map((c) => c.claimant_id));
  const toTransfer = approved.filter((c) => c.payout_details).reduce((s, c) => s + (c.approved_cents ?? 0), 0);

  const todos = [
    { show: !!budgetsQ.count, now: true, icon: Calculator, action: "Review", href: "/team/finance/budgets", text: `${plural(budgetsQ.count ?? 0, "event budget")} to review`, sub: "approve, decline or discuss with the OC" },
    { show: !!preapprovalsQ.count, now: true, icon: ShieldCheck, action: "Decide", href: "/team/finance/claims#preapprovals", text: `${plural(preapprovalsQ.count ?? 0, "pre-approval")} to decide`, sub: "before the purchase" },
    { show: !!checkedQ.count, icon: Plane, action: "Open", now: hasRole(viewer.roles, "finance") || viewer.roles.includes("board"), href: "/team/finance/budgets#for-approval", text: `${plural(checkedQ.count ?? 0, "trip budget")} to approve`, sub: "checked by Finance – someone else approves" },
    { show: !!toCheckQ.count, now: true, icon: ClipboardCheck, action: "Check", href: "/team/finance/claims?step=check", text: `${plural(toCheckQ.count ?? 0, "claim")} to check`, sub: "the paper receipt is in" },
    { show: transfers.size > 0, now: true, icon: Banknote, action: "Pay", href: "/team/finance/claims?step=pay", text: `${plural(transfers.size, "transfer")} to make`, sub: `${formatCents(toTransfer)} to send` },
    { show: noDetails.size > 0, now: false, icon: Landmark, action: "", href: "/team/finance/claims?step=pay", text: `${plural(noDetails.size, "person", "people")} without bank details`, sub: "approved, waiting for where to send it" },
    { show: !!boxesQ.count, now: true, icon: Wallet, action: "Check", href: "/team/finance/cash", text: `${plural(boxesQ.count ?? 0, "cash box", "cash boxes")} to check`, sub: "signed off by the OC" },
    { show: !!discussingQ.count, now: false, icon: MessagesSquare, action: "", href: "/team/finance/budgets#discussing", text: `${plural(discussingQ.count ?? 0, "budget")} under discussion`, sub: "in the event's Chat space" },
    { show: !!noBelegQ.count, now: false, icon: Receipt, action: "", href: "/team/finance/claims?step=check", text: `${plural(noBelegQ.count ?? 0, "claim")} without paper receipt`, sub: "waiting for the member" },
  ].filter((x) => x.show);
  const now = todos.filter((x) => x.now);
  const others = todos.filter((x) => !x.now);

  return (
    <>
      <PageHeader title="Finance" description="Budgets, reimbursements and cash boxes – what waits for you.">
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
      {/* Two columns (round 2026-12-20): what Finance does now, at the left;
          what waits on others and the shortcuts at the right. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card data-testid="finance-todo" className="overflow-hidden">
          <div className="flex items-baseline gap-2 px-5 pb-3 pt-4">
            <h2 className="text-base font-semibold text-gray-900">Needs you now</h2>
            {now.length > 0 && <span className="text-sm tabular-nums text-gray-500">{now.length}</span>}
          </div>
          {now.length ? (
            <ul className="divide-y divide-gray-100 border-t border-gray-100">
              {now.map((x) => (
                <li key={x.text}>
                  <Link href={x.href} className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-esn/10 text-esn">
                      <x.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900">{x.text}</span>
                      <span className="block text-xs text-gray-500">{x.sub}</span>
                    </span>
                    <span className="hidden rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 group-hover:border-esn/40 group-hover:text-esn sm:inline">{x.action}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 sm:hidden" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <CardContent className="border-t border-gray-100">
              <p className="flex items-center gap-2 pt-4 text-sm text-emerald-800">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Nothing waits for you.
              </p>
            </CardContent>
          )}
        </Card>

        <div className="space-y-6">
          {others.length > 0 && (
            <Card className="overflow-hidden" data-testid="finance-waiting">
              <div className="px-5 pb-3 pt-4">
                <h2 className="text-base font-semibold text-gray-900">Waiting on others</h2>
                <p className="text-xs text-gray-500">Nothing to do yet – just so you know.</p>
              </div>
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {others.map((x) => (
                  <li key={x.text}>
                    <Link href={x.href} className="flex items-center gap-3 px-5 py-2.5 hover:bg-gray-50">
                      <x.icon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-gray-700">{x.text}</span>
                        <span className="block text-xs text-gray-500">{x.sub}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="overflow-hidden">
            <h2 className="px-5 pb-2 pt-4 text-base font-semibold text-gray-900">Shortcuts</h2>
            <ul className="pb-2 text-sm">
              {[
                { href: "/team/finance/claims?step=done", label: "Paid and rejected claims", icon: History },
                { href: "/team/finance/policies", label: "Reimbursement rules", icon: BookOpen },
                { href: "/team/shared?tab=attendance", label: "Attendance per event", icon: Users },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex items-center gap-3 px-5 py-2 text-gray-700 hover:bg-gray-50 hover:text-esn">
                    <l.icon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
