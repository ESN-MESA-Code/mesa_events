import { createSessionClient } from "@/lib/supabase/session";
import { FinanceTabBar } from "@/components/FinanceTabBar";

export type FinanceTab = "overview" | "inbox" | "import" | "links" | "claims" | "rules" | "planned" | "budget" | "ledger" | "cash" | "reports";

/**
 * The Finance pages in five groups (round 2026-12-14; nine tabs side by
 * side before): the overview, payments that come in, reimbursements, the
 * planning with the planned balance, and the books. The pages of a group
 * are a second row. "Payments" and "Reimbursements" carry a dot while
 * something waits.
 */
export async function FinanceTabs({ current }: { current: FinanceTab }) {
  const supabase = await createSessionClient();
  const [{ count: toLabel }, { count: toCheck }] = await Promise.all([
    supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("reimbursements").select("id", { count: "exact", head: true }).eq("status", "beleg_received"),
  ]);
  return (
    <div className="mb-6" data-testid="finance-tabs">
      <FinanceTabBar current={current} toLabel={toLabel ?? 0} toCheck={toCheck ?? 0} />
    </div>
  );
}
