import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DateBlock, FamilyChip, StatusBadge } from "@/components/site/EventCard";
import { ShareButton } from "@/components/site/ShareButton";
import { EventCover } from "@/components/site/Photo";
import { ArrowLink, ButtonLink } from "@/components/site/ui";
import { EVENTS_PAGE } from "@/content/site/pages";
import { getEvent, getUpcomingEvents } from "@/lib/public-data";
import { appUrl } from "@/lib/site/config";
import { FAMILY_LABEL, familyColour, longDate, mapLink, priceLabel, timeRange } from "@/lib/site/format";
import { textParagraphs } from "@/lib/site/markdown";
import { isOver } from "@/lib/site/events";

// An event page: statically generated on its first visit and revalidated
// every 10 minutes (the internal tool's changes show up within one cycle).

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
  const summary = (textParagraphs(event.description)[0] ?? "").slice(0, 160);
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

  const c = familyColour(event.family);
  const over = isOver(event);
  const paragraphs = textParagraphs(event.description);
  const place = event.meetingPoint ?? event.location;
  const canBuy = event.ticketUrl && event.status === "upcoming" && !over;

  return (
    <article>
      {/* Photo first: the cover large (4:5 on phones, 16:9 from 640 px), or the category colour with the star */}
      <header className="site-container flex flex-col gap-5 pt-6 sm:pt-10">
        <ArrowLink href="/events" className="self-start text-[17px]">
          All events
        </ArrowLink>
        <div className="relative">
          <EventCover
            url={event.coverImageUrl}
            alt={`Photo: ${event.title}`}
            bg={c.bg}
            priority
            sizes="(min-width: 1360px) 1200px, (min-width: 1024px) calc(100vw - 160px), (min-width: 640px) calc(100vw - 64px), calc(100vw - 40px)"
            className="aspect-[4/5] w-full rounded-[24px] sm:aspect-[16/9]"
          />
          <div className="absolute inset-x-4 top-4 flex flex-wrap gap-2">
            <FamilyChip family={event.family} />
            <StatusBadge event={event} />
          </div>
          <div className="absolute -bottom-12 left-4 rounded-[24px] bg-paper p-2 sm:left-8">
            <DateBlock event={event} size="lg" />
          </div>
        </div>
        <h1 className="display mt-14 max-w-[22ch] text-[40px] leading-[1.04] text-blue sm:text-[56px] lg:text-[72px]">{event.title}</h1>
      </header>

      <div className="site-container site-grid gap-y-10 py-12 sm:py-16">
        {/* Facts first on phones, in a side box from 1024 px */}
        <aside className="col-span-4 sm:col-span-8 lg:col-span-4 lg:col-start-9 lg:row-start-1" aria-labelledby="facts-title">
          <div className="flex flex-col gap-6 rounded-[24px] bg-mist p-6 lg:sticky lg:top-28 lg:p-8">
            <h2 id="facts-title" className="sr-only">
              Event details
            </h2>
            <dl className="flex flex-col gap-5 text-[17px]">
              <Fact label="Date">{longDate(event.startsAt)}</Fact>
              <Fact label="Time">{timeRange(event.startsAt, event.endsAt)}</Fact>
              {event.meetingTime && <Fact label="Meeting time">{event.meetingTime}</Fact>}
              {place && (
                <Fact label={event.meetingPoint ? "Meeting point" : "Place"}>
                  <span className="block">{place}</span>
                  <a href={mapLink(place)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4">
                    Open map<span className="sr-only"> (OpenStreetMap, opens in a new tab)</span>
                  </a>
                </Fact>
              )}
              {event.meetingPoint && event.location && event.location !== event.meetingPoint && <Fact label="Destination">{event.location}</Fact>}
              <Fact label="Price">{priceLabel(event)}</Fact>
              {event.family && <Fact label="Category">{FAMILY_LABEL[event.family]}</Fact>}
            </dl>
            <div className="flex flex-col gap-3">
              {canBuy && (
                <ButtonLink href={event.ticketUrl!} external className="w-full">
                  Buy tickets
                </ButtonLink>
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

        <div className="col-span-4 flex flex-col gap-10 sm:col-span-8 lg:col-span-7 lg:row-start-1">
          {over && event.status !== "cancelled" && (
            <section aria-labelledby="how-was-it" className="flex flex-col gap-3 rounded-[24px] bg-green p-6 text-ink lg:p-8">
              <h2 id="how-was-it" className="display text-[28px] leading-tight">
                How was it?
              </h2>
              <p className="text-[18px]">Tell the volunteers who made this event happen – it takes a minute.</p>
              <ArrowLink href={`${appUrl()}/feedback`} tone="ink" className="text-[18px]">
                Give feedback
              </ArrowLink>
            </section>
          )}

          <section aria-labelledby="about-event" className="flex flex-col gap-4">
            <h2 id="about-event" className="display text-[28px] text-blue sm:text-[32px]">
              About this event
            </h2>
            {paragraphs.length ? (
              <div className="flex max-w-[68ch] flex-col gap-4 text-[17px] leading-relaxed lg:text-[18px]">
                {paragraphs.map((p, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {p}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-[17px] text-quiet">The description follows soon.</p>
            )}
            <p className="max-w-[68ch] text-[16px] text-quiet">{EVENTS_PAGE.lead}</p>
          </section>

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
        </div>
      </div>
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
