// The event's pretix page, read live (round 2026-12-19). The pretix page is
// the final hand-off to the Erasmus students: once an event is linked,
// what pretix says wins on the website and in the ESN Activities upload.
// Nothing is written back into the app's data – the app only compares and
// tells Comms when the two disagree (docs/DECISIONS.md).
//
// Two public addresses, no token:
//   /<organizer>/<event>/widget/product_list – the shop's front-page text
//     (rendered HTML), the location, the tickets with prices and
//     availability, and why booking is closed;
//   /<organizer>/<event>/ – the event page, whose schema.org data has the
//     exact start (and end) time.
// Only the configured pretix (default: ESN Germany's tickets.esn-germany.de,
// organiser esnmesamunich) is read. Text is turned into plain text and the
// pages render it as text – never as HTML.
import { plainLinks } from "@/lib/description/template";

const DEFAULT_PRETIX = "https://tickets.esn-germany.de";
const DEFAULT_ORGANIZER = "esnmesamunich";
const MAX_TEXT = 12_000;
const MAX_BYTES = 2_000_000;

export interface PretixEventRef {
  /** The event page, e.g. https://tickets.esn-germany.de/esnmesamunich/board-games-ws26-6/ */
  page: string;
  /** Its widget data. */
  widget: string;
}

/** The pretix event a ticket link points at, on the configured pretix only – or null for any other address. */
export function pretixEventRef(ticketUrl: string | null | undefined, env: Record<string, string | undefined> = process.env): PretixEventRef | null {
  if (!ticketUrl) return null;
  let url: URL;
  let base: URL;
  try {
    url = new URL(ticketUrl);
    base = new URL(env.PRETIX_URL || DEFAULT_PRETIX);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.host !== base.host) return null;
  const prefix = base.pathname.replace(/\/+$/, "");
  if (!url.pathname.startsWith(`${prefix}/`)) return null;
  const [organizer, event] = url.pathname.slice(prefix.length + 1).split("/");
  const slug = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
  if (!organizer || !event || !slug.test(organizer) || !slug.test(event)) return null;
  // The organiser: PRETIX_ORGANIZER; on the default pretix, ESN MESA's own; on another pretix without it, any.
  const only = env.PRETIX_ORGANIZER || (env.PRETIX_URL ? "" : DEFAULT_ORGANIZER);
  if (only && organizer.toLowerCase() !== only.toLowerCase()) return null;
  const page = `${base.origin}${prefix}/${organizer}/${event}/`;
  return { page, widget: `${page}widget/product_list` };
}

/** The widget address for a ticket link, or null. */
export function pretixWidgetUrl(ticketUrl: string | null | undefined, env: Record<string, string | undefined> = process.env): string | null {
  return pretixEventRef(ticketUrl, env)?.widget ?? null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", euro: "€", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

/**
 * pretix's rendered markdown → plain text: paragraphs and line breaks kept,
 * list items as "• ", links as "text (address)" (the page links addresses
 * again), every other tag dropped, entities decoded.
 */
export function htmlToText(html: string): string {
  // Line breaks in the HTML source are only spaces; <br> and blocks make the real ones.
  let s = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/\s*\n\s*/g, " ");
  s = s.replace(/<a\b[^>]*href\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) => {
    const t = text.replace(/<[^>]+>/g, "").trim();
    const h = href.trim();
    return /^https?:\/\//i.test(h) && !t.includes(h.replace(/^https?:\/\//i, "")) ? `${t} (${h})` : t || h;
  });
  s = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|ul|ol|blockquote|table|tr)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
  return s
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT);
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain text → simple HTML paragraphs (for the ESN Activities form). Everything escaped. */
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** What the website and the checks use from a pretix event. Every field may be missing. */
export interface PretixPage {
  /** The event page it was read from. */
  url: string;
  name: string | null;
  /** ISO times from the event page's schema.org data. */
  startsAt: string | null;
  endsAt: string | null;
  /** One line ("Schellingstraße 3"). */
  location: string | null;
  /** The front-page text, plain. */
  text: string | null;
  /** Every ticket price in cents, lowest first (empty: no tickets shown). */
  pricesCents: number[];
  /** Tickets are listed and none can be bought. */
  soldOut: boolean;
  waitingList: boolean;
  /** pretix's own reason when it sells nothing now ("The booking period for this event is over."). */
  closedMessage: string | null;
}

type WidgetAvail = unknown[] | null | undefined;
interface WidgetItem {
  price?: { gross?: unknown } | null;
  min_price?: unknown;
  max_price?: unknown;
  avail?: WidgetAvail;
  variations?: { price?: { gross?: unknown } | null; avail?: WidgetAvail }[];
}
export interface WidgetBody {
  name?: unknown;
  frontpage_text?: unknown;
  location?: unknown;
  items_by_category?: { items?: WidgetItem[] }[];
  error?: unknown;
  waiting_list_enabled?: unknown;
}

const cents = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n < 100_000 ? Math.round(n * 100) : null;
};
const isoOrNull = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const oneLine = (html: unknown): string | null => {
  if (typeof html !== "string") return null;
  const t = htmlToText(html)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(", ");
  return t || null;
};

