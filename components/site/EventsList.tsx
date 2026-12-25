import Link from "next/link";
import type { SemesterStats, SiteEvent } from "@/lib/public-data";
import { EVENT_FAMILIES } from "@/lib/site/hostRouting";
import { ymd } from "@/lib/site/format";
import { monthRange, type MonthEvent } from "@/lib/site/month";
import { BRIGHT_STYLES } from "@/lib/site/bright";
import { publicSiteUrl } from "@/lib/site/config";
import { filterEvents, filterHref, pastOfSemester, type EventsFilter } from "@/lib/site/events";
import { EVENTS_PAGE } from "@/content/site/pages";
import { SITE } from "@/content/site/site";
import { cn } from "@/lib/utils";
import { MonthCalendar } from "./MonthCalendar";
import { ArrowLink, PageHero } from "./ui";
import { MonthAgenda } from "./MonthAgenda";

/**
 * /events (round 2026-12-19, second pass): one calendar, each event once.
 * The filter chips under the headline (links with query parameters: they
 * work without JavaScript; each filter is its own static page, see
 * lib/site/hostRouting.ts), then MonthCalendar – a small month to navigate
 * and the chosen month's agenda day by day, with the events' pictures.
 * This semester's past events are in their months (folded away in the
 * current one).
 */
export function EventsList({ upcoming, past, stats, filter }: { upcoming: SiteEvent[]; past: SiteEvent[]; stats: SemesterStats | null; filter: EventsFilter }) {
  const today = ymd(new Date());
  const filtered = filter.family !== null || filter.free;
  const all = filterEvents([...pastOfSemester(past, stats?.startsOn ?? null), ...upcoming], filter);
  const shownAhead = filterEvents(upcoming, filter);
  const months = monthRange(all, today);
  const panels = Object.fromEntries(months.map((m) => [m, <MonthAgenda key={m} month={m} events={all} today={today} />]));
  // Only what the small month needs goes to the browser.
  const calendar: MonthEvent[] = all.map(({ id, slug, title, startsAt, endsAt, family, status, location, priceCents, priceTba }) => ({
    id,
    slug,
    title,
    startsAt,
    endsAt,
    family,
    status,
    location,
    priceCents,
    priceTba,
  }));

  const feed = `${publicSiteUrl().replace(/^https?:/, "webcal:")}/calendar.ics`;

  return (
    <>
      <PageHero compact title={EVENTS_PAGE.title} colour="cyan" lead={<p>{EVENTS_PAGE.lead}</p>} />

      <section aria-labelledby="month-title" className="site-container flex flex-col gap-8 pb-16 pt-8 sm:pb-20 sm:pt-10">
        {!shownAhead.length && (
          <div className="flex flex-col items-start gap-3 rounded-[20px] bg-mist p-6 text-[18px]">
            <p>{filtered && upcoming.length ? EVENTS_PAGE.none : EVENTS_PAGE.noneAtAll}</p>
            {filtered && upcoming.length ? <ArrowLink href="/events">Show all events</ArrowLink> : <ArrowLink href={SITE.instagram.url}>Instagram {SITE.instagram.handle}</ArrowLink>}
          </div>
        )}
        <MonthCalendar
          events={calendar}
          months={months}
          today={today}
          panels={panels}
          filters={
            <nav aria-label="Filter events" className="-mx-5 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
              <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
                <Chip href={filterHref({ family: null, free: filter.free })} active={filter.family === null}>
                  {EVENTS_PAGE.all}
                </Chip>
                {EVENT_FAMILIES.map((f) => (
                  <Chip
                    key={f}
                    href={filterHref({
                      family: filter.family === f ? null : f,
                      free: filter.free,
                    })}
                    active={filter.family === f}
                    star={BRIGHT_STYLES[f].color}
                  >
                    {BRIGHT_STYLES[f].label}
                  </Chip>
                ))}
                <Chip
                  href={filterHref({
                    family: filter.family,
                    free: !filter.free,
                  })}
                  active={filter.free}
                >
                  {EVENTS_PAGE.freeOnly}
                </Chip>
              </ul>
            </nav>
          }
        />
        <p className="text-[16px] text-quiet" data-testid="subscribe-events">
          Never miss an event: add all of them to{" "}
          <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}`} target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
            Google Calendar
            <span className="sr-only"> (opens in a new tab)</span>
          </a>{" "}
          or{" "}
          <a href={feed} className="font-bold text-blue underline underline-offset-4">
            Apple Calendar / Outlook
          </a>
          . Your calendar then updates by itself.
        </p>
        <p className="text-[16px] text-quiet">
          Tickets for events with registration are sold on{" "}
          <a href={SITE.tickets} target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
            ESN Germany&apos;s ticket shop
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Questions? Read our{" "}
          <Link href="/faq" className="font-bold text-blue underline underline-offset-4">
            FAQ
          </Link>
          .
        </p>
      </section>
    </>
  );
}

function Chip({ href, active, star, children }: { href: string; active: boolean; /** the category's colour: the chips are the calendar's legend too */ star?: string; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={active ? "true" : undefined}
        className={cn(
          "inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-full px-5 text-[16px] font-bold ring-1 transition-colors",
          active ? "bg-blue text-paper ring-blue" : "bg-paper text-blue ring-line hover:ring-blue",
        )}
      >
        {star && <span aria-hidden="true" className="inline-block size-3 rounded-full" style={{ background: star }} />}
        {children}
      </Link>
    </li>
  );
}
