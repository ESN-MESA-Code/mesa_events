import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatCents, formatDate, formatDateTime, monthLabel } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { Badge, Card, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { FoldCard } from "@/components/Fold";
import { plural } from "@/lib/plural";
import { Claims, type ClaimRow } from "../ClaimsTable";
import { findRule, ruleText, type ClaimRole, type ExpenseKind, type Rule } from "@/lib/reimbursement";
import { PreapprovalDecision } from "../FinanceClient";

export const metadata: Metadata = { title: "Claims and payouts" };

// Reimbursements: pre-approvals while some wait for the Treasurer, the
// claims (Beleg, check, payout) and the monthly payout batches. Trip
// budgets are part of the planned balance (../planned).
export default async function FinancePage() {
  // Executives oversee Finance read-only (no bank details, no actions).
  const viewer = await requirePageRole(["finance"], { boardMayRead: true, page: "Finance" });
  const isTreasurer = viewer.roles.includes("treasurer");
  const canAct = hasRole(viewer.roles, "finance");
  const supabase = await createSessionClient();

  const [{ data: claims }, { data: batches }, { data: preapprovals }, { data: rules }] = await Promise.all([
    supabase
      .from("reimbursements")
      .select(
        "id, status, suggested_cents, approved_cents, flags, claimant_role, category, policy_version, payout_method, early_payout, batch_id, created_at, profiles:claimant_id(full_name), events(id, title, type, starts_at), receipts(expense_kind, description, vendor, amount_cents, purchased_on, beleg_received_at, beleg_received_by)"
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("payout_batches").select("id, month, status, paid_at, reimbursements(approved_cents)").order("month", { ascending: false }).limit(12),
    supabase.from("preapprovals").select("id, description, estimated_cents, status, created_at, profiles:requester_id(full_name), events(title)").eq("status", "requested").order("created_at"),
    // The rules of every version, so a capped claim can say why (usability review #22).
    supabase.from("reimbursement_rules").select("event_type, expense_kind, oc_rate_bp, helper_rate_bp, oc_cap_cents, helper_cap_cents, per_day, reimbursement_policies(version)"),
  ]);
  const rulesOf = (version: number) => (rules ?? []).filter((x) => (x.reimbursement_policies as { version: number } | null)?.version === version) as unknown as Rule[];

  const rows: ClaimRow[] = (claims ?? []).map((c) => {
    const r = c.receipts as unknown as { expense_kind: string; description: string; vendor: string; amount_cents: number; purchased_on: string; beleg_received_at: string | null; beleg_received_by: string | null };
    // Null for an expense outside any event (round 2026-12-20).
    const e = c.events as unknown as { id: string; title: string; type: string; starts_at: string } | null;
    return {
      id: c.id,
      status: c.status,
      claimant: (c.profiles as { full_name: string } | null)?.full_name ?? "?",
      role: c.claimant_role,
      event: e?.title ?? "",
      eventId: e?.id ?? "",
      eventDate: e ? formatDate(e.starts_at) : "",
      kind: r?.expense_kind ?? "",
      note: !e ? (r?.description ?? "") : "",
      vendor: r?.vendor ?? "",
      amount: r?.amount_cents ?? 0,
      suggested: c.suggested_cents,
      approved: c.approved_cents,
      flags: c.flags,
      rule: (() => {
        const rule = e && r && c.policy_version !== null && c.claimant_role ? findRule(rulesOf(c.policy_version), e.type as Exclude<Rule["event_type"], "any">, r.expense_kind as ExpenseKind) : null;
        return rule ? ruleText(rule, c.claimant_role as ClaimRole) : null;
      })(),
      payoutMethod: c.payout_method,
      beleg: r?.beleg_received_at ? `${formatDateTime(r.beleg_received_at)} · ${r.beleg_received_by}` : null,
    };
  });
  const payouts = (batches ?? []).map((b) => {
    const inIt = b.reimbursements ?? [];
    return { id: b.id, month: monthLabel(b.month), paid: b.status === "paid", paidOn: b.paid_at ? formatDate(b.paid_at) : "", claims: inIt.length, cents: inIt.reduce((s, r) => s + (r.approved_cents ?? 0), 0) };
  });
  const past = payouts.filter((p) => p.paid);

  return (
    <>
      <PageHeader title="Finance" description="Members' receipts: take in the paper receipt, check the amount, pay out once a month.">
        {!canAct && <Badge className="self-center" data-testid="read-only">Read-only (executive)</Badge>}
      </PageHeader>
      <FinanceTabs current="claims" />
      <div className="space-y-4">
        {/* Requests wait for the Treasurer: above the claims while there are any. */}
        {!!preapprovals?.length && (
          <Card id="preapprovals" className="scroll-mt-4 overflow-hidden">
            <div className="flex items-baseline gap-2 px-5 pb-3 pt-4">
              <h2 className="text-base font-semibold text-gray-900">Pre-approvals</h2>
              <span className="text-sm tabular-nums text-gray-500">{preapprovals.length}</span>
              <span className="hidden text-xs text-gray-500 sm:inline">Asked before buying. {isTreasurer ? "You decide." : "The Treasurer decides."}</span>
            </div>
            <ul className="divide-y divide-gray-100 border-t border-gray-100 text-sm" data-testid="preapprovals">
              {preapprovals.map((p) => (
                <li key={p.id} className="space-y-2 px-5 py-3">
                  <div className="flex items-start gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900">{p.description}</p>
                      <p className="text-xs text-gray-500">
                        {(p.profiles as { full_name: string } | null)?.full_name} · {(p.events as { title: string } | null)?.title}
                      </p>
                    </div>
                    <p className="font-semibold tabular-nums">{formatCents(p.estimated_cents)}</p>
                  </div>
                  {isTreasurer && <PreapprovalDecision id={p.id} />}
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Claims rows={rows} payouts={payouts.filter((p) => !p.paid && p.claims > 0)} readOnly={!canAct} />

        {past.length > 0 && (
          <FoldCard title="Past payouts" testId="batches">
            <ul className="divide-y divide-gray-100 text-sm">
              {past.map((p) => (
                <li key={p.id}>
                  <Link href={`/team/finance/batches/${p.id}`} className="flex items-center gap-3 py-2 hover:text-esn">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{p.month}</span>
                      <span className="block text-xs text-gray-500">
                        {plural(p.claims, "claim")}, paid {p.paidOn}
                      </span>
                    </span>
                    <span className="tabular-nums">{formatCents(p.cents)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </FoldCard>
        )}
      </div>
    </>
  );
}