/** The widget's answer → the parts of a PretixPage it holds. */
export function parseWidget(body: WidgetBody): Omit<PretixPage, "url" | "startsAt" | "endsAt"> {
  const prices: number[] = [];
  const avails: number[] = [];
  for (const cat of body.items_by_category ?? []) {
    for (const item of cat.items ?? []) {
      if (Array.isArray(item.variations) && item.variations.length) {
        for (const v of item.variations) {
          const p = cents(v.price?.gross);
          if (p !== null) prices.push(p);
          if (Array.isArray(v.avail)) avails.push(Number(v.avail[0]));
        }
      } else {
        const p = cents(item.price?.gross) ?? cents(item.min_price);
        if (p !== null) prices.push(p);
        const max = cents(item.max_price);
        if (max !== null) prices.push(max);
        if (Array.isArray(item.avail)) avails.push(Number(item.avail[0]));
      }
    }
  }
  const text = typeof body.frontpage_text === "string" ? htmlToText(body.frontpage_text) : "";
  return {
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : null,
    location: oneLine(body.location),
    text: text || null,
    pricesCents: [...new Set(prices)].sort((a, b) => a - b),
    // pretix: 100 = available; below = reserved, ordered or gone.
    soldOut: avails.length > 0 && avails.every((a) => a < 100),
    waitingList: body.waiting_list_enabled === true,
    closedMessage: typeof body.error === "string" && body.error.trim() ? body.error.trim().slice(0, 300) : null,
  };
}

/** The schema.org Event on a pretix event page → its start and end. */
export function parseEventTimes(html: string): { startsAt: string | null; endsAt: string | null } {
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]) as { "@type"?: unknown; startDate?: unknown; endDate?: unknown };
      if (data["@type"] === "Event") return { startsAt: isoOrNull(data.startDate), endsAt: isoOrNull(data.endDate) };
    } catch {
      // Not JSON – try the next one.
    }
  }
  return { startsAt: null, endsAt: null };
}

async function get(url: string, accept: string, fetchFn: typeof fetch): Promise<string | null> {
  try {
    const res = await fetchFn(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(4000), next: { revalidate: 600 } } as RequestInit);
    if (!res.ok) return null;
    const body = await res.text();
    return body.length > MAX_BYTES ? null : body;
  } catch {
    return null;
  }
}

/** The pretix event behind a ticket link, or null (not our pretix, not reachable). Cached 10 minutes. */
export async function fetchPretixPage(ticketUrl: string | null | undefined, fetchFn: typeof fetch = fetch): Promise<PretixPage | null> {
  const ref = pretixEventRef(ticketUrl);
  if (!ref) return null;
  const [widget, page] = await Promise.all([get(ref.widget, "application/json", fetchFn), get(ref.page, "text/html", fetchFn)]);
  if (!widget) return null;
  let body: WidgetBody;
  try {
    body = JSON.parse(widget) as WidgetBody;
  } catch {
    return null;
  }
  return { url: ref.page, ...parseWidget(body), ...(page ? parseEventTimes(page) : { startsAt: null, endsAt: null }) };
}

/** The pretix page's text for the website, or null. */
export async function fetchPretixText(ticketUrl: string | null | undefined, fetchFn: typeof fetch = fetch): Promise<string | null> {
  return (await fetchPretixPage(ticketUrl, fetchFn))?.text ?? null;
}

/** "Free", "€ 2.50", "€ 2.50 – € 3.50", or null without tickets. */
export function pretixPriceLabel(pricesCents: number[]): string | null {
  if (!pricesCents.length) return null;
  const euro = (c: number) => `€ ${(c / 100).toFixed(2)}`;
  const lo = pricesCents[0];
  const hi = pricesCents[pricesCents.length - 1];
  if (hi === 0) return "Free";
  if (lo === hi) return euro(lo);
  return lo === 0 ? `Free – ${euro(hi)}` : `${euro(lo)} – ${euro(hi)}`;
}

/** Letters and digits only, lower case: "is this the same text?" without punctuation, emoji or layout. */
const bare = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");

export interface PretixDifference {
  field: "date" | "price" | "text" | "unreadable";
  message: string;
}

/**
 * Where the linked pretix page disagrees with the app – for Comms to decide
 * what to fix (nothing is copied either way).
 */
export function pretixDifferences(
  app: { startsAt: string; priceCents: number | null; approvedText: string | null },
  page: PretixPage | null,
  fmt: (iso: string) => string,
): PretixDifference[] {
  if (!page) return [{ field: "unreadable", message: "The website cannot read this pretix page – check that the link is an event of the ESN MESA shop." }];
  const out: PretixDifference[] = [];
  if (page.startsAt && Math.abs(Date.parse(page.startsAt) - Date.parse(app.startsAt)) >= 60_000) {
    out.push({ field: "date", message: `pretix says ${fmt(page.startsAt)}, the app ${fmt(app.startsAt)}.` });
  }
  if (page.pricesCents.length && app.priceCents !== null && !page.pricesCents.includes(app.priceCents)) {
    out.push({ field: "price", message: `pretix sells at ${pretixPriceLabel(page.pricesCents)}, the app says ${app.priceCents === 0 ? "free" : `€ ${(app.priceCents / 100).toFixed(2)}`}.` });
  }
  if (page.text && app.approvedText && bare(page.text) !== bare(plainLinks(app.approvedText))) {
    out.push({ field: "text", message: "The text on pretix differs from the approved description – the website and ESN Activities show pretix's." });
  }
  return out;
}

/**
 * The event as the website shows it: pretix's start, place and prices win
 * when the linked page has them (the end moves with the start); the app's
 * values otherwise.
 */
export function withPretix<T extends { startsAt: string; endsAt: string | null; location: string | null; priceCents: number | null; priceTba: boolean }>(e: T, p: PretixPage | null): T {
  if (!p) return e;
  const startsAt = p.startsAt ?? e.startsAt;
  const shift = Date.parse(startsAt) - Date.parse(e.startsAt);
  const endsAt = p.endsAt ?? (e.endsAt ? new Date(Date.parse(e.endsAt) + shift).toISOString() : null);
  const priced = p.pricesCents.length > 0;
  return { ...e, startsAt, endsAt, location: p.location ?? e.location, priceCents: priced ? p.pricesCents[0] : e.priceCents, priceTba: priced ? false : e.priceTba };
}
