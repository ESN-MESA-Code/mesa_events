"use client";

import Link from "@/components/Link";
import { ArrowUpRight, ClipboardList, ListChecks, Repeat, Ticket } from "lucide-react";
import { TabBar } from "@/components/TabBar";

/**
 * The Comms pages as tabs (round 2026-10-30; redesign 2026-11-08): the
 * month's events by stage, the pretix pages (a chore per event) and, since
 * round 2026-12-19 in place of the posting schedule, the advertising to-do
 * list (who posts what, where and when, with a tick). ESN Activities is the
 * executive board's page; executives get a link to it.
 */
export function CommsTabs({ current, month, executive }: { current: "stages" | "pretix" | "todo" | "series"; month: string | null; executive: boolean }) {
  const q = month ? `?month=${month}` : "";
  const tabs = [
    { id: "stages", label: "Events by stage", href: `/team/comms${q}`, icon: ListChecks },
    { id: "pretix", label: "pretix pages", href: "/team/comms/pretix", icon: Ticket },
    { id: "todo", label: "Advertising to-dos", href: "/team/comms/todo", icon: ClipboardList },
    // The texts new runs start from (2026-12-27): the Events team's page, where Comms changes the texts.
    { id: "series", label: "Series texts", href: "/team/events/formats", icon: Repeat },
  ] as const;
  // The shared underlined tabs (product redesign 2026-12-20: one tab style for page sections).
  return (
    <div className="relative mb-6">
      <TabBar label="Comms pages" testId="comms-tabs" tabs={tabs.map((t) => ({ href: t.href, label: t.label, icon: t.icon, active: current === t.id }))} />
      {executive && (
        <Link
          href={`/team/esn-activities${q}`}
          className="absolute bottom-2 right-0 hidden items-center gap-1 whitespace-nowrap text-sm font-medium text-esn hover:underline md:inline-flex"
        >
          ESN Activities (executive board)
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
