"use client";

import Link from "next/link";
import { CalendarRange, Inbox, LayoutDashboard, Receipt, ScrollText, type LucideIcon } from "lucide-react";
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
  { label: "Overview", icon: LayoutDashboard, pages: [{ id: "overview", label: "Overview", href: "/team/finance" }] },
  {
    label: "Payments",
    icon: Inbox,
    pages: [
      { id: "inbox", label: "To label", href: "/team/finance/inbox" },
      { id: "import", label: "Import", href: "/team/finance/import" },
      { id: "links", label: "PayPal QR codes", href: "/team/finance/links" },
    ],
  },
  {
    label: "Reimbursements",
    icon: Receipt,
    pages: [
      { id: "claims", label: "Claims", href: "/team/finance/claims" },
      { id: "rules", label: "Rules", href: "/team/finance/policies" },
    ],
  },
  {
    label: "Planning",
    icon: CalendarRange,
    pages: [
      { id: "planned", label: "Planned balance", href: "/team/finance/planned" },
      { id: "budget", label: "Semester budget", href: "/team/finance/budget" },
    ],
  },
  {
    label: "Books",
    icon: ScrollText,
    pages: [
      { id: "ledger", label: "Ledger", href: "/team/finance/ledger" },
      { id: "cash", label: "Cash boxes", href: "/team/finance/cash" },
      { id: "reports", label: "Reports & tax", href: "/team/finance/reports" },
    ],
  },
];

/** The groups as tabs and the pages of the current one under them (icons are client-side; FinanceTabs counts what waits). */
export function FinanceTabBar({ current, toLabel, toCheck }: { current: FinanceTab; toLabel: number; toCheck: number }) {
  const group = GROUPS.find((g) => g.pages.some((p) => p.id === current)) ?? GROUPS[0];
  const waiting: Partial<Record<FinanceTab, number>> = { inbox: toLabel, claims: toCheck };
  const note = (g: (typeof GROUPS)[number]) =>
    g.label === "Payments" && toLabel ? `${plural(toLabel, "payment")} to label` : g.label === "Reimbursements" && toCheck ? `${plural(toCheck, "claim")} to check` : undefined;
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
                  {!!waiting[p.id] && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", p.id === current ? "bg-white/20" : "bg-amber-100 text-amber-900")}>{waiting[p.id]}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
