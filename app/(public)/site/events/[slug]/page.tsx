import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DateBlock, FamilyChip, StatusBadge } from "@/components/site/EventCard";
import { EventDescription } from "@/components/site/EventDescription";
import { GlowField } from "@/components/site/GlowField";
import { ShareButton } from "@/components/site/ShareButton";
import { EventCover } from "@/components/site/Photo";
import { ArrowLink, ButtonLink } from "@/components/site/ui";
import { EVENTS_PAGE } from "@/content/site/pages";
import { getEvent, getUpcomingEvents } from "@/lib/public-data";
import { appUrl } from "@/lib/site/config";
import { plainDescription } from "@/lib/site/description";
import { isFree, longDate, mapLink, priceLabel, timeRange } from "@/lib/site/format";
import { textParagraphs } from "@/lib/site/markdown";
import { isOver } from "@/lib/site/events";
import { TINT, toneOf } from "@/lib/site/bright";
import { fetchPretixText } from "@/lib/site/pretixText";

// An event page: statically generated on its first visit and revalidated
// every 10 minutes (the internal tool's changes show up within one cycle).
// The description comes from the event's pretix page when it has one
// (round 2026-12-19): that is what Comms keeps up to date for the students.

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getUpcomingEvents(40)).map((e) => ({ slug: e.slug }));
}

type Props = { params: Promise<{ slug: string }> };

