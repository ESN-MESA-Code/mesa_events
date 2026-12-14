"use client";

// The Semester Quilt grid (spec "Feature: Semester Quilt"): one column per
// semester week, patches by date, a dashed patch for each week still to
// come, the time axis with month labels and "Today". A patch is a button
// named "Salzburg Trip, 29–30 Nov, 3 organisers, 5 helpers". Desktop: grid
// and the 330 px detail panel side by side; tablet: the panel below the
// grid; phones: 64 px columns scrolling sideways (snapping per month,
// starting at the current week) and the details in a bottom sheet.
//
// Motion: patches stitch in, staggered, as their weeks come into view; a
// patch lifts on hover/focus with a small preview card; the selection
// outline and the panel's content fade in. The stitch texture is one SVG
// path per patch (crisp at any zoom). With prefers-reduced-motion
// everything shows in its final state. `big`: the website's Together page's version –
// large patches, edges fading into the page, arrows to move by a month.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { FAMILY_STYLES, type Family, type FamilyStyle } from "@/lib/appreciation/colors";
import { cameLabel, type QuiltLayout, type QuiltPatch } from "@/lib/together/quilt";
import { PatchDetail } from "@/components/together/PatchDetail";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

export const QUILT_FOOTER = "Built automatically from check-ins and event roles. Ordered by time, never by count.";

/** Dashes per ring of running stitch, outside in (sums to MAX_STITCHES). */
const STITCH_RINGS = [44, 36, 28, 22, 20];

/**
 * One running-stitch dash per check-in along the patch's edge, ring inside
 * ring, like quilting – it frames the name instead of crossing it. Each ring
 * is a rect at 100% of its own inset box with pathLength, so the dashes
 * spread evenly whatever the patch's size, crisp at any zoom.
 */
function Stitches({ n, color }: { n: number; color: string }) {
  if (n <= 0) return null;
  const rings: { inset: number; k: number; cap: number }[] = [];
  let left = n;
  STITCH_RINGS.forEach((cap, i) => {
    if (left <= 0) return;
    const k = Math.min(left, cap);
    rings.push({ inset: 3 + i * 4, k, cap });
    left -= k;
  });
  return (
    <>
      {rings.map((r) => (
        <svg key={r.inset} aria-hidden className="pointer-events-none absolute overflow-visible" style={{ inset: r.inset, width: `calc(100% - ${r.inset * 2}px)`, height: `calc(100% - ${r.inset * 2}px)` }}>
          <rect
            width="100%"
            height="100%"
            rx={Math.max(2, 7 - r.inset / 2)}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            pathLength={r.cap * 2}
            strokeDasharray={r.k >= r.cap ? "1 1" : `${"1 1 ".repeat(r.k)}0 ${r.cap * 2}`}
          />
        </svg>
      ))}
    </>
  );
}

