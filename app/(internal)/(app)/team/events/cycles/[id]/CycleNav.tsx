"use client";

import { useEffect, useRef } from "react";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { Check, ChevronLeft } from "lucide-react";
import { MonthSelector } from "@/components/MonthSelector";
import type { Step, StepId } from "@/lib/cycle";
import { cn } from "@/lib/utils";

/** The cycle's pages and the steps done on each (Allocation and Roster on one). */
const PAGES: Array<{ path: string; label: string; steps: StepId[] }> = [
  // The month's own dates, the first step (2026-12-22).
  { path: "/dates", label: "Dates", steps: ["dates"] },
  // Always a tab, also once the schedule is fixed (round 2026-11-03).
  { path: "/ideas", label: "Ideas", steps: ["ideas"] },
  { path: "/schedule", label: "Schedule", steps: ["schedule"] },
  { path: "/form", label: "Volunteer form", steps: ["form"] },
  { path: "/roster", label: "Roster", steps: ["allocation", "roster"] },
  { path: "/descriptions", label: "Descriptions", steps: ["descriptions"] },
  { path: "/hand-in", label: "Hand-in", steps: ["handin"] },
];

type PageStep = { state: "done" | "current" | "todo"; late?: boolean; due?: string };

/** A page's status from its steps: current if one is, done once all are; the due date of the current step, else the last one with a date. */
function pageStep(steps: Step[], ids: StepId[]): PageStep | undefined {
  const mine = steps.filter((s) => ids.includes(s.id));
  if (!mine.length) return undefined;
  const current = mine.find((s) => s.state === "current");
  const state = current ? "current" : mine.every((s) => s.state === "done") ? "done" : "todo";
  const due = current?.note ?? [...mine].reverse().find((s) => s.note)?.note;
  return { state, late: current?.late, due };
}

const STEP_SR = { done: "done", current: "current step", todo: "not yet" } as const;

/**
 * The header of every cycle page (redesign 2026-11-08; slimmer 2026-12-29):
 * the month as the title with where it stands, the month selector (switching
 * months keeps the tab), and the pages as a numbered track on one line – ✓
 * done, the current stage in ESN blue (red when behind; a running month can
 * have two, review 2026-11-03 #8), each with its date. The tinted stage is the
 * page shown. Below lg the names stand under the circles; on phones the track
 * scrolls sideways, the page shown in view.
 */
export function CycleNav({
  cycleId,
  title,
  plannedIn,
  months,
  steps,
}: {
  cycleId: string;
  title: string;
  plannedIn: string;
  months: Array<{ id: string; value: string; label: string; note?: string; state?: "done" | "late" }>;
  steps: Step[];
}) {
  const pathname = usePathname();
  const base = `/team/events/cycles/${cycleId}`;
  const sub = pathname.startsWith(base) ? pathname.slice(base.length) : "";
  const current = months.find((m) => m.id === cycleId)!;
  const pages = PAGES.map((p) => ({ ...p, href: `${base}${p.path}`, active: pathname === `${base}${p.path}`, step: pageStep(steps, p.steps) }));
  const done = pages.every((p) => !p.step || p.step.state === "done");
  const late = pages.some((p) => p.step?.state === "current" && p.step.late);
  const open = pages.filter((p) => p.step?.state === "current").map((p) => p.label.toLowerCase());

  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="page"]');
    const at = active?.closest("li");
    if (el && at && at.offsetLeft + at.offsetWidth > el.clientWidth) el.scrollLeft = at.offsetLeft - (el.clientWidth - at.offsetWidth) / 2;
  }, [pathname]);

  return (
    <div className="mb-3 space-y-2.5 sm:-mt-3" data-testid="cycle-nav">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <div className="mr-auto min-w-0 lg:flex lg:items-center lg:gap-x-4">
          <Link href="/team/events" className="inline-flex shrink-0 items-center gap-0.5 rounded text-[13px] font-medium text-gray-600 hover:text-esn focus-visible:outline-2">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Events team
          </Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <h1 className="text-2xl font-bold leading-8 tracking-tight text-gray-900">{title}</h1>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                done ? "bg-emerald-50 text-emerald-800" : late ? "bg-red-50 text-red-700" : "bg-esn/10 text-esn"
              )}
            >
              {done ? "Done" : `${late ? "Behind · " : ""}To do: ${open.join(", ")}`}
            </span>
            <p className="text-[13px] text-gray-600">{plannedIn}</p>
          </div>
        </div>
        <MonthSelector
          options={months.map((m) => ({ value: m.value, label: m.label, note: m.note, state: m.state, href: `/team/events/cycles/${m.id}${sub}` }))}
          current={current.value}
          path="/team/events"
          storageKey="mesa:month:events"
          explicit
          compact
        />
      </div>

      <nav aria-label="Cycle pages" className="rounded-2xl border border-gray-200 bg-white px-1.5 py-1 shadow-sm" data-testid="cycle-stepper">
        <ol ref={list} className="grid auto-cols-[minmax(6.5rem,1fr)] grid-flow-col overflow-x-auto [scrollbar-width:none] lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-[repeat(6,minmax(0,1fr))_auto] [&::-webkit-scrollbar]:hidden">
          {pages.map((p, i) => {
            const s = p.step;
            const isLate = s?.state === "current" && s.late;
            const last = i === pages.length - 1;
            return (
              <li key={p.path} className="relative flex items-start lg:items-center" aria-current={s?.state === "current" ? "step" : undefined} data-state={s?.state} data-late={s?.late || undefined}>
                {/* The track runs through the middle of the circles: here from this one to the next, on wide screens beside the name. */}
                {!last && <span aria-hidden="true" className={cn("absolute left-1/2 top-[1.0625rem] h-0.5 w-full lg:hidden", s?.state === "done" ? "bg-emerald-300" : "bg-gray-300")} />}
                <Link
                  href={p.href}
                  aria-current={p.active ? "page" : undefined}
                  className={cn(
                    "group relative flex shrink-0 rounded-xl transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 max-lg:w-full max-lg:flex-col max-lg:items-center max-lg:gap-1 max-lg:px-1 max-lg:py-1.5 max-lg:text-center lg:min-h-10 lg:items-center lg:gap-2 lg:py-1 lg:pl-1.5 lg:pr-2.5",
                    p.active ? "lg:bg-esn/[0.08]" : "lg:hover:bg-gray-50"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                      s?.state === "done" && "bg-emerald-100 text-emerald-700",
                      s?.state === "current" && (isLate ? "bg-red-600 text-white ring-3 ring-red-100" : "bg-esn text-white ring-3 ring-[#dcdeeb]"),
                      (!s || s.state === "todo") && "bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-300"
                    )}
                  >
                    {s?.state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={cn("flex min-w-0 flex-col whitespace-nowrap leading-tight max-lg:rounded-md max-lg:px-1.5 max-lg:py-0.5", p.active && "max-lg:bg-esn/[0.08]")}>
                    <span className={cn("text-[13px] font-semibold", p.active ? "text-esn" : s?.state === "todo" ? "text-gray-600" : "text-gray-900")}>
                      {s && <span className="sr-only">{STEP_SR[s.state]}: </span>}
                      {p.label}
                    </span>
                    {s?.due && <span className={cn("text-[11px]", isLate ? "font-medium text-red-700" : s.state === "current" ? "text-gray-700" : "text-gray-600")}>{s.due}</span>}
                  </span>
                </Link>
                {!last && <span aria-hidden="true" className={cn("h-0.5 min-w-2 flex-1 max-lg:hidden", s?.state === "done" ? "bg-emerald-300" : "bg-gray-300")} />}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