/** Organiser names never go into metadata (visitors see them on the page only). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEvent((await params).slug);
  if (!event) return { title: "Event not found", robots: { index: false } };
  const when = `${longDate(event.startsAt)}, ${timeRange(event.startsAt, event.endsAt)}`;
  const bits = [when, event.location, priceLabel(event)].filter(Boolean).join(" · ");
  const summary = (event.details ? event.details.intro.join(" ") : (textParagraphs(plainDescription(event.description))[0] ?? "")).slice(0, 160);
  const description = summary ? `${bits}. ${summary}` : bits;
  const title = event.status === "cancelled" ? `Cancelled: ${event.title}` : event.title;
  return {
    title,
    description,
    alternates: { canonical: `/events/${event.slug}` },
    // The image: opengraph-image.tsx next to this page (title, date, category colour, logo).
    openGraph: { type: "website", siteName: "ESN MESA München", locale: "en_GB", title, description, url: `/events/${event.slug}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function EventPage({ params }: Props) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();

  const tone = toneOf(event.family);
  const over = isOver(event);
  const place = event.meetingPoint ?? event.location;
  // The pretix page the Events and Comms teams saved for the event.
  const tickets = event.status === "upcoming" && !over ? event.ticketUrl : null;
  const ticketLabel = isFree(event) ? "Get your free ticket" : "Get tickets";
  const pretixText = await fetchPretixText(event.ticketUrl);

  return (
    <article>
      <GlowField as="header" tone={tone}>
        <div className="site-container grid gap-8 pb-12 pt-6 sm:pb-16 sm:pt-8 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-20">
          <Link href="/events" className="inline-flex min-h-11 items-center gap-1 justify-self-start text-[17px] font-black text-blue underline-offset-4 hover:underline lg:col-span-12 lg:-mb-6">
            <span aria-hidden="true">←</span> All events
          </Link>
          {/* Photo first on phones, beside the title from 1024 px */}
          <div className="relative lg:order-2 lg:col-span-5">
            <EventCover
              url={event.coverImageUrl}
              alt={`Photo: ${event.title}`}
              family={event.family}
              priority
              sizes="(min-width: 1024px) 480px, (min-width: 640px) calc(100vw - 64px), calc(100vw - 40px)"
              className="aspect-[4/3] w-full rounded-[24px] shadow-[0_30px_80px_rgba(46,49,146,.25)] sm:aspect-[16/9] lg:aspect-[4/5]"
            />
            <div className="absolute bottom-4 left-4 rounded-[24px] bg-paper p-1.5">
              <DateBlock event={event} size="lg" />
            </div>
          </div>
          <div className="flex min-w-0 flex-col items-start gap-5 lg:order-1 lg:col-span-7">
            <div className="flex flex-wrap gap-2">
              <FamilyChip family={event.family} className="ring-1 ring-line" />
              <StatusBadge event={event} />
            </div>
            <h1 className="display text-[40px] leading-[1.03] text-blue [overflow-wrap:anywhere] sm:text-[56px] lg:text-[68px]">{event.title}</h1>
            {event.details?.hook && <p className="max-w-[32ch] text-[21px] leading-snug sm:text-[25px]">Are you ready for {event.details.hook}?</p>}
            <p className="text-[18px] font-bold" style={{ color: TINT[tone].strong }}>
              {longDate(event.startsAt)} · {timeRange(event.startsAt, event.endsAt)}
            </p>
            {tickets && (
              <ButtonLink href={tickets} external className="min-h-14 px-8 text-[21px]" data-testid="get-tickets">
                {ticketLabel}
                {!isFree(event) && event.priceCents !== null && <span className="font-bold">· {priceLabel(event)}</span>}
              </ButtonLink>
            )}
          </div>
        </div>
      </GlowField>

      <div className="site-container site-grid gap-y-12 py-12 sm:py-16 lg:py-20">
        {/* Facts first on phones, in a side box from 1024 px */}
        <aside className="col-span-4 sm:col-span-8 lg:col-span-4 lg:col-start-9 lg:row-start-1" aria-labelledby="facts-title">
          <div className="flex flex-col gap-6 rounded-[24px] bg-mist p-6 lg:sticky lg:top-28 lg:p-8">
            <h2 id="facts-title" className="sr-only">
              Event details
            </h2>
            <dl className="flex flex-col gap-5 text-[17px]">
              <Fact label="When">
                {longDate(event.startsAt)}
                <span className="block">{timeRange(event.startsAt, event.endsAt)}</span>
              </Fact>
              {event.meetingTime && <Fact label="Meeting time">{event.meetingTime.slice(0, 5)}</Fact>}
              {place && (
                <Fact label={event.meetingPoint ? "Meeting point" : "Where"}>
                  <span className="block">{place}</span>
                  <a href={mapLink(place)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4">
                    Open map<span className="sr-only"> (OpenStreetMap, opens in a new tab)</span>
                  </a>
                </Fact>
              )}
              {event.meetingPoint && event.location && event.location !== event.meetingPoint && <Fact label="Destination">{event.location}</Fact>}
              <Fact label="Price">
                {priceLabel(event)}
                {event.details?.priceNote && <span className="block text-[16px] font-normal text-quiet">{event.details.priceNote}</span>}
              </Fact>
            </dl>
            <div className="flex flex-col gap-3">
              {tickets && (
                <>
                  <ButtonLink href={tickets} external className="w-full">
                    {ticketLabel}
                  </ButtonLink>
                  <p className="text-center text-[15px] text-quiet">Tickets on {new URL(tickets).hostname.replace(/^www\./, "")}</p>
                </>
              )}
              {event.status === "cancelled" ? (
                <p className="rounded-[14px] bg-ink px-4 py-3 font-bold text-paper">This event is cancelled.</p>
              ) : !over ? (
                <a href={`/events/${event.slug}/calendar.ics`} download={`${event.slug}.ics`} className="inline-flex min-h-12 w-full items-center justify-center rounded-full border-2 border-blue px-6 text-[19px] font-black text-blue hover:bg-blue hover:text-paper">
                  Add to calendar
                </a>
              ) : null}
              <div className="flex flex-wrap items-center gap-3">
                <ShareButton title={event.title} path={`/events/${event.slug}`} />
              </div>
            </div>
          </div>
        </aside>

        <div className="col-span-4 flex flex-col gap-12 sm:col-span-8 sm:gap-14 lg:col-span-7 lg:row-start-1">
          {over && event.status !== "cancelled" && (
            <GlowField card tone="green" aria-labelledby="how-was-it" className="flex flex-col gap-3 rounded-[24px] p-6 lg:p-8">
              <h2 id="how-was-it" className="display text-[28px] leading-tight text-blue">
                How was it?
              </h2>
              <p className="text-[18px]">Tell the volunteers who made this event happen – it takes a minute.</p>
              <ArrowLink href={`${appUrl()}/feedback`} className="text-[18px]">
                Give feedback
              </ArrowLink>
            </GlowField>
          )}

          <EventDescription event={event} pretixText={pretixText} />

          {event.organisers.length > 0 && (
            <section aria-labelledby="organisers" className="flex flex-col gap-3">
              <h2 id="organisers" className="display text-[24px] text-blue">
                Organised by
              </h2>
              <ul className="flex flex-wrap gap-2">
                {event.organisers.map((name) => (
                  <li key={name} className="rounded-full bg-mist px-4 py-2 text-[17px] font-bold">
                    {name}
                  </li>
                ))}
              </ul>
              <p className="text-[15px] text-quiet">Volunteers of ESN MESA – thank you!</p>
            </section>
          )}
          {/* "Just come by" – not where a ticket is needed. */}
          {!event.ticketUrl && event.status === "upcoming" && <p className="max-w-[68ch] text-[16px] text-quiet">{EVENTS_PAGE.lead}</p>}
        </div>
      </div>

      {/* Phones: the ticket button stays in reach. */}
      {tickets && (
        <div className="sticky bottom-0 z-20 flex items-center justify-between gap-4 border-t border-line bg-paper px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 text-blue lg:hidden">
          <span className="display text-[24px] leading-none">{priceLabel(event)}</span>
          <ButtonLink href={tickets} external>
            {ticketLabel}
          </ButtonLink>
        </div>
      )}
    </article>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-black uppercase tracking-[0.08em] text-quiet">{label}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}
