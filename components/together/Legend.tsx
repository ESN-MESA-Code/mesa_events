"use client";

// The Quilt's legend: the five category families, OC dot (filled) and
// helper dot (ring). Inline from 640 px; on phones a "Legend" button opens it
// as a popover (Esc or a click outside closes it).
import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { FAMILIES, FAMILY_STYLES } from "@/lib/appreciation/colors";
import { cn } from "@/lib/utils";

export function LegendItems({ kind = "quilt", className }: { kind?: "quilt" | "sky"; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-[#DCD9EA]", className)} aria-label="Legend">
      {FAMILIES.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={kind === "quilt" ? "size-3 rounded-[3px]" : "h-[3px] w-[18px] rounded-sm"}
            style={{ background: FAMILY_STYLES[f].color }}
          />
          {FAMILY_STYLES[f].label}
        </li>
      ))}
      {kind === "quilt" ? (
        <>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-white" />
            OC
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full border-2 border-white" />
            Helper
          </li>
        </>
      ) : (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-1 rounded-full bg-[#CFE9FF]" />
          Stardust: people who came
        </li>
      )}
    </ul>
  );
}

export function Legend({ kind = "quilt" }: { kind?: "quilt" | "sky" }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);
  return (
    <>
      <LegendItems kind={kind} className="hidden max-w-[520px] justify-end sm:flex" />
      <div ref={box} className="relative sm:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="quilt-legend"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/30 px-3 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Info className="size-4" aria-hidden />
          Legend
        </button>
        {open && (
          <div id="quilt-legend" className="absolute left-0 top-full z-30 mt-2 w-64 rounded-2xl bg-[#211E4D] p-4 shadow-xl ring-1 ring-white/10">
            <LegendItems kind={kind} />
          </div>
        )}
      </div>
    </>
  );
}
