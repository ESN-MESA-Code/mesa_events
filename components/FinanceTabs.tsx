import { createSessionClient } from "@/lib/supabase/session";
import { FinanceTabBar } from "@/components/FinanceTabBar";

export type FinanceTab = "overview" | "budgets" | "claims" | "rules" | "cash";

/**
 * The Finance pages (round 2026-12-19: slimmed down to a to-do list – no
 * ledger, budget planning or imports any more): To do, event budgets to
 * approve, reimbursements (claims and rules) and cash boxes. A group
 * carries a note while something waits there.
 */
export async function FinanceTabs({ current }: { current: FinanceTab }) {
  const supabase = await createSessionClient();
  const [{ count: budgets }, { count: toCheck }, { count: boxes }] = await Promise.all([
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
    // To check (receipt in) and to pay (approved): both are Finance's to do (round 2026-12-20).
    supabase.from("reimbursements").select("id", { count: "exact", head: true }).in("status", ["beleg_received", "checked"]),
    supabase.from("cash_reports").select("id", { count: "exact", head: true }).not("closed_at", "is", null).is("checked_at", null),
  ]);
  return (
    <div className="mb-6" data-testid="finance-tabs">
      <FinanceTabBar current={current} waiting={{ budgets: budgets ?? 0, claims: toCheck ?? 0, cash: boxes ?? 0 }} />
    </div>
  );
}
