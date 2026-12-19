// The description from the event's pretix page (round 2026-12-19). The
// pretix page is the final hand-off to the Erasmus students: when Comms
// changes the text there, the website shows that text – the description in
// the app is the fallback while pretix is not linked or not reachable.
//
// pretix's widget endpoint (/<organizer>/<event>/widget/product_list, public,
// no token, CORS *) returns the shop's "frontpage_text" as rendered HTML. We
// fetch it on the server, only from the configured pretix host (and the
// organizer, when PRETIX_ORGANIZER is set), and turn it into plain text that
// the page renders as text – never as HTML.

const DEFAULT_PRETIX = "https://pretix.eu";
const MAX_TEXT = 12_000;

/** The widget URL for a ticket page on the configured pretix, or null for any other address. */
export function pretixWidgetUrl(ticketUrl: string | null | undefined, env: Record<string, string | undefined> = process.env): string | null {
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
  if (env.PRETIX_ORGANIZER && organizer.toLowerCase() !== env.PRETIX_ORGANIZER.toLowerCase()) return null;
  return `${base.origin}${prefix}/${organizer}/${event}/widget/product_list`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", euro: "€", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };

/**
 * pretix's rendered markdown → plain text: paragraphs and line breaks kept,
 * list items as "• ", links as "text (address)" (the page links addresses
 * again), every other tag dropped, entities decoded.
 */
export function htmlToText(html: string): string {
  let s = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "");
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
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT);
}

/** The pretix page's text for the website, or null (not pretix, not reachable, empty). Cached with the page (10 minutes). */
export async function fetchPretixText(ticketUrl: string | null | undefined, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const widget = pretixWidgetUrl(ticketUrl);
  if (!widget) return null;
  try {
    const res = await fetchFn(widget, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(4000), next: { revalidate: 600 } } as RequestInit);
    if (!res.ok) return null;
    const body = (await res.json()) as { frontpage_text?: unknown };
    const text = typeof body.frontpage_text === "string" ? htmlToText(body.frontpage_text) : "";
    return text || null;
  } catch {
    return null;
  }
}
