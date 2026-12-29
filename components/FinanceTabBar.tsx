"use client";

import Link from "@/components/Link";
import { Calculator, ListTodo, Receipt, Wallet, type LucideIcon } from "lucide-react";
import { TabBar } from "@/components/TabBar";
import type { FinanceTab } from "@/components/FinanceTabs";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

interface Page {
  id: FinanceTab;
  label: string;
  href: string;
}

const GROUPS: Array<{ label: string; icon: LucideIcon; pages: Page[] }> = [
  { label: "To do", icon: ListTodo, pages: [{ id: "overview", label: "To do", href: "/team/finance" }] },
  { label: "Event budgets", icon: Calculator, pages: [{ id: "budgets", label: "Event budgets", href: "/team/finance/budgets" }] },
  {
    label: "Reimbursements",
    icon: Receipt,
    pages: [
      { id: "claims", label: "Claims", href: "/team/finance/claims" },
      { id: "rules", label: "Rules", href: "/team/finance/policies" },
    ],
  },
  { label: "Cash boxes", icon: Wallet, pages: [{ id: "cash", label: "Cash boxes", href: "/team/finance/cash" }] },
];

/** The groups as tabs and the pages of the current one under them (icons are client-side; FinanceTabs counts what waits). */
export function FinanceTabBar({ current, waiting }: { current: FinanceTab; waiting: { budgets: number; claims: number; cash: number } }) {
  const group = GROUPS.find((g) => g.pages.some((p) => p.id === current)) ?? GROUPS[0];
  const pageWaiting: Partial<Record<FinanceTab, number>> = { budgets: waiting.budgets, claims: waiting.claims, cash: waiting.cash };
  const note = (g: (typeof GROUPS)[number]) =>
    g.label === "Event budgets" && waiting.budgets
      ? `${plural(waiting.budgets, "budget")} to review`
      : g.label === "Reimbursements" && waiting.claims
        ? `${plural(waiting.claims, "claim")} to check or pay`
        : g.label === "Cash boxes" && waiting.cash
          ? `${plural(waiting.cash, "box", "boxes")} to check`
          : undefined;
  return (
    <>
      <TabBar label="Finance" tabs={GROUPS.map((g) => ({ href: g.pages[0].href, label: g.label, active: g === group, icon: g.icon, note: note(g) }))} />
      {group.pages.length > 1 && (
        <nav aria-label={group.label} className="mt-3" data-testid="finance-pages">
          <ul className="flex flex-wrap gap-1.5">
            {group.pages.map((p) => (
              <li key={p.id}>
                <Link
                  href={p.href}
                  aria-current={p.id === current ? "page" : undefined}
                  className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium", p.id === current ? "bg-esn text-white" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900")}
                >
                  {p.label}
                  {!!pageWaiting[p.id] && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", p.id === current ? "bg-white/20" : "bg-amber-100 text-amber-900")}>{pageWaiting[p.id]}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
