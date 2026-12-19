"use client";

// The month calendar of /events. Its job: show at a glance what is coming up.
//
// - The month as a grid: every event is a bar with time and title in its
//   category's colour (a trip spans its days). What is over is pale.
// - Beside it the agenda: the next events in order, also those of the next
//   month. Pointing at a row marks its bar and the other way round.
// - Phones: the bars are too narrow for text, so a day shows coloured marks
//   and tapping it lists its events in the agenda below.
//
// Events rarely have a photo this early, so nothing here depends on one.
// Without JavaScript the current month and the agenda still work.
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { FAMILY_LABEL, dateBlock, familyColour, mediumDate, priceLabel, time, ymd } from "@/lib/site/format";
import { buildMonth, firstPick, lastDay, monthName, monthOf, monthRange, type MonthEvent } from "@/lib/site/month";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const AGENDA_LENGTH = 6;

export function MonthCalendar({
  events,
  today,
  filters,
}: {
  /** Already filtered, the semester's past events included. */
  events: MonthEvent[];
  /** "2026-12-14", Munich */
  today: string;
  filters: ReactNode;
}) {
  const thisMonth = today.slice(0, 7);
  const sorted = useMemo(() => [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [events]);
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const months = useMemo(() => monthRange(events, today), [events, today]);
  // The current month, or the next event's when nothing is left in it.
  const [month, setMonth] = useState(() => {
    const ahead = events.filter((e) => lastDay(e) >= today);
    const next = firstPick(ahead, today);
    const start = next ? monthOf(ahead.find((e) => e.id === next)!.startsAt) : thisMonth;
    return start > thisMonth ? start : thisMonth;
  });
  const [day, setDay] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);

  const weeks = useMemo(() => buildMonth(month, events, today), [month, events, today]);
  const { name, year } = monthName(month);
  const i = months.indexOf(month);
  const inMonth = sorted.filter((e) => monthOf(e.startsAt) <= month && lastDay(e).slice(0, 7) >= month);
  const onDay = (d: string) => sorted.filter((e) => ymd(e.startsAt) <= d && lastDay(e) >= d);

  // The agenda: a chosen day, a month gone by, or what comes from here on.
  const from = month > thisMonth ? `${month}-01` : today;
  const ahead = sorted.filter((e) => lastDay(e) >= from);
  const list = day ? onDay(day) : month < thisMonth ? inMonth : ahead.slice(0, AGENDA_LENGTH);
  const more = !day && month >= thisMonth ? ahead.length - list.length : 0;
  const heading = day ? mediumDate(`${day}T12:00:00Z`) : month < thisMonth ? `In ${name}` : month > thisMonth ? `From ${name}` : "Coming up";

  function go(m: string) {
    setMonth(m);
    setDay(null);
    setActive(null);
  }

  const arrow = "inline-flex size-12 items-center justify-center rounded-full bg-paper text-blue ring-1 ring-line transition-colors hover:bg-blue hover:text-paper disabled:opacity-40 disabled:hover:bg-paper disabled:hover:text-blue";

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 sm:gap-6 sm:px-8 lg:gap-4" data-testid="month-calendar">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4">
        <h2 id="month-title" className="display flex items-baseline gap-x-2 text-[31px] leading-none sm:gap-x-3 text-blue sm:text-[52px] lg:text-[36px]" aria-live="polite">
          {name} <span className="text-[0.55em] text-quiet">{year}</span>
        </h2>
        <div className="flex shrink-0 items-center gap-2 lg:order-last">
          {month !== thisMonth && (
            <button type="button" onClick={() => go(thisMonth)} className="hidden min-h-12 items-center rounded-full bg-paper px-5 text-[16px] font-black text-blue ring-1 ring-line hover:ring-blue sm:inline-flex">
              This month
            </button>
          )}
          <button type="button" className={arrow} disabled={i <= 0} onClick={() => go(months[i - 1]!)} aria-label="Previous month">
            <Chevron dir="left" />
          </button>
          <button type="button" className={arrow} disabled={i >= months.length - 1} onClick={() => go(months[i + 1]!)} aria-label="Next month">
            <Chevron dir="right" />
          </button>
        </div>
        {/* From 1024 px the filters share the line with the month: the whole month fits on one screen. */}
        <div className="order-last w-full lg:order-none lg:w-auto lg:flex-1">{filters}</div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start xl:grid-cols-[minmax(0,1fr)_390px] xl:gap-8">
        <div className="overflow-hidden rounded-[22px] bg-paper shadow-[0_16px_50px_rgba(46,49,146,.12)] ring-1 ring-line sm:rounded-[26px]">
          <div aria-hidden="true" className="grid grid-cols-7 bg-blue py-2.5 text-center text-[13px] font-black text-paper sm:text-left sm:text-[15px]">
            {WEEKDAYS.map((w) => (
              <span key={w} className="sm:px-3">
                {w}
              </span>
            ))}
          </div>

          {weeks.map((w) => (
            <div key={w.key} className="relative border-t border-line">
              {/* The days: numbers and columns, behind the bars. */}
              <div className="absolute inset-0 grid grid-cols-7" aria-hidden="true">
                {w.days.map((d) => (
                  <div
                    key={d.date}
                    className={cn("border-l border-line/70 pt-1.5 text-center first:border-l-0 sm:px-2 sm:pt-2 sm:text-left", !d.inMonth ? "bg-mist/60" : d.today && "bg-[#FEECF6]", d.date === day && "bg-blue/10")}
                  >
                    <span className={cn("inline-flex size-7 items-center justify-center rounded-full text-[15px] font-black sm:text-[16px]", d.today ? "bg-magenta text-paper" : !d.inMonth ? "text-quiet/40" : d.past ? "text-quiet" : "text-ink")}>{d.day}</span>
                  </div>
                ))}
              </div>

              <ul className="relative grid min-h-[60px] grid-cols-7 content-start gap-y-1 pb-2 pt-10 sm:min-h-[104px] sm:gap-y-1.5 sm:pt-11 lg:min-h-[84px] lg:pt-10">
                {w.bars.map((b) => {
                  const e = byId.get(b.id)!;
                  const c = familyColour(e.family);
                  const cancelled = e.status === "cancelled";
                  const pale = cancelled || lastDay(e) < today;
                  return (
                    <li key={b.id} className="min-w-0 px-1 sm:px-1.5" style={{ gridColumn: `${b.col + 1} / span ${b.span}`, gridRow: b.lane + 1 }}>
                      <span aria-hidden="true" className={cn("block h-2 rounded-full sm:hidden", pale && "opacity-35")} style={{ backgroundColor: c.bg }} />
                      <Link
                        href={`/events/${e.slug}`}
                        onMouseEnter={() => setActive(b.id)}
                        onMouseLeave={() => setActive(null)}
                        onFocus={() => setActive(b.id)}
                        onBlur={() => setActive(null)}
                        aria-label={`${mediumDate(e.startsAt)}, ${time(e.startsAt)}: ${e.title}${cancelled ? " (cancelled)" : ""}`}
                        className={cn("hidden min-h-11 rounded-[10px] px-2 py-1.5 sm:block lg:min-h-0 lg:py-1", pale && "border-l-4 text-quiet", b.id === active && "outline-[3px] outline-ink")}
                        style={pale ? { backgroundColor: `color-mix(in srgb, ${c.bg} 14%, white)`, borderColor: c.bg } : { backgroundColor: c.bg, color: c.smallFg }}
                        data-testid="month-event"
                      >
                        <span className="block text-[13px] font-black leading-tight">{cancelled ? "Cancelled" : b.continued ? "Continues" : time(e.startsAt)}</span>
                        <span className={cn("line-clamp-3 text-[14px] font-bold leading-[1.2] [overflow-wrap:anywhere] lg:line-clamp-2 lg:text-[13px]", cancelled && "line-through")}>{e.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {/* Phones: a day with events is one button. */}
              <div className="absolute inset-0 grid grid-cols-7 sm:hidden">
                {w.days.map((d) => {
                  const n = d.inMonth ? onDay(d.date).length : 0;
                  if (!n) return <span key={d.date} />;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setDay(day === d.date ? null : d.date)}
                      aria-pressed={day === d.date}
                      aria-label={`${mediumDate(`${d.date}T12:00:00Z`)}: ${n === 1 ? "1 event" : `${n} events`}`}
                      className={cn("rounded-[12px]", day === d.date && "ring-2 ring-inset ring-blue")}
                      data-testid="month-day"
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <section aria-labelledby="agenda-title" className="rounded-[22px] bg-paper p-3 shadow-[0_16px_50px_rgba(46,49,146,.12)] ring-1 ring-line sm:rounded-[26px] lg:sticky lg:top-28" data-testid="month-agenda">
          <div className="flex min-h-11 items-center justify-between gap-3 px-3">
            <h3 id="agenda-title" className="display text-[24px] text-blue" aria-live="polite">
              {heading}
            </h3>
            {day && (
              <button type="button" onClick={() => setDay(null)} className="min-h-11 text-[15px] font-black text-blue underline underline-offset-4">
                Show all
              </button>
            )}
          </div>
          {list.length ? (
            <ol className="flex flex-col">
              {list.map((e) => (
                <AgendaRow key={e.id} event={e} active={e.id === active} onActive={(on) => setActive(on ? e.id : null)} />
              ))}
            </ol>
          ) : (
            <p className="px-3 pb-3 pt-1 text-[17px] text-quiet">Nothing is planned here yet.</p>
          )}
          {more > 0 && (
            <a href="#weeks" className="mt-1 flex min-h-11 items-center px-3 text-[16px] font-black text-blue underline-offset-4 hover:underline">
              {more === 1 ? "1 more event" : `${more} more events`} ↓
            </a>
          )}
        </section>
      </div>
    </div>
  );
}

function AgendaRow({ event: e, active, onActive }: { event: MonthEvent; active: boolean; onActive: (on: boolean) => void }) {
  const d = dateBlock(e.startsAt);
  const c = familyColour(e.family);
  const cancelled = e.status === "cancelled";
  return (
    <li>
      <Link
        href={`/events/${e.slug}`}
        onMouseEnter={() => onActive(true)}
        onMouseLeave={() => onActive(false)}
        onFocus={() => onActive(true)}
        onBlur={() => onActive(false)}
        className={cn("flex items-center gap-3.5 rounded-[16px] p-2.5 transition-colors", active && "bg-mist")}
      >
        <span
          className={cn("flex w-[58px] shrink-0 flex-col items-center rounded-[12px] py-1.5 leading-none", cancelled && "text-quiet")}
          style={cancelled ? { backgroundColor: `color-mix(in srgb, ${c.bg} 14%, white)` } : { backgroundColor: c.bg, color: c.smallFg }}
        >
          <span className="text-[12px] font-black">{d.weekday}</span>
          <span className="my-0.5 text-[24px] font-black">{d.day}</span>
          <span className="text-[11px] font-black">{d.month}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("line-clamp-2 text-[17px] font-black leading-tight text-ink", cancelled && "line-through")}>{e.title}</span>
          <span className="mt-1 block truncate text-[15px] text-quiet">
            {cancelled ? "Cancelled" : time(e.startsAt)}
            {e.location && ` · ${e.location.split(",")[0]}`}
          </span>
          <span className="block text-[14px] font-bold text-quiet">
            {e.family && `${FAMILY_LABEL[e.family]} · `}
            {priceLabel(e)}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
