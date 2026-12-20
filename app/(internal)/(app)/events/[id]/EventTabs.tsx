"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { ClipboardList, FileText, LayoutDashboard, MessageCircleHeart, PackageCheck, Wallet } from "lucide-react";
import { withFrom } from "@/lib/breadcrumbs";
import { TabBar } from "@/components/TabBar";

/**
 * The event's tabs in the order of its life (overhaul 2026-12-20): plan it
 * (Overview, Description), run it (Attendance, Cash), close it (Hand-in,
 * Feedback). They sit in the header card, so header and tabs read as one.
 */
export function EventTabs({ id, notes, cash, feedback = false }: { id: string; notes: Partial<Record<string, string>>; cash: boolean; feedback?: boolean }) {
  const pathname = usePathname();
  const from = useSearchParams().get("from");
  const tabs = [
    { href: `/events/${id}`, label: "Overview", icon: LayoutDashboard },
    { href: `/events/${id}/description`, label: "Description", icon: FileText },
    { href: `/events/${id}/attendance`, label: "Attendance", icon: ClipboardList },
    // The cash box (round 2026-10-30): staff, Events, Finance and executives.
    ...(cash ? [{ href: `/events/${id}/cash`, label: "Cash", icon: Wallet }] : []),
    { href: `/events/${id}/hand-in`, label: "Hand-in", icon: PackageCheck },
    // Participant feedback (appreciation, M2): the event's OC and executives, once the event has started.
    ...(feedback ? [{ href: `/events/${id}/feedback`, label: "Feedback", icon: MessageCircleHeart }] : []),
  ];
  return <TabBar label="Event" tabs={tabs.map((t) => ({ href: withFrom(t.href, from), label: t.label, icon: t.icon, active: pathname === t.href, note: notes[t.label] }))} inset />;
}
