import Link from "next/link";
import type { SemesterStats, SiteEvent } from "@/lib/public-data";
import { EVENT_FAMILIES } from "@/lib/site/hostRouting";
import { dateBlock, familyColour, longDate, priceLabel, timeRange, ymd } from "@/lib/site/format";
import type { MonthEvent } from "@/lib/site/month";
import { NIGHT_STYLES } from "@/lib/site/night";
import { filterEvents, filterHref, groupByWeek, pastOfSemester, type EventsFilter } from "@/lib/site/events";
import { EVENTS_PAGE } from "@/content/site/pages";
import { SITE } from "@/content/site/site";
import { cn } from "@/lib/utils";
import { EventCard, FamilyChip, StatusBadge } from "./EventCard";
import { MonthSky } from "./MonthSky";
import { NightField } from "./NightField";
import { EventCover } from "./Photo";
import { ArrowLink, PageHero, SectionHeading } from "./ui";

/**
 * /events: the month at a glance as a night sky (MonthSky), then upcoming
 * events grouped by week with their photos. The filter chips are links with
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
  const calendar: MonthEvent[] = all.map(({ id, slug, title, startsAt, endsAt, family, status, priceCents, priceTba }) => ({ id, slug, title, startsAt, endsAt, family, status, priceCents, priceTba }));

  return (
    <>
      <PageHero title={EVENTS_PAGE.title} colour="cyan" lead={<p>{EVENTS_PAGE.lead}</p>} />

      <NightField aria-labelledby="month-title" className="py-12 sm:py-16">
        <MonthSky
          events={calendar}
          cards={Object.fromEntries(all.map((e) => [e.id, <MonthCard key={e.id} event={e} />]))}
          shown={filterEvents(all, filter).map((e) => e.id)}
          today={ymd(new Date())}
          filters={
            <nav aria-label="Filter events" className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              <ul className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
                <Chip href={filterHref({ family: null, free: filter.free })} active={filter.family === null}>
                  {EVENTS_PAGE.all}
                </Chip>
                {EVENT_FAMILIES.map((f) => (
                  <Chip key={f} href={filterHref({ family: filter.family === f ? null : f, free: filter.free })} active={filter.family === f} star={NIGHT_STYLES[f].color}>
                    {NIGHT_STYLES[f].label}
                  </Chip>
                ))}
                <Chip href={filterHref({ family: filter.family, free: !filter.free })} active={filter.free}>
                  {EVENTS_PAGE.freeOnly}
                </Chip>
              </ul>
            </nav>
          }
        />
      </NightField>

      <div className="site-container flex flex-col gap-12 py-14 sm:py-20">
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

/** The calendar's card of one event: its photo, when, where, how much. The whole card links to its page. */
function MonthCard({ event: e }: { event: SiteEvent }) {
  const d = dateBlock(e.startsAt);
  const c = familyColour(e.family);
  return (
    <article className="group relative flex overflow-hidden rounded-[24px] bg-paper text-ink shadow-[0_24px_70px_rgba(0,0,0,.5)] lg:flex-col">
      <div className="relative w-[38%] shrink-0 lg:w-full">
        <EventCover url={e.coverImageUrl} alt={`Photo: ${e.title}`} bg={c.bg} sizes="(min-width: 1024px) 330px, 40vw" className="h-full min-h-44 w-full lg:aspect-[4/3] lg:h-auto" />
        <div className="absolute inset-x-3 top-3 hidden flex-wrap gap-2 lg:flex">
          <FamilyChip family={e.family} />
          <StatusBadge event={e} />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-5">
        <p className="text-[14px] font-black uppercase tracking-[0.06em] text-blue">
          {d.weekday} {d.day} {d.month}
          {e.status === "cancelled" && <span className="text-ink lg:hidden"> · Cancelled</span>}
        </p>
        <h3 className="display text-[22px] leading-tight lg:text-[26px]">
          <Link href={`/events/${e.slug}`} className="after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:underline-offset-4">
            {e.title}
          </Link>
        </h3>
        <p className="text-[15px] text-quiet">
          <span className="sr-only">{longDate(e.startsAt)}, </span>
          {timeRange(e.startsAt, e.endsAt)}
          {e.location && ` · ${e.location}`}
        </p>
        <p className="mt-auto flex items-center justify-between gap-3 pt-2 text-[16px] font-black text-blue">
          {priceLabel(e)}
          <span aria-hidden="true" className="text-[22px] leading-none">
            →
          </span>
        </p>
      </div>
    </article>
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
          active ? "bg-paper text-blue ring-paper" : "bg-paper/[0.07] text-paper ring-paper/20 hover:bg-paper/15"
        )}
      >
        {star && <span aria-hidden="true" className="inline-block size-3 rounded-full" style={{ background: star, boxShadow: `0 0 10px ${star}` }} />}
        {children}
      </Link>
    </li>
  );
}
