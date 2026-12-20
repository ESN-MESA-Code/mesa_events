import Link from "next/link";
import type { SiteEvent } from "@/lib/public-data";
import { FAMILY_LABEL, dateBlock, familyColour, priceLabel, time, timeRange, ymd } from "@/lib/site/format";
import { monthName, monthOf } from "@/lib/site/month";
import { cn } from "@/lib/utils";
import { StatusBadge, TicketLink } from "./EventCard";
import { EventCover } from "./Photo";

/**
 * One month of /events as an agenda (round 2026-12-19): a large date per
 * day, the day's events below it as rows – the picture (cover, or a flat
 * tile in the category colour with the time), title, time and place, price
 * and tickets. Days already over this month are folded away at the top, so
 * what comes next is first. Server-rendered; EventsCalendar shows one month.
 */
export function MonthAgenda({ month, events, today }: { month: string; events: SiteEvent[]; today: string }) {
  const { name } = monthName(month);
  const inMonth = events.filter((e) => monthOf(e.startsAt) === month).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const days = groupByDay(inMonth);
  const earlier = days.filter((d) => d.date < today);
  const coming = days.filter((d) => d.date >= today);
  const pastMonth = month < today.slice(0, 7);

  if (!days.length) return <p className="rounded-[20px] bg-mist p-6 text-[18px]">Nothing is planned in {name} yet.</p>;

  return (
    <div className="flex flex-col gap-6">
      {earlier.length > 0 && !pastMonth && (
        <details id={`earlier-${month}`} className="group rounded-[20px] bg-mist">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 text-[17px] font-black text-blue [&::-webkit-details-marker]:hidden">
            <span>
              Earlier in {name} <span className="font-bold text-quiet">({earlier.reduce((n, d) => n + d.events.length, 0)})</span>
            </span>
            <span aria-hidden="true" className="text-2xl leading-none transition-[rotate] group-open:rotate-45">
              +
            </span>
          </summary>
          <div className="flex flex-col gap-6 px-5 pb-5">
            {earlier.map((d) => (
              <Day key={d.date} date={d.date} events={d.events} today={today} />
            ))}
          </div>
        </details>
      )}
      {(pastMonth ? days : coming).map((d) => (
        <Day key={d.date} date={d.date} events={d.events} today={today} />
      ))}
      {!pastMonth && !coming.length && <p className="text-[18px] text-quiet">Nothing more is planned in {name}.</p>}
    </div>
  );
}

function groupByDay(events: SiteEvent[]): { date: string; events: SiteEvent[] }[] {
  const out: { date: string; events: SiteEvent[] }[] = [];
  for (const e of events) {
    const date = ymd(e.startsAt);
    const last = out.at(-1);
    if (last?.date === date) last.events.push(e);
    else out.push({ date, events: [e] });
  }
  return out;
}

function Day({ date, events, today }: { date: string; events: SiteEvent[]; today: string }) {
  const d = dateBlock(`${date}T12:00:00Z`);
  const over = date < today;
  const label = date === today ? "Today" : date === tomorrow(today) ? "Tomorrow" : null;
  return (
    <section id={`day-${date}`} aria-labelledby={`day-${date}-title`} className="grid scroll-mt-28 gap-3 border-t-2 border-line pt-4 sm:grid-cols-[84px_minmax(0,1fr)] sm:gap-6 sm:pt-5" data-testid="agenda-day">
      {/* Phones: one line above the day's events; from 640 px a date column. */}
      <h3 id={`day-${date}-title`} className={cn("flex items-baseline gap-2 leading-none sm:flex-col sm:items-start sm:gap-0", over ? "text-quiet" : "text-blue")}>
        <span className="text-[14px] font-black uppercase tracking-[0.08em] sm:order-none">{d.weekday}</span>
        <span className="display text-[28px] leading-[0.95] sm:mt-1 sm:text-[52px]">{d.day}</span>
        <span className="text-[14px] font-black uppercase tracking-[0.08em]">{d.month}</span>
        {label && <span className="ml-1 self-center rounded-full bg-magenta px-2 py-0.5 text-[12px] font-black uppercase tracking-[0.06em] text-ink sm:ml-0 sm:mt-2 sm:self-start">{label}</span>}
      </h3>
      <ul className="flex flex-col gap-4">
        {events.map((e) => (
          <li key={e.id}>
            <AgendaEvent event={e} over={over} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function tomorrow(today: string): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function AgendaEvent({ event: e, over }: { event: SiteEvent; over: boolean }) {
  const c = familyColour(e.family);
  const cancelled = e.status === "cancelled";
  const place = e.location?.split(",")[0];
  return (
    <article className={cn("group relative flex gap-4 rounded-[20px] bg-paper p-2 ring-1 ring-line transition-shadow hover:ring-2 hover:ring-blue sm:gap-5 sm:p-2.5", (over || cancelled) && "opacity-70")} data-testid="agenda-event">
      <div className="relative w-[96px] shrink-0 self-start overflow-hidden rounded-[14px] sm:w-[168px] sm:self-stretch">
        {e.coverImageUrl ? (
          <EventCover url={e.coverImageUrl} alt={`Photo: ${e.title}`} family={e.family} sizes="(min-width: 640px) 168px, 92px" className="aspect-square h-full w-full sm:aspect-[4/3]" />
        ) : (
          <div aria-hidden="true" className="flex aspect-square h-full w-full flex-col justify-end p-2.5 font-black leading-none sm:aspect-[4/3] sm:p-3.5" style={{ backgroundColor: c.bg, color: c.fg }}>
            <span className="display text-[24px] tracking-[-0.01em] sm:text-[34px]">{time(e.startsAt)}</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-1 pr-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px] font-black uppercase tracking-[0.06em]">
          {e.family && (
            <span className="inline-flex items-center gap-1.5 text-quiet">
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: c.bg }} />
              {FAMILY_LABEL[e.family]}
            </span>
          )}
          <StatusBadge event={e} />
        </div>
        <h4 className="display text-[19px] leading-tight text-ink sm:text-[22px]">
          <Link href={`/events/${e.slug}`} className={cn("after:absolute after:inset-0 after:rounded-[20px] after:content-[''] group-hover:underline group-hover:underline-offset-4", cancelled && "line-through")}>
            {e.title}
          </Link>
        </h4>
        <p className="text-[15px] text-quiet">
          {timeRange(e.startsAt, e.endsAt)}
          {place && ` · ${place}`}
        </p>
        <p className="mt-auto flex min-h-11 items-center justify-between gap-3 text-[16px] font-black text-blue">
          {priceLabel(e)}
          <TicketLink event={e} />
        </p>
      </div>
    </article>
  );
}
