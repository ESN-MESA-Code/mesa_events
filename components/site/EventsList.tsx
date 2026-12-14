import Link from "next/link";
import type { SemesterStats, SiteEvent } from "@/lib/public-data";
import { EVENT_FAMILIES } from "@/lib/site/hostRouting";
import { ymd } from "@/lib/site/format";
import type { MonthEvent } from "@/lib/site/month";
import { BRIGHT_STYLES } from "@/lib/site/bright";
import { filterEvents, filterHref, groupByWeek, pastOfSemester, type EventsFilter } from "@/lib/site/events";
import { EVENTS_PAGE } from "@/content/site/pages";
import { SITE } from "@/content/site/site";
import { cn } from "@/lib/utils";
import { EventCard } from "./EventCard";
import { MonthCalendar } from "./MonthCalendar";
import { GlowField } from "./GlowField";
import { ArrowLink, PageHero, SectionHeading } from "./ui";

/**
 * /events: the month and what comes next at a glance (MonthCalendar),
 * then upcoming events grouped by week as large cards. The filter chips are links with
 * query parameters (they work without JavaScript; each filter is its own
 * static page, see lib/site/hostRouting.ts) and apply to both; this
 * semester's past events are in the calendar and folded below.
 */
export function EventsList({ upcoming, past, stats, filter }: { upcoming: SiteEvent[]; past: SiteEvent[]; stats: SemesterStats | null; filter: EventsFilter }) {
  const shown = filterEvents(upcoming, filter);
  const weeks = groupByWeek(shown);
  const earlier = pastOfSemester(past, stats?.startsOn ?? null);
  const filtered = filter.family !== null || filter.free;
  const all = [...earlier, ...upcoming];
  // Only what the calendar shows goes to the browser.
  const calendar: MonthEvent[] = filterEvents(all, filter).map(({ id, slug, title, startsAt, endsAt, family, status, location, priceCents, priceTba }) => ({ id, slug, title, startsAt, endsAt, family, status, location, priceCents, priceTba }));

  return (
    <>
      <PageHero compact title={EVENTS_PAGE.title} colour="cyan" lead={<p>{EVENTS_PAGE.lead}</p>} />

      <GlowField aria-labelledby="month-title" tone="cyan" className="pb-14 pt-2 sm:pb-20">
        <MonthCalendar
          events={calendar}
          today={ymd(new Date())}
          filters={
            <nav aria-label="Filter events" className="-mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
              <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
                <Chip href={filterHref({ family: null, free: filter.free })} active={filter.family === null}>
                  {EVENTS_PAGE.all}
                </Chip>
                {EVENT_FAMILIES.map((f) => (
                  <Chip key={f} href={filterHref({ family: filter.family === f ? null : f, free: filter.free })} active={filter.family === f} star={BRIGHT_STYLES[f].color}>
                    {BRIGHT_STYLES[f].label}
                  </Chip>
                ))}
                <Chip href={filterHref({ family: filter.family, free: !filter.free })} active={filter.free}>
                  {EVENTS_PAGE.freeOnly}
                </Chip>
              </ul>
            </nav>
          }
        />
      </GlowField>

      <div id="weeks" className="site-container flex scroll-mt-24 flex-col gap-12 py-14 sm:py-20">
        <SectionHeading eyebrow={EVENTS_PAGE.weeks.eyebrow} title={EVENTS_PAGE.weeks.title} />
        {weeks.length ? (
          weeks.map((w) => (
            <section key={w.key} aria-labelledby={`week-${w.key}`} className="flex flex-col gap-5">
              <h3 id={`week-${w.key}`} className="display text-[26px] text-blue sm:text-[30px]">
                {w.label}
              </h3>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {w.events.map((e) => (
                  <li key={e.id}>
                    <EventCard event={e} headingLevel={4} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-[20px] bg-mist p-6 text-[18px]">
            <p>{filtered && upcoming.length ? EVENTS_PAGE.none : EVENTS_PAGE.noneAtAll}</p>
            {filtered && upcoming.length ? <ArrowLink href="/events">Show all events</ArrowLink> : <ArrowLink href={SITE.instagram.url}>Instagram {SITE.instagram.handle}</ArrowLink>}
          </div>
        )}

        {earlier.length > 0 && (
          <details className="group rounded-[20px] bg-mist">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-6 text-[20px] font-black text-blue [&::-webkit-details-marker]:hidden">
              <span>
                {EVENTS_PAGE.past} <span className="font-bold text-quiet">({earlier.length})</span>
              </span>
              <span aria-hidden="true" className="text-3xl leading-none transition-[rotate] group-open:rotate-45">
                +
              </span>
            </summary>
            <ul className="grid gap-5 px-6 pb-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {earlier.map((e) => (
                <li key={e.id}>
                  <EventCard event={e} className="bg-paper" />
                </li>
              ))}
            </ul>
          </details>
        )}

        <p className="text-[16px] text-quiet">
          Tickets for events with registration are sold on{" "}
          <a href={SITE.tickets} target="_blank" rel="noopener" className="font-bold text-blue underline underline-offset-4">
            ESN Germany&apos;s ticket shop<span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Questions? Read our <Link href="/faq" className="font-bold text-blue underline underline-offset-4">FAQ</Link>.
        </p>
      </div>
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
          active ? "bg-blue text-paper ring-blue" : "bg-paper text-blue ring-line hover:ring-blue"
        )}
      >
        {star && <span aria-hidden="true" className="inline-block size-3 rounded-full" style={{ background: star }} />}
        {children}
      </Link>
    </li>
  );
}
