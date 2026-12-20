import type { Metadata } from "next";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatCents, formatDate, formatDateTime, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { Badge, Card, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { findRule, ruleText, type ClaimRole, type ExpenseKind, type Rule } from "@/lib/reimbursement";
import { PreapprovalDecision } from "../FinanceClient";
import { Reimbursements, type ClaimRow, type Step } from "../ClaimsTable";

export const metadata: Metadata = { title: "Reimbursements · Finance" };

// Reimbursements in three steps (round 2026-12-20, after a review of the
// Finance screens): 1. Check – the paper receipt and the amount, per member,
// in one click when the receipt comes in at the same time; 2. Pay – one
// transfer per person with where it goes, marked paid when it went out;
// 3. Done. Pre-approvals for the Treasurer above, while there are any.
export default async function ReimbursementsPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  // The Board oversees Finance read-only (no bank details, no actions).
  const viewer = await requirePageRole(["finance"], { boardMayRead: true, page: "Finance" });
  const isTreasurer = viewer.roles.includes("treasurer");
  const canAct = hasRole(viewer.roles, "finance");
  const { step } = await searchParams;
  const supabase = await createSessionClient();

  const [{ data: claims }, { data: preapprovals }, { data: rules }] = await Promise.all([
    supabase
      .from("reimbursements")
      .select(
        "id, status, suggested_cents, approved_cents, flags, claimant_role, policy_version, payout_method, created_at, checked_at, checked_by, paid_at, paid_by, rejected_reason, claimant_id, profiles:claimant_id(full_name, email), events(id, title, type, starts_at), receipts(expense_kind, description, vendor, amount_cents, purchased_on, beleg_received_at, beleg_received_by), payout_details(account_holder, iban, paypal_email)"
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("preapprovals").select("id, description, estimated_cents, status, created_at, profiles:requester_id(full_name), events(title)").eq("status", "requested").order("created_at"),
    // The rules of every version, so a capped claim can say why.
    supabase.from("reimbursement_rules").select("event_type, expense_kind, oc_rate_bp, helper_rate_bp, oc_cap_cents, helper_cap_cents, per_day, reimbursement_policies(version)"),
  ]);
  const rulesOf = (version: number) => (rules ?? []).filter((x) => (x.reimbursement_policies as { version: number } | null)?.version === version) as unknown as Rule[];

  const now = nowMs();
  const rows: ClaimRow[] = (claims ?? []).map((c) => {
    const r = c.receipts as unknown as { expense_kind: string; description: string; vendor: string; amount_cents: number; purchased_on: string; beleg_received_at: string | null; beleg_received_by: string | null };
    // Null for an expense outside any event.
    const e = c.events as unknown as { id: string; title: string; type: string; starts_at: string } | null;
    const p = c.profiles as { full_name: string; email: string } | null;
    const d = c.payout_details as { account_holder: string | null; iban: string | null; paypal_email: string | null } | null;
    return {
      id: c.id,
      status: c.status,
      claimantId: c.claimant_id,
      claimant: p?.full_name ?? "Former member",
      email: p?.email ?? "",
      role: c.claimant_role,
      event: e?.title ?? "",
      eventId: e?.id ?? "",
      eventDate: e ? formatDate(e.starts_at) : "",
      kind: r?.expense_kind ?? "",
      note: !e ? (r?.description ?? "") : "",
      vendor: r?.vendor ?? "",
      purchasedOn: r?.purchased_on ? formatDate(`${r.purchased_on}T12:00:00Z`) : "",
      amount: r?.amount_cents ?? 0,
      suggested: c.suggested_cents,
      approved: c.approved_cents,
      flags: c.flags,
      rule: (() => {
        const rule = e && r && c.policy_version !== null && c.claimant_role ? findRule(rulesOf(c.policy_version), e.type as Exclude<Rule["event_type"], "any">, r.expense_kind as ExpenseKind) : null;
        return rule ? ruleText(rule, c.claimant_role as ClaimRole) : null;
      })(),
      paperIn: r?.beleg_received_at ? `${formatDateTime(r.beleg_received_at)} · ${r.beleg_received_by}` : null,
      // Where the money goes: Finance only (RLS), and only until it is paid.
      payout: d && canAct ? { method: c.payout_method === "paypal" ? "paypal" : "bank", holder: d.account_holder, iban: d.iban, paypal: d.paypal_email } : null,
      hasPayout: !!d || !!c.payout_method,
      checked: c.checked_at ? `${formatDateTime(c.checked_at)} · ${c.checked_by}` : null,
      paidAt: c.paid_at,
      paidLabel: c.paid_at ? `${formatDateTime(c.paid_at)}${c.paid_by ? ` · ${c.paid_by}` : ""}` : null,
      paidRecently: !!c.paid_at && now - Date.parse(c.paid_at) < 7 * 86_400_000,
      paidMonth: c.paid_at ? c.paid_at.slice(0, 7) : null,
      rejectedReason: c.rejected_reason,
    };
  });

  return (
    <>
      <PageHeader title="Reimbursements" description="Members get back what they paid for MESA: check the receipt and the amount, then transfer the money.">
        {!canAct && (
          <Badge className="self-center" data-testid="read-only">
            Read-only (Board)
          </Badge>
        )}
      </PageHeader>
      <FinanceTabs current="claims" />
      <div className="space-y-6">
        {/* Asked before buying: the Treasurer decides. Above the steps while there are any. */}
        {!!preapprovals?.length && (
          <Card id="preapprovals" className="scroll-mt-4 overflow-hidden">
            <div className="flex flex-wrap items-baseline gap-2 px-5 pb-3 pt-4">
              <h2 className="text-base font-semibold text-gray-900">Pre-approvals</h2>
              <span className="text-sm tabular-nums text-gray-500">{preapprovals.length}</span>
              <span className="text-xs text-gray-500">Asked before buying. {isTreasurer ? "You decide." : "The Treasurer decides."}</span>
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
        <Reimbursements rows={rows} readOnly={!canAct} step={(["check", "pay", "done"] as const).includes(step as Step) ? (step as Step) : null} />
      </div>
    </>
  );
}
