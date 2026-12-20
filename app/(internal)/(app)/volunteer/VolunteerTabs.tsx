"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CalendarHeart, Coffee } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Volunteer's two pages as tabs (round 2026-12-20), styled like the team
 * tabs: the month's volunteer form for ESN events, and the office hours and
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
  return (
    <nav aria-label="Volunteer pages" className="mb-6 flex items-center gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="volunteer-tabs">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          title={t.note ?? undefined}
          className={cn("inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors", t.on ? "bg-esn/[0.07] text-esn" : "text-gray-600 hover:bg-gray-50 hover:text-gray-900")}
        >
          <t.icon className={cn("h-4 w-4", t.on ? "text-esn" : "text-gray-400")} aria-hidden="true" />
          {t.label}
          {t.note && (
            <>
              <span className="h-2 w-2 rounded-full bg-esn-orange" aria-hidden="true" />
              <span className="sr-only">({t.note})</span>
            </>
          )}
        </Link>
      ))}
    </nav>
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
