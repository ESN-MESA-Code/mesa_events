"use client";

import { useEffect, useRef } from "react";
import { Check, Minus, Star, TriangleAlert, UserX } from "lucide-react";
import { Tip } from "@/components/Tip";
import { berlinDate, berlinTime, formatShortDate } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { clashesWith, isOff, openSlots } from "@/lib/rosterBoard";
import { cn } from "@/lib/utils";
import { RING, rowId, useBoard } from "./board";

/**
 * The month in one line, a leaf per event. What it misses: an OC (solid,
 * "OC"), only helpers (dashed, "−2"), everybody (red), nothing (green, a
 * tick); a red corner where someone is double-booked. With a person picked,
 * how they stand to it. Events on the same day also show when they start. A
 * click goes to the event.
 */
export function MonthStrip() {
  const { events, byPerson, picked, standingOf } = useBoard();
  // Phones: the strip scrolls; begin at the person's first event.
  const list = useRef<HTMLUListElement>(null);
  const id = picked?.id;
  useEffect(() => {
    const el = list.current;
    const first = id && el?.querySelector<HTMLElement>('[data-standing="on"]');
    if (el && first) el.scrollLeft = first.offsetLeft - 48;
  }, [id]);
  if (!events.length) return null;
  const perDay = new Map<string, number>();
  for (const ev of events) perDay.set(berlinDate(ev.startsAt), (perDay.get(berlinDate(ev.startsAt)) ?? 0) + 1);
  return (
    <ul ref={list} className="-mx-1 mt-1 flex gap-1 overflow-x-auto px-1 pb-0.5 pt-1.5 [scrollbar-width:thin] md:flex-wrap md:overflow-visible" aria-label="The month's events">
      {events.map((ev, i) => {
        const [weekday, day] = formatShortDate(ev.startsAt).split(" ");
        const need = openSlots(ev);
        const gone = isOff(ev) || ev.past;
        const s = picked ? standingOf(ev) : null;
        const clash = !ev.past && ev.assignments.some((a) => clashesWith(ev, byPerson.get(a.profileId) ?? []).overlap.length > 0);
        const missing = [need.oc > 0 && plural(need.oc, "OC"), need.helper > 0 && plural(need.helper, "helper")].filter(Boolean).join(" and ");
        const state = need.nobody ? `nobody yet, ${missing || "no places"} missing` : missing ? `${missing} missing` : gone ? (ev.past ? "over" : "does not take place") : "complete";
        const says = s ? { on: `${picked!.name} is on it`, asked: `${picked!.name} asked for it`, clash: `${picked!.name} is busy then`, other: `${picked!.name} did not ask` }[s] : `${state}${clash ? ", someone is double-booked" : ""}`;
        const time = perDay.get(berlinDate(ev.startsAt))! > 1 ? berlinTime(ev.startsAt) : null;
        const at = berlinTime(ev.startsAt);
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
              aria-label={`${weekday} ${day}, ${at}, ${ev.title}: ${says}`}
              data-standing={s ?? undefined}
              className={cn(
                "group/tip relative flex h-10 min-w-9 flex-col items-center justify-center rounded-md border px-1 text-sm font-bold leading-none tabular-nums",
                RING,
                !s && clash && time && "pr-2.5",
                s === "on" && "border-esn bg-esn text-white",
                s === "asked" && "border-dashed border-esn bg-white text-esn",
                s === "clash" && "roster-hatch border-red-300 text-red-800",
                s === "other" && "border-transparent bg-gray-50 font-medium text-gray-600",
                !s &&
                  (need.nobody
                    ? "border-red-600 bg-red-50 text-red-800"
                    : need.oc
                      ? "border-amber-600 bg-amber-100 text-amber-950"
                      : need.helper
                        ? "border-dashed border-amber-500 bg-white text-amber-900"
                        : gone
                          ? "border-transparent bg-gray-50 font-medium text-gray-600"
                          : "border-transparent bg-success-soft font-semibold text-emerald-800")
              )}
            >
              <span className="flex items-baseline gap-1">
                {day}
                {time && <span className="text-[10px] font-semibold">{time}</span>}
              </span>
              <span className="mt-0.5 flex h-3 items-center gap-0.5 whitespace-nowrap text-[10px] font-bold" aria-hidden="true">
                {s ? (
                  s === "on" ? <Check className="h-3 w-3" strokeWidth={3} /> : s === "asked" ? <Star className="h-2.5 w-2.5 fill-current" /> : s === "clash" ? <TriangleAlert className="h-2.5 w-2.5" /> : null
                ) : need.total ? (
                  <>
                    {need.nobody && <UserX className="h-3 w-3" />}
                    {need.nobody ? `−${need.total}` : [need.oc > 0 && (need.oc > 1 ? `${need.oc} OC` : "OC"), need.helper > 0 && `−${need.helper}`].filter(Boolean).join(" ")}
                  </>
                ) : gone ? (
                  <Minus className="h-3 w-3" />
                ) : (
                  <Check className="h-3 w-3" strokeWidth={3} />
                )}
              </span>
              {!s && clash && (
                <span aria-hidden="true" className="absolute -right-2 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-700 text-white ring-2 ring-white">
                  <TriangleAlert className="h-2.5 w-2.5" strokeWidth={2.5} />
                </span>
              )}
              <Tip below end={i > events.length / 2} className="tabular-nums">
                {ev.title}
                <span className="block font-normal text-gray-200">
                  {weekday} {day}, {at} · {says}
                </span>
              </Tip>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
