"use client";

// The month calendar of /events: the month as a night sky. Every event is a
// star on its day in its category's colour; the stars of a week are joined
// into a small constellation, a trip trails its light to its last day. The
// card beside it shows the chosen event with its photo.
//
// - Wide screens: hovering or focusing an event shows its card, a click
//   opens its page. Days with more than three events offer the rest.
// - Phones: the grid holds only the stars; tapping a day shows its events
//   below.
// - Events outside the chosen filter stay faintly visible.
//
// The cards are rendered on the server (`cards`), so their photos load only
// once shown. Without JavaScript the current month and its links still work.
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import css from "@/components/together/together.module.css";
import { time, longDate } from "@/lib/site/format";
import { buildMonth, firstPick, lastDay, monthName, monthOf, monthRange, type MonthEvent, type MonthStar } from "@/lib/site/month";
import { NIGHT_STYLES } from "@/lib/site/night";
import { seededRandom } from "@/lib/together/random";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Titles per day on wide screens; more are behind "+2 more". */
const MAX_LABELS = 3;

const styleOf = (e: MonthEvent) => NIGHT_STYLES[e.family ?? "social"];

export function MonthSky({ events, cards, shown, today, filters }: { events: MonthEvent[]; cards: Record<string, ReactNode>; /** ids the filter lets through */ shown: string[]; /** "2026-12-14", Munich */ today: string; filters: ReactNode }) {
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const match = useMemo(() => new Set(shown), [shown]);
  const months = useMemo(() => monthRange(events, today), [events, today]);
  const inMonth = (m: string) => events.filter((e) => monthOf(e.startsAt) <= m && lastDay(e).slice(0, 7) >= m);
  const pickOf = (m: string) => {
    const list = inMonth(m);
    return firstPick(list.filter((e) => match.has(e.id)), today) ?? firstPick(list, today);
  };
  // The current month, or the next event's when nothing is left in it.
  const [month, setMonth] = useState(() => {
    const next = firstPick(events.filter((e) => match.has(e.id) && lastDay(e) >= today), today);
    const nextMonth = next ? monthOf(byId.get(next)!.startsAt) : null;
    return nextMonth && nextMonth > today.slice(0, 7) ? nextMonth : today.slice(0, 7);
  });
  const [picked, setPicked] = useState<string | null>(() => pickOf(month));
  const [day, setDay] = useState<string | null>(null);

  const weeks = useMemo(() => buildMonth(month, events, today), [month, events, today]);
  const { name, year } = monthName(month);
  const i = months.indexOf(month);
  const count = inMonth(month).filter((e) => match.has(e.id)).length;
  const event = picked ? byId.get(picked) : undefined;
  const onDay = day ?? (event ? weeks.flatMap((w) => w.days).find((d) => d.starts.includes(event.id))?.date ?? null : null);
  const siblings = weeks.flatMap((w) => w.days).find((d) => d.date === onDay)?.events.filter((id) => id !== picked) ?? [];

  function go(m: string) {
    setMonth(m);
    setPicked(pickOf(m));
    setDay(null);
  }
  function pick(id: string, date: string) {
    setPicked(id);
    setDay(date);
  }

  // Quiet background stars, the same for a month on server and client.
  const dust = useMemo(() => {
    const r = seededRandom(`dust:${month}`);
    const n = (v: number) => Math.round(v * 100) / 100;
    return Array.from({ length: 90 }, () => ({ x: n(r() * 100), y: n(r() * 100), s: n(1 + r() * 1.6), o: n(0.15 + r() * 0.4), tw: n(2.5 + r() * 4), d: n(r() * 4) }));
  }, [month]);

  const arrow = "inline-flex size-12 items-center justify-center rounded-full bg-paper/10 text-paper ring-1 ring-paper/20 transition-colors hover:bg-paper/20 disabled:opacity-30 disabled:hover:bg-paper/10";

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 sm:gap-8 sm:px-8" data-testid="month-sky">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h2 id="month-title" className="display flex flex-wrap items-baseline gap-x-4 text-[44px] leading-none sm:text-[68px] lg:text-[84px]" aria-live="polite">
            {name} <span className="text-[0.5em] text-paper/60">{year}</span>
          </h2>
          <p className="mt-3 text-[17px] text-paper/80" data-testid="month-count">
            {count === 0 ? "No events in this month yet." : count === 1 ? "1 event" : `${count} events`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {month !== today.slice(0, 7) && (
            <button type="button" onClick={() => go(today.slice(0, 7))} className="inline-flex min-h-12 items-center rounded-full px-5 text-[16px] font-black text-paper ring-1 ring-paper/20 hover:bg-paper/10">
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
      </div>

      {filters}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:items-start xl:gap-8">
        <div key={month} className="relative isolate">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            {dust.map((d, k) => (
              <span key={k} className={cn("absolute rounded-full bg-paper", css.twinkle)} style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.s, height: d.s, opacity: d.o, "--tw": `${d.tw}s`, "--twd": `${d.d}s` } as React.CSSProperties} />
            ))}
          </div>
          <div aria-hidden="true" className="grid grid-cols-7 pb-2 text-center text-[12px] font-black uppercase tracking-[0.12em] text-paper/60 sm:text-left sm:text-[13px]">
            {WEEKDAYS.map((w) => (
              <span key={w} className="sm:px-3">
                {w}
              </span>
            ))}
          </div>

          {weeks.map((w, wi) => (
            <div key={w.key} className="relative border-t border-paper/15">
              {/* The week's star field: the line first, then trails and stars. */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-7 h-9 sm:top-8 sm:h-16">
                {w.line.length > 1 && (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={cn("absolute inset-0 h-full w-full overflow-visible", css.reveal)} style={{ "--rd": `${wi * 160}ms` } as React.CSSProperties}>
                    {[
                      { width: 7, opacity: 0.12 },
                      { width: 1.4, opacity: 0.6 },
                    ].map((l) => (
                      <polyline key={l.width} points={w.line.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#CFE9FF" strokeWidth={l.width} opacity={l.opacity} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    ))}
                  </svg>
                )}
                {w.stars.map((s, si) => {
                  const e = byId.get(s.id)!;
                  return <Star key={s.id} star={s} event={e} today={today} on={s.id === picked} dim={!match.has(s.id)} delay={wi * 160 + si * 110} />;
                })}
              </div>

              <ol className="grid grid-cols-7">
                {w.days.map((d) => {
                  const labels = d.starts.length > MAX_LABELS ? d.starts.slice(0, MAX_LABELS - 1) : d.starts;
                  const more = d.starts.length - labels.length;
                  return (
                    <li key={d.date} className={cn("relative min-h-[84px] min-w-0 border-l border-paper/[0.07] first:border-l-0 sm:min-h-[148px] sm:pb-3", d.date === onDay && "bg-paper/[0.06]")}>
                      <span
                        className={cn(
                          "absolute left-1/2 top-1 flex size-6 -translate-x-1/2 items-center justify-center rounded-full text-[13px] font-black sm:left-2 sm:top-1.5 sm:size-7 sm:translate-x-0 sm:text-[15px]",
                          d.today ? "bg-paper text-blue" : !d.inMonth ? "text-paper/20" : d.past ? "text-paper/45" : "text-paper/90"
                        )}
                      >
                        <span className="sr-only">{d.today ? "Today, " : ""}</span>
                        {d.day}
                      </span>

                      {/* Wide screens: the events' names under their stars. */}
                      {d.starts.length > 0 && (
                        <ul className="hidden flex-col gap-2 px-2.5 pt-[104px] sm:flex">
                          {labels.map((id) => {
                            const e = byId.get(id)!;
                            return (
                              <li key={id}>
                                <Link
                                  href={`/events/${e.slug}`}
                                  onMouseEnter={() => pick(id, d.date)}
                                  onFocus={() => pick(id, d.date)}
                                  className={cn("block rounded-[8px] text-[13px] leading-[1.25] outline-offset-4 transition-opacity lg:text-[14px]", !match.has(id) ? "opacity-25" : lastDay(e) < today && "opacity-60")}
                                  data-testid="month-event"
                                >
                                  <span className="block text-[12px] font-black" style={{ color: styleOf(e).bright }}>
                                    {e.status === "cancelled" ? "Cancelled" : time(e.startsAt)}
                                  </span>
                                  <span className={cn("line-clamp-2 font-bold text-paper hyphens-auto break-words", id === picked && "underline decoration-2 underline-offset-2", e.status === "cancelled" && "line-through")}>{e.title}</span>
                                </Link>
                              </li>
                            );
                          })}
                          {more > 0 && (
                            <li>
                              <button type="button" onClick={() => pick(d.starts[labels.length]!, d.date)} className="text-[13px] font-black text-paper/80 underline underline-offset-2 hover:text-paper">
                                +{more} more
                              </button>
                            </li>
                          )}
                        </ul>
                      )}

                      {/* Phones: the whole day is the button. */}
                      {d.events.length > 0 && (
                        <button type="button" onClick={() => pick(d.events.find((id) => match.has(id)) ?? d.events[0]!, d.date)} aria-pressed={d.date === onDay} className="absolute inset-0 rounded-[10px] sm:hidden" data-testid="month-day">
                          <span className="sr-only">
                            {longDate(`${d.date}T12:00:00Z`)}: {d.events.map((id) => byId.get(id)!.title).join(", ")}
                          </span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>

        <aside aria-label="Chosen event" className="lg:sticky lg:top-28" data-testid="month-card">
          {event ? (
            <div key={event.id} className={cn("flex flex-col gap-3", css.fadeUp)}>
              {cards[event.id]}
              {siblings.length > 0 && (
                <div className="flex flex-col gap-2 rounded-[20px] bg-paper/[0.07] p-4 ring-1 ring-paper/15">
                  <p className="text-[13px] font-black uppercase tracking-[0.1em] text-paper/70">Also that day</p>
                  <ul className="flex flex-col">
                    {siblings.map((id) => {
                      const e = byId.get(id)!;
                      return (
                        <li key={id}>
                          <button type="button" onClick={() => pick(id, onDay!)} className="flex min-h-11 w-full items-center gap-3 text-left text-[16px] font-bold hover:underline">
                            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: styleOf(e).color }} />
                            {e.title}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-[24px] bg-paper/[0.07] p-6 text-[17px] ring-1 ring-paper/15">This month&apos;s sky is still empty. Look at the next one.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Star({ star, event, today, on, dim, delay }: { star: MonthStar; event: MonthEvent; today: string; on: boolean; dim: boolean; delay: number }) {
  const c = styleOf(event).color;
  const over = lastDay(event) < today;
  const cancelled = event.status === "cancelled";
  return (
    <span className="absolute inset-0 transition-opacity duration-300" style={{ opacity: dim ? 0.15 : over ? 0.5 : 1 }}>
      {star.trail !== null && (
        <span
          className={cn("absolute h-[5px] -translate-y-1/2 rounded-full", css.reveal)}
          style={{ left: `${star.x}%`, width: `${Math.max(0, star.trail - star.x)}%`, top: `${star.y}%`, background: `linear-gradient(90deg, ${c}, ${c}55)`, boxShadow: `0 0 14px ${c}99`, "--rd": `${delay + 250}ms` } as React.CSSProperties}
        />
      )}
      {!star.continued && (
        <span className="absolute size-0" style={{ left: `${star.x}%`, top: `${star.y}%` }}>
          {on && <span className={cn("absolute -left-3 -top-3 size-6 rounded-full border-2", css.halo)} style={{ borderColor: c }} />}
          <span className={cn("absolute -left-[6px] -top-[6px] size-3 sm:-left-2 sm:-top-2 sm:size-4", css.pop)} style={{ animationDelay: `${delay}ms` }}>
            <span
              className={cn("block size-full rounded-full transition-transform duration-300", on && "scale-125")}
              style={cancelled ? { border: `2px solid ${c}` } : { background: `radial-gradient(circle, #fff 0 24%, ${c} 62%)`, boxShadow: `0 0 10px 2px ${c}, 0 0 30px 6px ${c}66` }}
            />
          </span>
        </span>
      )}
    </span>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
