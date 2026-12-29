"use client";

// Page tabs (event tabs, cycle pages). On phones they scroll sideways with a
// fade at the edge that has more (usability review #23); from 640 px up they
// wrap onto a second line instead – with a mouse, tabs past the edge of a
// hidden scrollbar were simply gone (2026-12-24). Tabs can
// carry a step's status – the cycle pages are its steps, so the tabs are the
// stepper too (round 2026-11-03).
import { useEffect, useRef, useState } from "react";
import { HoverLink } from "@/components/HoverLink";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Tab {
  href: string;
  label: string;
  active: boolean;
  /** A dot after the label, with this text for screen readers and the tooltip. */
  note?: string;
  /** The tab is a step: done ✓, the current one marked, still to do grey. */
  step?: { state: "done" | "current" | "todo"; late?: boolean; due?: string };
  /** An icon before the label (the event's tabs, redesign 2026-11-08). */
  icon?: LucideIcon;
  /**
   * Tabs with the same group sit together behind a small caption on the same
   * line, the groups spread over the bar (the event's tabs by phase,
   * 2026-12-21: before, during, after; the caption above them took a row).
   * Tabs without one stand on their own.
   */
  group?: string;
}

const STEP_SR = { done: "done", current: "current step", todo: "not yet" } as const;

export function TabBar({ label, tabs, testId, inset = false }: { label: string; tabs: Tab[]; testId?: string; /** Inside a white card (the event's header): no rule of its own, fades to white. */ inset?: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setMore({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    update();
    // The active tab in view on narrow screens.
    const active = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (active && active.offsetLeft + active.offsetWidth > el.clientWidth) el.scrollLeft = active.offsetLeft - 16;
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // Consecutive tabs of one group as a run; a tab without a group is a run of its own.
  const runs: { group?: string; tabs: Tab[] }[] = [];
  for (const t of tabs) {
    const last = runs[runs.length - 1];
    if (t.group && last?.group === t.group) last.tabs.push(t);
    else runs.push({ group: t.group, tabs: [t] });
  }
  const grouped = tabs.some((t) => t.group);
  const item = (t: Tab) => (
    <li key={t.href} className="shrink-0" aria-current={t.step?.state === "current" ? "step" : undefined} data-state={t.step?.state} data-late={t.step?.late || undefined}>
      <HoverLink
        href={t.href}
        aria-current={t.active ? "page" : undefined}
        className={cn(
          "flex flex-col whitespace-nowrap border-b-2 px-2 text-sm font-medium sm:px-3",
          inset ? "py-2.5" : "py-2",
          t.active ? "border-esn text-esn" : "border-transparent text-gray-600 hover:text-gray-900",
          t.step?.state === "todo" && !t.active && "text-gray-400"
        )}
      >
        <span className={cn("flex items-center", t.icon ? "gap-1.5" : "gap-1")}>
          {t.step && <span className="sr-only">{STEP_SR[t.step.state]}: </span>}
          {t.step?.state === "done" && (
            <span aria-hidden="true" className="text-emerald-600">
              ✓
            </span>
          )}
          {t.step?.state === "current" && <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", t.step.late ? "bg-red-600" : "bg-esn-orange")} />}
          {t.icon && <t.icon aria-hidden="true" className={cn("h-4 w-4 shrink-0", t.active ? "text-esn" : "text-gray-400")} />}
          {t.label}
          {t.note && <span className="h-2 w-2 rounded-full bg-esn-orange" title={t.note} aria-label={t.note} />}
        </span>
        {t.step?.due && <span className={cn("text-[11px] font-normal", t.step.state === "current" ? (t.step.late ? "text-red-700" : "text-gray-700") : "text-gray-500")}>{t.step.due}</span>}
      </HoverLink>
    </li>
  );

  return (
    <nav aria-label={label} className={cn("relative", inset ? "px-2 sm:px-3" : "border-b border-gray-200")} data-testid={testId}>
      <ul ref={ref} className={cn("relative flex overflow-x-auto overflow-y-hidden [scrollbar-width:none] sm:flex-wrap sm:gap-1 sm:overflow-visible [&::-webkit-scrollbar]:hidden", grouped && "items-stretch")}>
        {runs.map((run, i) => {
          const sep = i > 0 && grouped && (
            <li key={`sep-${i}`} aria-hidden="true" className="mx-1 flex shrink-0 items-center sm:max-lg:hidden lg:mx-2 lg:flex-1 lg:justify-center">
              <span className="h-6 w-px bg-gray-200" />
            </li>
          );
          if (!run.group) return [sep, ...run.tabs.map(item)];
          return [
            sep,
            <li key={`g-${run.group}`} className="flex shrink-0 items-stretch" data-testid={`tab-group-${run.group.toLowerCase()}`}>
              <span className="sr-only self-center text-[10px] font-semibold uppercase leading-none tracking-wide text-gray-400 md:not-sr-only md:pl-1 md:pr-1.5">{run.group}</span>
              <ul className="flex sm:gap-1">{run.tabs.map(item)}</ul>
            </li>,
          ];
        })}
      </ul>
      {more.left && <span aria-hidden="true" className={cn("pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r to-transparent", inset ? "from-white" : "from-gray-50")} />}
      {more.right && <span aria-hidden="true" className={cn("pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l to-transparent", inset ? "from-white" : "from-gray-50")} />}
    </nav>
  );
}
