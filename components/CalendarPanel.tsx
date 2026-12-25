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
        <div role="region" aria-label={title} className="absolute left-0 z-30 mt-2 w-[min(24rem,calc(100vw-2rem))] space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-xl sm:left-auto sm:right-0">
          <p className="font-semibold text-gray-900">{title}</p>
          {children}
        </div>
      )}
    </div>
  );
}
