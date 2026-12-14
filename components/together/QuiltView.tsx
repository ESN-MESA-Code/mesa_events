"use client";

// The Semester Quilt grid (spec "Feature: Semester Quilt"): one column per
// semester week, patches by date, a dashed patch for each week still to
// come, the time axis with month labels and "Today". A patch is a button
// named "Salzburg Trip, 29–30 Nov, 3 organisers, 5 helpers". Desktop: grid
// and the 330 px detail panel side by side; tablet: the panel below the
// grid; phones: 64 px columns scrolling sideways (snapping per month,
// starting at the current week) and the details in a bottom sheet.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { familyStyle } from "@/lib/appreciation/colors";
import type { QuiltLayout, QuiltPatch } from "@/lib/together/quilt";
import { PatchDetail } from "@/components/together/PatchDetail";
import { cn } from "@/lib/utils";

export const QUILT_FOOTER = "Built automatically from check-ins and event roles. Ordered by time, never by count.";

function Stitches({ n, color }: { n: number; color: string }) {
  if (n <= 0) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-[5px] flex flex-wrap content-start gap-[3px]">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="h-[1.5px] w-[3px] rounded-[1px]" style={{ background: color }} />
      ))}
    </span>
  );
}

export function Patch({ patch, selected, onPick }: { patch: QuiltPatch; selected?: boolean; onPick?: (p: QuiltPatch) => void }) {
  const st = familyStyle(patch.family);
  return (
    <button
      type="button"
      aria-label={patch.accessibleName}
      aria-pressed={selected}
      onClick={() => onPick?.(patch)}
      data-testid="quilt-patch"
      data-event={patch.id}
      data-week={patch.week}
      data-oc={patch.oc.length}
      data-helpers={patch.helpers.length}
      className={cn(
        "relative flex min-h-11 w-full cursor-pointer flex-col gap-1.5 overflow-hidden rounded-[10px] px-[7px] py-2 text-left outline-offset-2 focus-visible:outline-3 focus-visible:outline-[#9FE3FB]",
        selected && "outline-3 outline-white"
      )}
      style={{ background: st.color, color: st.text }}
    >
      <Stitches n={patch.stitches} color={st.stitch} />
      <span className="relative line-clamp-2 text-[11px] font-semibold leading-[1.2] [overflow-wrap:anywhere]">{patch.title}</span>
      <span className="relative flex flex-wrap gap-[3px]" aria-hidden>
        {patch.oc.map((_, i) => (
          <span key={`o${i}`} data-dot="oc" className="size-[9px] rounded-full" style={{ background: st.text }} />
        ))}
        {patch.helpers.map((_, i) => (
          <span key={`h${i}`} data-dot="helper" className="size-[9px] rounded-full border-[1.5px]" style={{ borderColor: st.text }} />
        ))}
      </span>
    </button>
  );
}

export function QuiltView({ layout, empty }: { layout: QuiltLayout; empty?: string }) {
  const [selected, setSelected] = useState<QuiltPatch | null>(layout.latest);
  const [sheet, setSheet] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Start at the current week (or the latest event), with a few weeks before it in view.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const target = box.querySelector<HTMLElement>("[data-current='true']") ?? box.querySelector<HTMLElement>(`[data-week-col='${layout.latest?.week ?? 1}']`);
    if (target) box.scrollLeft = Math.max(0, target.offsetLeft + target.offsetWidth - box.clientWidth + target.offsetWidth * 2);
  }, [layout]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (sheet && !d.open) d.showModal();
    if (!sheet && d.open) d.close();
  }, [sheet]);

  function pick(p: QuiltPatch) {
    setSelected(p);
    if (window.matchMedia("(max-width: 639px)").matches) setSheet(true);
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-7">
      <div className="min-w-0 flex-1">
        <div
          ref={scroller}
          className="-mx-4 overflow-x-auto px-4 pb-2 [scrollbar-color:#4A4778_transparent] snap-x snap-mandatory sm:mx-0 sm:px-0 sm:snap-none"
          role="region"
          aria-label="Semester Quilt, one column per week"
          tabIndex={0}
        >
          <ol className="flex w-max gap-2" data-testid="quilt-grid">
            {layout.weeks.map((w) => (
              <li
                key={w.week}
                data-week-col={w.week}
                data-current={w.current || undefined}
                className={cn("flex w-16 shrink-0 flex-col gap-2 sm:w-[76px]", w.monthLabel && "snap-start")}
                aria-label={`Week ${w.week}${w.monthLabel ? `, ${w.monthLabel}` : ""}${w.current ? ", this week" : ""}`}
              >
                <ul className="flex min-h-[70px] flex-col gap-2">
                  {w.patches.map((p) => (
                    <li key={p.id}>
                      <Patch patch={p} selected={selected?.id === p.id} onPick={pick} />
                    </li>
                  ))}
                  {w.future && (
                    <li aria-hidden className="h-[70px] rounded-[10px] border-[1.5px] border-dashed border-[#4A4778]" data-testid="quilt-future" />
                  )}
                </ul>
                <div className={cn("mt-auto border-t border-[#3A3760] pt-2 text-xs leading-tight", w.current ? "font-semibold text-[#9FE3FB]" : "text-[#B9B5CC]")}>
                  <span className="block h-4">{w.monthLabel ?? ""}</span>
                  <span className="block h-4">{w.current ? "Today" : ""}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
        {empty && <p className="mt-4 text-sm text-[#DCD9EA]">{empty}</p>}
        <p className="mt-4 text-xs text-[#B9B5CC] lg:hidden">{QUILT_FOOTER}</p>
      </div>

      {/* Tablet: below the grid; desktop: the 330 px panel. Phones use the sheet. */}
      <aside className="hidden w-full flex-col gap-4 rounded-[22px] bg-white p-6 text-[#1D1B3A] sm:flex lg:w-[330px] lg:shrink-0" aria-label="Selected event">
        {selected ? <PatchDetail patch={selected} /> : <p className="text-sm text-[#5E5A72]">Pick a patch to see who made it happen.</p>}
        <p className="mt-auto hidden pt-2 text-xs leading-relaxed text-[#5E5A72] lg:block">{QUILT_FOOTER}</p>
      </aside>

      <dialog
        ref={dialog}
        onClose={() => setSheet(false)}
        onClick={(e) => e.target === e.currentTarget && setSheet(false)}
        aria-label={selected?.title ?? "Event"}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-0 text-[#1D1B3A] backdrop:bg-black/50 sm:hidden"
      >
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={() => setSheet(false)} className="inline-flex size-11 items-center justify-center rounded-full bg-[#F1EEF6]" aria-label="Close">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {selected && <PatchDetail patch={selected} />}
        </div>
      </dialog>
    </div>
  );
}
