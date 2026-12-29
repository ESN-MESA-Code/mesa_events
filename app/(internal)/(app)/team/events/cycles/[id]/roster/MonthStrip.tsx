"use client";

import { useEffect, useRef } from "react";
import { Check, Star, TriangleAlert } from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import { openSlots } from "@/lib/rosterBoard";
import { cn } from "@/lib/utils";
import { rowId, useBoard } from "./board";

/**
 * The month in one line, a leaf per event: how many people it misses, or with
 * a person picked how they stand to it. A click goes to the event.
 */
export function MonthStrip() {
  const { events, picked, standingOf } = useBoard();
  // Phones: the strip scrolls; begin at the person's first event.
  const list = useRef<HTMLUListElement>(null);
  const id = picked?.id;
  useEffect(() => {
    const el = list.current;
    const first = id && el?.querySelector<HTMLElement>('[data-standing="on"]');
    if (el && first) el.scrollLeft = first.offsetLeft - 48;
  }, [id]);
  if (!events.length) return null;
  return (
    <ul ref={list} className="-mx-1 mt-1.5 flex gap-1 overflow-x-auto md:flex-wrap px-1 py-1 [scrollbar-width:thin]" aria-label="The month's events">
      {events.map((ev) => {
        const [weekday, day] = formatShortDate(ev.startsAt).split(" ");
        const need = openSlots(ev);
        const s = picked ? standingOf(ev) : null;
        const says = s ? { on: "is on it", asked: "asked for it", clash: "busy then", other: "did not ask" }[s] : need.total ? `${need.total} missing` : "complete";
        return (
          <li key={ev.id} className="shrink-0">
            <a
              href={`#${rowId(ev.id)}`}
              onClick={(e) => {
                e.preventDefault();
                const row = document.getElementById(rowId(ev.id));
                row?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                row?.focus({ preventScroll: true });
              }}
              title={`${weekday} ${day}: ${ev.title} – ${says}`}
              aria-label={`${weekday} ${day}, ${ev.title}: ${says}`}
              data-standing={s ?? undefined}
              className={cn(
                "flex h-10 w-8 flex-col items-center justify-center rounded-md border text-sm font-bold leading-none tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1",
                s === "on" && "border-esn bg-esn text-white",
                s === "asked" && "border-dashed border-esn bg-white text-esn",
                s === "clash" && "roster-hatch border-red-300 text-red-800",
                s === "other" && "border-transparent bg-gray-50 font-medium text-gray-500",
                !s && (need.nobody ? "border-red-300 bg-red-50 text-red-800" : need.total ? "border-amber-300 bg-amber-50 text-amber-900" : "border-transparent bg-gray-50 font-medium text-gray-500")
              )}
            >
              {day}
              <span className="mt-0.5 flex h-3 items-center text-[10px] font-semibold" aria-hidden="true">
                {s === "on" ? <Check className="h-3 w-3" strokeWidth={3} /> : s === "asked" ? <Star className="h-2.5 w-2.5 fill-current" /> : s === "clash" ? <TriangleAlert className="h-2.5 w-2.5" /> : !s && need.total ? `−${need.total}` : null}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
