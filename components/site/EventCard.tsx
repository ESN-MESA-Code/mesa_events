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

/**
 * An event as a card, photo first: the cover at 4:5 (or the category colour
 * with the star), the date block and category on it; title, time and place,
 * price below. The whole card links to the event page.
 */
export function EventCard({ event, headingLevel = 3, className, sizes = "(min-width: 1024px) 300px, (min-width: 640px) 50vw, 85vw" }: { event: SiteEvent; headingLevel?: 2 | 3 | 4; className?: string; sizes?: string }) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  const meta = [`${dateBlock(event.startsAt).weekday} ${time(event.startsAt)}`, event.location].filter(Boolean).join(" · ");
  return (
    <article className={cn("group relative flex h-full flex-col gap-4", className)}>
      <div className="relative overflow-hidden rounded-[20px]">
        <EventCover
          url={event.coverImageUrl}
          alt={`Photo: ${event.title}`}
          bg={familyColour(event.family).bg}
          sizes={sizes}
          className="aspect-[4/5] w-full transition-transform duration-500 ease-out group-hover:scale-[1.02] motion-reduce:transform-none"
        />
        <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
          <FamilyChip family={event.family} />
          <StatusBadge event={event} />
        </div>
        <div className="absolute bottom-3 left-3 rounded-[20px] bg-paper p-1">
          <DateBlock event={event} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-1">
        <H className="display text-[22px] leading-tight text-ink">
          <Link href={`/events/${event.slug}`} className="after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:underline-offset-4">
            {event.title}
          </Link>
        </H>
        <p className="text-[15px] text-quiet">{meta}</p>
        <p className="mt-auto pt-1 text-[16px] font-black text-blue">
          {priceLabel(event)}
          {event.ticketUrl && event.status !== "cancelled" && <span className="font-bold text-quiet"> · Tickets online</span>}
        </p>
      </div>
    </article>
  );
}