export function Patch({
  patch,
  selected,
  onPick,
  onPeek,
  className,
  style,
  big = false,
  palette = FAMILY_STYLES,
}: {
  patch: QuiltPatch;
  big?: boolean;
  palette?: Record<Family, FamilyStyle>;
  selected?: boolean;
  onPick?: (p: QuiltPatch) => void;
  onPeek?: (p: QuiltPatch | null, el?: HTMLElement) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const st = palette[patch.family];
  return (
    <button
      type="button"
      aria-label={patch.accessibleName}
      aria-pressed={selected}
      onClick={() => onPick?.(patch)}
      onMouseEnter={(e) => onPeek?.(patch, e.currentTarget)}
      onMouseLeave={() => onPeek?.(null)}
      onFocus={(e) => onPeek?.(patch, e.currentTarget)}
      onBlur={() => onPeek?.(null)}
      data-testid="quilt-patch"
      data-event={patch.id}
      data-week={patch.week}
      data-oc={patch.oc.length}
      data-helpers={patch.helpers.length}
      className={cn(
        "relative flex w-full cursor-pointer flex-col overflow-hidden text-left outline-3 outline-offset-2 outline-transparent focus-visible:outline-[#9FE3FB]",
        big ? "min-h-[112px] gap-2 rounded-[14px] p-3 shadow-[0_8px_22px_rgba(46,49,146,.18)]" : "min-h-11 gap-1.5 rounded-[10px] px-[7px] py-2",
        css.patch,
        selected && (big ? "outline-[#1D1B3A]" : "outline-white"),
        className
      )}
      style={{ background: st.color, color: st.text, ...style }}
    >
      <Stitches n={patch.stitches} color={st.stitch} />
      <span className={cn("relative hyphens-auto break-words font-semibold", big ? "line-clamp-3 text-[13.5px] leading-[1.2]" : "line-clamp-2 text-[11px] leading-[1.2]")}>{patch.title}</span>
      <span className={cn("relative flex flex-wrap", big ? "mt-auto gap-1" : "gap-[3px]")} aria-hidden>
        {patch.oc.map((_, i) => (
          <span key={`o${i}`} data-dot="oc" className={cn("rounded-full", big ? "size-[11px]" : "size-[9px]")} style={{ background: st.text }} />
        ))}
        {patch.helpers.map((_, i) => (
          <span key={`h${i}`} data-dot="helper" className={cn("rounded-full border-[1.5px]", big ? "size-[11px]" : "size-[9px]")} style={{ borderColor: st.text }} />
        ))}
      </span>
    </button>
  );
}

const EDGE_FADE = "linear-gradient(to right, transparent 0, #000 2.5rem, #000 calc(100% - 2.5rem), transparent 100%)";

export function QuiltView({ layout, empty, big = false, palette = FAMILY_STYLES }: { layout: QuiltLayout; empty?: string; big?: boolean; palette?: Record<Family, FamilyStyle> }) {
  const [selected, setSelected] = useState<QuiltPatch | null>(layout.latest);
  const [sheet, setSheet] = useState(false);
  const [seen, setSeen] = useState<Set<number>>(() => new Set());
  const [peek, setPeek] = useState<{ patch: QuiltPatch; x: number; y: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Start at the current week (or the latest event), with a few weeks before it in view.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const target = box.querySelector<HTMLElement>("[data-current='true']") ?? box.querySelector<HTMLElement>(`[data-week-col='${layout.latest?.week ?? 1}']`);
    if (target) box.scrollLeft = Math.max(0, target.offsetLeft + target.offsetWidth - box.clientWidth + target.offsetWidth * 2);
  }, [layout]);

  // Weeks stitch in as they come into view (in the order they appear).
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no observer: show everything.
      setSeen(new Set(layout.weeks.map((w) => w.week)));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const weeks = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.weekCol));
        if (weeks.length) setSeen((s) => (weeks.every((w) => s.has(w)) ? s : new Set([...s, ...weeks])));
      },
      { root: box, threshold: 0.05 }
    );
    box.querySelectorAll("[data-week-col]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [layout]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (sheet && !d.open) d.showModal();
    if (!sheet && d.open) d.close();
  }, [sheet]);

  function pick(p: QuiltPatch) {
    setSelected(p);
    setPeek(null);
    if (window.matchMedia("(max-width: 639px)").matches) setSheet(true);
  }

  const onPeek = useCallback((p: QuiltPatch | null, el?: HTMLElement) => {
    if (!p || !el || !wrap.current || window.matchMedia("(hover: none)").matches) return setPeek(null);
    const r = el.getBoundingClientRect();
    const w = wrap.current.getBoundingClientRect();
    setPeek({ patch: p, x: r.left + r.width / 2 - w.left, y: r.top - w.top });
  }, []);

  /** Move the grid by about a month. */
  function slide(dir: 1 | -1) {
    const box = scroller.current;
    if (!box) return;
    const col = box.querySelector<HTMLElement>("[data-week-col]");
    box.scrollBy({ left: dir * (col ? (col.offsetWidth + 10) * 4 : 400), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  // The order in which visible weeks were first seen sets the stagger.
  const order = [...seen].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-7">
      <div ref={wrap} className="relative min-w-0 flex-1">
        <div
          ref={scroller}
          className={cn(
            "-mx-4 snap-x snap-mandatory overflow-x-auto px-4 pb-2 pt-1 [scrollbar-color:#9A9CCB_transparent] sm:mx-0 sm:snap-none",
            big ? "pb-4 pt-3 sm:px-10 [scrollbar-width:thin]" : "sm:px-1"
          )}
          style={big ? { maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE } : undefined}
          role="region"
          aria-label="Semester Quilt, one column per week"
          tabIndex={0}
          onScroll={() => setPeek(null)}
        >
          <ol className={cn("flex w-max pt-1", big ? "gap-2.5" : "gap-2")} data-testid="quilt-grid">
            {layout.weeks.map((w) => {
              const visible = seen.has(w.week);
              const rank = Math.max(0, order.indexOf(w.week));
              return (
                <li
                  key={w.week}
                  data-week-col={w.week}
                  data-current={w.current || undefined}
                  className={cn("flex shrink-0 flex-col", big ? "w-[104px] gap-2.5 sm:w-[118px] lg:w-[128px]" : "w-16 gap-2 sm:w-[76px]", w.monthLabel && "snap-start")}
                  aria-label={`Week ${w.week}${w.monthLabel ? `, ${w.monthLabel}` : ""}${w.current ? ", this week" : ""}`}
                >
                  <ul className={cn("flex flex-col", big ? "min-h-[112px] gap-2.5" : "min-h-[70px] gap-2")}>
                    {w.patches.map((p, i) => (
                      <li key={p.id}>
                        <Patch
                          patch={p}
                          big={big}
                          palette={palette}
                          selected={selected?.id === p.id}
                          onPick={pick}
                          onPeek={onPeek}
                          className={visible ? css.stitched : css.waiting}
                          style={{ "--delay": `${Math.min(rank * 45 + i * 70, 1400)}ms` } as React.CSSProperties}
                        />
                      </li>
                    ))}
                    {w.future && <li aria-hidden className={cn("border-[1.5px] border-dashed", big ? "h-[112px] rounded-[14px] border-[#B9BBDD] bg-white/50" : "h-[70px] rounded-[10px] border-[#4A4778]")} data-testid="quilt-future" />}
                  </ul>
                  <div className={cn("mt-auto border-t pt-2 text-xs leading-tight", big ? (w.current ? "border-t-2 border-[#EC008C] font-bold text-[#B8006D]" : "border-[#DCDCE8] text-[#3A3A55]") : w.current ? "border-[#9FE3FB] font-semibold text-[#9FE3FB]" : "border-[#3A3760] text-[#B9B5CC]")}>
                    <span className="block h-4">{w.monthLabel ?? ""}</span>
                    <span className="block h-4">{w.current ? "Today" : ""}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {big && (
          <>
            <button type="button" onClick={() => slide(-1)} aria-label="Earlier weeks" className="absolute left-0 top-[calc(50%-1.5rem)] z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#2E3192] shadow-md ring-1 ring-[#DCDCE8] hover:bg-[#2E3192] hover:text-white sm:flex">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => slide(1)} aria-label="Later weeks" className="absolute right-0 top-[calc(50%-1.5rem)] z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#2E3192] shadow-md ring-1 ring-[#DCDCE8] hover:bg-[#2E3192] hover:text-white sm:flex">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        )}

        {peek && (
          <div
            role="tooltip"
            className={cn("pointer-events-none absolute z-20 w-56 -translate-x-1/2 -translate-y-full rounded-xl bg-white p-3 text-[#1D1B3A] shadow-2xl", css.fadeUp)}
            style={{ left: Math.max(112, peek.x), top: peek.y - 10 }}
            data-testid="quilt-peek"
          >
            <p className="text-sm font-bold leading-tight">{peek.patch.title}</p>
            <p className="mt-0.5 text-xs text-[#5E5A72]">
              {peek.patch.dateLabel} · {palette[peek.patch.family].label}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="flex items-center gap-1">
                <span aria-hidden className="size-2.5 rounded-full bg-[#1D1B3A]" />
                {peek.patch.oc.length} OC
              </span>
              <span className="flex items-center gap-1">
                <span aria-hidden className="size-2.5 rounded-full border-2 border-[#1D1B3A]" />
                {peek.patch.helpers.length} {peek.patch.helpers.length === 1 ? "helper" : "helpers"}
              </span>
            </p>
            <p className="mt-1 text-xs text-[#5E5A72]">{cameLabel(peek.patch.checkins, peek.patch.countries)}</p>
          </div>
        )}

        {empty && <p className="mt-4 text-sm text-[#DCD9EA]">{empty}</p>}
        <p className={cn("mt-4 text-xs lg:hidden", big ? "text-[#3A3A55]" : "text-[#B9B5CC]")}>{QUILT_FOOTER}</p>
      </div>

      {/* Tablet: below the grid; desktop: the 330 px panel. Phones use the sheet. */}
      <aside className={cn("hidden w-full flex-col gap-4 bg-white p-6", big ? "rounded-[28px] shadow-[0_20px_60px_rgba(46,49,146,.16)]" : "rounded-[22px]", " text-[#1D1B3A] sm:flex lg:sticky lg:top-4 lg:w-[330px] lg:shrink-0")} aria-label="Selected event" aria-live="polite">
        {selected ? (
          <div key={selected.id} className={css.fadeUp}>
            <PatchDetail patch={selected} palette={palette} headingLevel={3} />
          </div>
        ) : (
          <p className="text-sm text-[#5E5A72]">Pick a patch to see who made it happen.</p>
        )}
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
          <div className="mb-1 flex items-center justify-between">
            <span aria-hidden className="mx-auto h-1.5 w-12 rounded-full bg-[#DDD8E5]" />
            <button type="button" onClick={() => setSheet(false)} className="inline-flex size-11 items-center justify-center rounded-full bg-[#F1EEF6]" aria-label="Close">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {selected && (
            <div key={selected.id} className={css.fadeUp}>
              <PatchDetail patch={selected} palette={palette} headingLevel={3} />
            </div>
          )}
        </div>
      </dialog>
    </div>
  );
}
