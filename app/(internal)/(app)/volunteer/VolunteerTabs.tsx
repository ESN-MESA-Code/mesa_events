"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarHeart, Coffee } from "lucide-react";
import { TabBar } from "@/components/TabBar";

/**
 * Volunteer's two pages as tabs (round 2026-12-20), the shared TabBar: the month's volunteer form for ESN events, and the office hours and
 * Stammtisch to put yourself down for. A dot marks the tab with something
 * open for the viewer: a form not answered yet, a duty they can take.
 */
export function VolunteerTabs({ formOpen, dutiesOpen }: { formOpen: boolean; dutiesOpen: number }) {
  const pathname = usePathname();
  const tabs = [
    { href: "/volunteer", label: "ESN events", icon: CalendarHeart, on: pathname === "/volunteer", note: formOpen ? "form open – not answered yet" : null },
    {
      href: "/volunteer/duties",
      label: "Office hours & Stammtisch",
      icon: Coffee,
      on: pathname.startsWith("/volunteer/duties"),
      note: dutiesOpen ? `${dutiesOpen} open ${dutiesOpen === 1 ? "slot" : "slots"} you can take` : null,
    },
  ];
  // The same underlined tabs as the event page, Finance and the cycles (product redesign 2026-12-20: one tab style for page sections).
  return (
    <div className="mb-6">
      <TabBar label="Volunteer pages" testId="volunteer-tabs" tabs={tabs.map((t) => ({ href: t.href, label: t.label, icon: t.icon, active: t.on, note: t.note ?? undefined }))} />
    </div>
  );
}

/** Old links to the duty board on the one-page Volunteer (`/volunteer#duties`) land on its tab. */
export function DutiesHashRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash === "#duties") router.replace("/volunteer/duties");
  }, [router]);
  return null;
}
