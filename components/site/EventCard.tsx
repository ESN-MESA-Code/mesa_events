import Link from "next/link";
import type { SiteEvent } from "@/lib/public-data";
import { FAMILY_LABEL, dateBlock, familyColour, priceLabel, time } from "@/lib/site/format";
import { cn } from "@/lib/utils";
import { EventCover } from "./Photo";

/** The typographic date block ("17 DEC") in the event's category colour. */
export function DateBlock({ event, size = "md" }: { event: Pick<SiteEvent, "startsAt" | "family">; size?: "md" | "lg" }) {
  const d = dateBlock(event.startsAt);
  const c = familyColour(event.family);
  return (
    <div
      className={cn("flex shrink-0 flex-col items-center justify-center rounded-[16px] font-black leading-none", size === "lg" ? "h-28 w-28 gap-1.5" : "h-[76px] w-[76px] gap-1")}
      style={{ backgroundColor: c.bg, color: c.fg }}
    >
      <span className={size === "lg" ? "text-[52px]" : "text-[34px]"}>{d.day}</span>
      {/* ≥ 19 px bold: also readable in white on magenta */}
      <span className={cn("tracking-[0.08em]", size === "lg" ? "text-[22px]" : "text-[19px]")}>{d.month}</span>
    </div>
  );
}

export function FamilyChip({ family, className }: { family: SiteEvent["family"]; className?: string }) {
  if (!family) return null;
  return <span className={cn("inline-flex items-center rounded-full bg-paper px-3 py-1 text-[13px] font-black uppercase tracking-[0.06em] text-blue", className)}>{FAMILY_LABEL[family]}</span>;
}

export function StatusBadge({ event }: { event: Pick<SiteEvent, "status"> }) {
  if (event.status !== "cancelled") return null;
  return <span className="inline-flex items-center rounded-full bg-ink px-3 py-1 text-[13px] font-black uppercase tracking-[0.06em] text-paper">Cancelled</span>;
}

/** "Tickets ↗" on a card: straight to the event's pretix page, above the card's own link. */
export function TicketLink({ event }: { event: Pick<SiteEvent, "ticketUrl" | "status" | "title"> }) {
  if (!event.ticketUrl || event.status !== "upcoming") return null;
  return (
    <a href={event.ticketUrl} target="_blank" rel="noopener" className="relative z-10 inline-flex min-h-11 items-center gap-1 rounded-full bg-blue px-4 text-[15px] font-black text-paper transition-colors hover:bg-ink" data-testid="ticket-link">
      Tickets <span aria-hidden="true">↗</span>
      <span className="sr-only"> for {event.title} (pretix, opens in a new tab)</span>
    </a>
  );
}

/**
 * An event as a card (round 2026-12-19): every card has the same picture
 * area, so a row of cards lines up. With a cover photo (covers come from a
 * past event's photos) the photo, with the date block on it; without one a
 * flat poster in the category colour – the date set large, the way ESN
 * posters set it – never a fake placeholder picture. Title, time and place,
 * price below. The whole card links to the event page.
 */
export function EventCard({ event, headingLevel = 3, className, sizes = "(min-width: 1024px) 300px, (min-width: 640px) 50vw, 85vw" }: { event: SiteEvent; headingLevel?: 2 | 3 | 4; className?: string; sizes?: string }) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const meta = [`${dateBlock(event.startsAt).weekday} ${time(event.startsAt)}`, event.location?.split(",")[0]].filter(Boolean).join(" · ");
  const cancelled = event.status === "cancelled";
  return (
    <article className={cn("group relative flex h-full flex-col gap-3.5", className)}>
      <div className={cn("relative overflow-hidden rounded-[20px]", cancelled && "opacity-60")}>
        {event.coverImageUrl ? (
          <>
            <EventCover
              url={event.coverImageUrl}
              alt={`Photo: ${event.title}`}
              family={event.family}
              sizes={sizes}
              className="aspect-[4/3] w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
            />
            <div className="absolute bottom-3 left-3 rounded-[20px] bg-paper p-1">
              <DateBlock event={event} />
            </div>
          </>
        ) : (
          <Poster event={event} />
        )}
        <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-2">
          <FamilyChip family={event.family} />
          <StatusBadge event={event} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 px-1">
        <H className="display text-[21px] leading-tight text-ink">
          <Link href={`/events/${event.slug}`} className={cn("after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:underline-offset-4", cancelled && "line-through")}>
            {event.title}
          </Link>
        </H>
        <p className="text-[15px] text-quiet">{meta}</p>
        <p className="mt-auto flex min-h-11 items-center justify-between gap-3 pt-1 text-[16px] font-black text-blue">
          {priceLabel(event)}
          <TicketLink event={event} />
        </p>
      </div>
    </article>
  );
}

/** The picture area of an event without a cover: the date, large, on the category's flat colour. */
function Poster({ event }: { event: SiteEvent }) {
  const d = dateBlock(event.startsAt);
  const c = familyColour(event.family);
  return (
    <div aria-hidden="true" className="flex aspect-[4/3] w-full flex-col justify-end p-5 font-black leading-none" style={{ backgroundColor: c.bg, color: c.fg }} data-testid="event-card-poster">
      <span className="text-[19px] tracking-[0.08em]">
        {d.weekday.toUpperCase()} · {time(event.startsAt)}
      </span>
      <span className="mt-1 flex items-baseline gap-3">
        <span className="display text-[88px] leading-[0.9] tracking-[-0.03em]">{d.day}</span>
        <span className="text-[28px] tracking-[0.08em]">{d.month}</span>
      </span>
    </div>
  );
}
