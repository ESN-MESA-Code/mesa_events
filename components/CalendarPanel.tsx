"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { buttonVariants } from "@/components/ui";

/** A button in the Calendar’s top row that opens a small panel (the iCal link, the Google calendar). */
export function CalendarPanel({ label, title, testId, children }: { label: string; title: string; testId: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // Close on outside clicks and Escape – not while a confirm dialog is up (it sits outside the panel).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.("[role=dialog],[role=alertdialog]")) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative" data-testid={testId}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      {open && (
        // On phones the button is the last thing on the page: the panel belongs to the page there and scrolls
        // clear of the tab bar. Floating, it lay under the bar with its button out of reach (2026-12-26).
        <div
          role="region"
          aria-label={title}
          ref={(el) => el?.scrollIntoView({ block: "nearest" })}
          className="mt-2 scroll-mb-24 space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-xl md:absolute md:right-0 md:z-30 md:w-96"
        >
          <p className="font-semibold text-gray-900">{title}</p>
          {children}
        </div>
      )}
    </div>
  );
}
