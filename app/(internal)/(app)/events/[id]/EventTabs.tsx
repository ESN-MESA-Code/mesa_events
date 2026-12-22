"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { BookOpenCheck, ClipboardList, FileText, LayoutDashboard, MessageCircleHeart, PackageCheck, Wallet } from "lucide-react";
import { withFrom } from "@/lib/breadcrumbs";
import { TabBar } from "@/components/TabBar";

/**
 * The event's tabs in the order of its life (overhaul 2026-12-20): the
 * Overview, then – in groups spread over the bar since 2026-12-21 – before
 * (Description, Playbook), during (Attendance, Cash) and after (Hand-in,
 * Feedback). They sit in the header card, so header and tabs read as one.
 */
export function EventTabs({ id, notes, cash, feedback = false }: { id: string; notes: Partial<Record<string, string>>; cash: boolean; feedback?: boolean }) {
  const pathname = usePathname();
  const from = useSearchParams().get("from");
  const tabs = [
    { href: `/events/${id}`, label: "Overview", icon: LayoutDashboard },
    { href: `/events/${id}/description`, label: "Description", icon: FileText, group: "Before" },
    // Notes for the next organisers (2026-12-21): the last run's lessons, the prep list and the materials.
    { href: `/events/${id}/playbook`, label: "Playbook", icon: BookOpenCheck, group: "Before" },
    { href: `/events/${id}/attendance`, label: "Attendance", icon: ClipboardList, group: "During" },
    // The cash box (round 2026-10-30): staff, Events, Finance and executives.
    ...(cash ? [{ href: `/events/${id}/cash`, label: "Cash", icon: Wallet, group: "During" }] : []),
    // The hand-in ends with the report and the debrief for the next team (2026-12-21).
    { href: `/events/${id}/hand-in`, label: "Hand-in", icon: PackageCheck, group: "After" },
    // Participant feedback (appreciation, M2): the event's OC and executives, once the event has started.
    ...(feedback ? [{ href: `/events/${id}/feedback`, label: "Feedback", icon: MessageCircleHeart, group: "After" }] : []),
  ];
  return <TabBar label="Event" tabs={tabs.map((t) => ({ href: withFrom(t.href, from), label: t.label, icon: t.icon, group: "group" in t ? t.group : undefined, active: pathname === t.href, note: notes[t.label] }))} inset />;
}
