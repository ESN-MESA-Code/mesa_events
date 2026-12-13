// Dates, prices and categories as the website shows them. Always Munich time
// (pages are rendered on a server in any time zone).
import type { SiteEvent, SiteFamily } from "@/lib/public-data";

export const SITE_TIME_ZONE = "Europe/Berlin";

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TIME_ZONE, ...opts });
const DAY = fmt({ day: "numeric" });
const MONTH_SHORT = fmt({ month: "short" });
const WEEKDAY = fmt({ weekday: "short" });
const LONG_DATE = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const MEDIUM_DATE = fmt({ weekday: "short", day: "numeric", month: "short" });
const TIME = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
const YMD = new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The typographic date block: "17" + "DEC". */
export function dateBlock(iso: string): { day: string; month: string; weekday: string } {
  const d = new Date(iso);
  return { day: DAY.format(d), month: MONTH_SHORT.format(d).replace(".", "").slice(0, 3).toUpperCase(), weekday: WEEKDAY.format(d) };
}

export const longDate = (iso: string) => LONG_DATE.format(new Date(iso));
export const mediumDate = (iso: string) => MEDIUM_DATE.format(new Date(iso));
export const time = (iso: string) => TIME.format(new Date(iso));

/** "18:00–23:00", or "18:00" when the end is unknown or on another day. */
export function timeRange(startsAt: string, endsAt: string | null): string {
  if (!endsAt) return time(startsAt);
  const sameDay = YMD.format(new Date(startsAt)) === YMD.format(new Date(endsAt));
  return sameDay ? `${time(startsAt)}–${time(endsAt)}` : `${time(startsAt)} – ${mediumDate(endsAt)}, ${time(endsAt)}`;
}

/** Calendar day in Munich, "2026-12-17". */
export const ymd = (iso: string | Date) => YMD.format(typeof iso === "string" ? new Date(iso) : iso);

/** Monday (Munich calendar day) of the week the event is in, "2026-12-14". */
export function weekStart(iso: string): string {
  const day = ymd(iso);
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** "This week", "Next week" or "Week of 12 January". */
export function weekLabel(monday: string, today: Date = new Date()): string {
  const current = weekStart(today.toISOString());
  const next = new Date(`${current}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 7);
  if (monday === current) return "This week";
  if (monday === next.toISOString().slice(0, 10)) return "Next week";
  if (monday < current) return "Earlier";
  return `Week of ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${monday}T12:00:00Z`))}`;
}

/** "Free", "€ 15.00" or "Price TBA". */
export function priceLabel(e: Pick<SiteEvent, "priceCents" | "priceTba">): string {
  if (e.priceTba || e.priceCents === null) return "Price TBA";
  if (e.priceCents === 0) return "Free";
  return `€ ${(e.priceCents / 100).toFixed(2)}`;
}

export const isFree = (e: Pick<SiteEvent, "priceCents" | "priceTba">) => !e.priceTba && e.priceCents === 0;

export const FAMILY_LABEL: Record<SiteFamily, string> = {
  party: "Party",
  trip: "Trip",
  culture: "Culture",
  sport: "Sports",
  social: "Social",
};

/**
 * Category colours (ESN palette). Text on them: black on cyan, green and
 * orange; white on magenta (bold ≥ 19 px only) and dark blue.
 */
export const FAMILY_COLOUR: Record<SiteFamily | "none", { bg: string; fg: string; smallFg: string; name: string }> = {
  // fg: for bold text ≥ 19 px; smallFg: for smaller text (white on magenta is only 4.3:1).
  party: { bg: "#EC008C", fg: "#FFFFFF", smallFg: "#000000", name: "magenta" },
  trip: { bg: "#2E3192", fg: "#FFFFFF", smallFg: "#FFFFFF", name: "dark-blue" },
  culture: { bg: "#F47B20", fg: "#000000", smallFg: "#000000", name: "orange" },
  sport: { bg: "#7AC143", fg: "#000000", smallFg: "#000000", name: "green" },
  social: { bg: "#00AEEF", fg: "#000000", smallFg: "#000000", name: "cyan" },
  none: { bg: "#00AEEF", fg: "#000000", smallFg: "#000000", name: "cyan" },
};

export const familyColour = (f: SiteFamily | null) => FAMILY_COLOUR[f ?? "none"];

/** A map search for a place, opened on OpenStreetMap (no embed, no third-party request from our pages). */
export function mapLink(place: string): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${place}, München`)}`;
}
