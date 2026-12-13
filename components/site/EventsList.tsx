import Link from "next/link";
import type { SemesterStats, SiteEvent } from "@/lib/public-data";
import { EVENT_FAMILIES } from "@/lib/site/hostRouting";
import { FAMILY_LABEL } from "@/lib/site/format";
import { filterEvents, filterHref, groupByWeek, pastOfSemester, type EventsFilter } from "@/lib/site/events";
import { EVENTS_PAGE } from "@/content/site/pages";
import { SITE } from "@/content/site/site";
import { cn } from "@/lib/utils";
import { EventCard } from "./EventCard";
import { ArrowLink, PageHero } from "./ui";

/**
 * /events: upcoming events grouped by week, filter chips (links with query
 * parameters – they work without JavaScript; each filter is its own static
 * page, see lib/site/hostRouting.ts), this semester's past events folded below.
 */
export function EventsList({ upcoming, past, stats, filter }: { upcoming: SiteEvent[]; past: SiteEvent[]; stats: SemesterStats | null; filter: EventsFilter }) {
  const shown = filterEvents(upcoming, filter);
  const weeks = groupByWeek(shown);
  const earlier = pastOfSemester(past, stats?.startsOn ?? null);
  const filtered = filter.family !== null || filter.free;

  return (
    <>
      <PageHero title={EVENTS_PAGE.title} colour="cyan" lead={<p>{EVENTS_PAGE.lead}</p>} />

      <div className="site-container flex flex-col gap-12 py-10 sm:py-14">
        <nav aria-label="Filter events">
          <ul className="flex flex-wrap gap-2">
            <Chip href={filterHref({ family: null, free: filter.free })} active={filter.family === null}>
              {EVENTS_PAGE.all}
            </Chip>
            {EVENT_FAMILIES.map((f) => (
              <Chip key={f} href={filterHref({ family: filter.family === f ? null : f, free: filter.free })} active={filter.family === f}>
                {FAMILY_LABEL[f]}
              </Chip>
            ))}
            <Chip href={filterHref({ family: filter.family, free: !filter.free })} active={filter.free} toggle>
              {EVENTS_PAGE.freeOnly}
            </Chip>
          </ul>
        </nav>

        {weeks.length ? (
          weeks.map((w) => (
            <section key={w.key} aria-labelledby={`week-${w.key}`} className="flex flex-col gap-5">
              <h2 id={`week-${w.key}`} className="display text-[28px] text-blue sm:text-[32px]">
                {w.label}
              </h2>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {w.events.map((e) => (
                  <li key={e.id}>
                    <EventCard event={e} />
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

function Chip({ href, active, toggle, children }: { href: string; active: boolean; toggle?: boolean; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={active ? "true" : undefined}
        className={cn(
          "inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-5 text-[17px] font-bold transition-colors",
          active ? "border-blue bg-blue text-paper" : "border-blue text-blue hover:bg-blue/10"
        )}
      >
        {toggle && (
          <span aria-hidden="true" className={cn("inline-block h-3 w-3 rounded-full border-2", active ? "border-paper bg-paper" : "border-blue")} />
        )}
        {children}
      </Link>
    </li>
  );
}
