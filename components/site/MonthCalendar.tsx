"use client";

// The calendar of /events (round 2026-12-19): one view, each event once.
//
// - Left, staying in view (on phones at the top): the month's name with
//   previous / next, a small month that only navigates – a dot per event in
//   its category's colour; tapping a day scrolls to it; no titles in the
//   grid, they never fit in a day's cell – and the category filters.
// - Right: the month's agenda (MonthAgenda, rendered on the server for every
//   month; this component shows the chosen one).
//
// Without JavaScript the first month and its agenda still show.
import { useMemo, useState, type ReactNode } from "react";
import { familyColour, mediumDate, ymd } from "@/lib/site/format";
import { buildMonth, firstPick, lastDay, monthName, monthOf, type MonthEvent } from "@/lib/site/month";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function MonthCalendar({
  events,
  months,
  today,
  panels,
  filters,
}: {
  /** Already filtered, the semester's past events included. */
  events: MonthEvent[];
  /** The months there is something to show for, in order. */
  months: string[];
  /** "2026-12-14", Munich */
  today: string;
  /** Each month's agenda, rendered on the server. */
  panels: Record<string, ReactNode>;
  /** The category chips (links, so they work without JavaScript). */
  filters: ReactNode;
}) {
  const thisMonth = today.slice(0, 7);
  // The current month, or the next event's when nothing is left in it.
  const [month, setMonth] = useState(() => {
    const ahead = events.filter((e) => lastDay(e) >= today);
    const next = firstPick(ahead, today);
    const start = next ? monthOf(ahead.find((e) => e.id === next)!.startsAt) : thisMonth;
    return start > thisMonth ? start : thisMonth;
  });
  const [day, setDay] = useState<string | null>(null);

  const weeks = useMemo(() => buildMonth(month, events, today), [month, events, today]);
  const { name, year } = monthName(month);
  const i = months.indexOf(month);
  const onDay = (d: string) => events.filter((e) => ymd(e.startsAt) <= d && lastDay(e) >= d);

  function go(m: string) {
    setMonth(m);
    setDay(null);
  }

  function show(date: string) {
    setDay(date);
    // A trip over several days is listed on its first day.
    const first =
      onDay(date)
        .map((e) => ymd(e.startsAt))
        .sort()[0] ?? date;
    const target = document.getElementById(`day-${first}`) ?? document.getElementById(`day-${date}`);
    if (!target) return;
    const folded = target.closest("details");
    if (folded) folded.open = true;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      behavior: smooth ? "smooth" : "auto",
      block: "start",
    });
  }

  const arrow =
    "inline-flex size-11 items-center justify-center rounded-full bg-paper text-blue ring-1 ring-line transition-colors hover:bg-blue hover:text-paper disabled:opacity-40 disabled:hover:bg-paper disabled:hover:text-blue";
  const next = months[i + 1];

  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-12" data-testid="month-calendar">
      {/* What steers the list – month, small month, filters – stays in view on the left while the days scroll by. */}
      <div className="flex flex-col gap-5 lg:sticky lg:top-24 lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto lg:p-1 lg:-m-1">
        <div className="flex items-center justify-between gap-3">
          <h2 id="month-title" className="display flex min-w-0 items-baseline gap-x-2 text-[32px] leading-none text-blue" aria-live="polite">
            {name} <span className="text-[0.55em] text-quiet">{year}</span>
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className={arrow} disabled={i <= 0} onClick={() => go(months[i - 1]!)} aria-label="Previous month">
              <Chevron dir="left" />
            </button>
            <button type="button" className={arrow} disabled={!next} onClick={() => go(next!)} aria-label="Next month">
              <Chevron dir="right" />
            </button>
          </div>
        </div>

        {/* The small month: navigation only. */}
        <div className="rounded-[24px] bg-mist p-4">
          <div aria-hidden="true" className="grid grid-cols-7 pb-2 text-center text-[13px] font-black text-quiet">
            {WEEKDAYS.map((w, n) => (
              <span key={n}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {weeks.flatMap((w) =>
              w.days.map((d, n) => {
                if (!d.inMonth) return <span key={d.date} aria-hidden="true" />;
                const list = onDay(d.date);
                const cls = cn("flex h-12 flex-col items-center justify-center gap-1 rounded-[12px] text-[16px] font-black", d.today ? "text-magenta" : d.past ? "text-quiet/60" : "text-ink");
                const dots = (
                  <span aria-hidden="true" className="flex h-2 gap-0.5">
                    {list.slice(0, 3).map((e) => (
                      <span key={e.id} className={cn("size-2 rounded-full", (d.past || e.status === "cancelled") && "opacity-40")} style={{ backgroundColor: familyColour(e.family).bg }} />
                    ))}
                  </span>
                );
                if (!list.length)
                  return (
                    <span key={d.date} className={cls}>
                      <span className={cn(d.today && "underline decoration-2 underline-offset-4")}>{d.day}</span>
                      {dots}
                    </span>
                  );
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => show(d.date)}
                    aria-pressed={day === d.date}
                    aria-label={`${WEEKDAY_NAMES[n]}, ${mediumDate(`${d.date}T12:00:00Z`)}: ${list.length === 1 ? "1 event" : `${list.length} events`}`}
                    className={cn(cls, "transition-colors hover:bg-paper", day === d.date && "bg-paper ring-2 ring-blue")}
                    data-testid="month-day"
                  >
                    <span className={cn(d.today && "underline decoration-2 underline-offset-4")}>{d.day}</span>
                    {dots}
                  </button>
                );
              }),
            )}
          </div>
          {month !== thisMonth && months.includes(thisMonth) && (
            <button type="button" onClick={() => go(thisMonth)} className="mt-2 min-h-11 w-full rounded-full text-[15px] font-black text-blue underline-offset-4 hover:underline">
              Back to this month
            </button>
          )}
        </div>

        {filters}
      </div>

      <div className="flex min-w-0 flex-col gap-8">
        {panels[month]}
        {next && (
          <button
            type="button"
            onClick={() => {
              go(next);
              document.getElementById("month-title")?.scrollIntoView({ block: "start" });
            }}
            className="inline-flex min-h-12 items-center self-start rounded-full border-2 border-blue px-6 text-[18px] font-black text-blue transition-colors hover:bg-blue hover:text-paper"
          >
            {monthName(next).name} <span aria-hidden="true">&nbsp;→</span>
          </button>
        )}
      </div>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
