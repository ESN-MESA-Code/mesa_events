// The events list: filtering and grouping by week (pure; tests/unit/siteEvents.test.ts).
import { plainLinks } from "@/lib/description/template";
import type { SiteEvent, SiteFamily } from "@/lib/public-data";
import { isFree, weekLabel, weekStart } from "./format";

export type EventsFilter = { family: SiteFamily | null; free: boolean };

export function filterEvents(events: SiteEvent[], f: EventsFilter): SiteEvent[] {
  return events.filter((e) => (!f.family || e.family === f.family) && (!f.free || isFree(e)));
}

export function groupByWeek(events: SiteEvent[], today: Date = new Date()): { key: string; label: string; events: SiteEvent[] }[] {
  const groups = new Map<string, SiteEvent[]>();
  for (const e of [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const k = weekStart(e.startsAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.entries()].map(([key, list]) => ({ key, label: weekLabel(key, today), events: list }));
}

/** The event has taken place (by its status, or its end – the page may be up to one revalidation old). */
export function isOver(e: Pick<SiteEvent, "status" | "startsAt" | "endsAt">, now: Date = new Date()): boolean {
  return e.status === "past" || new Date(e.endsAt ?? e.startsAt).getTime() < now.getTime();
}

/** The events list's address for a filter: /events?family=party&free=1 (works without JavaScript). */
export function filterHref(f: EventsFilter): string {
  const q = new URLSearchParams();
  if (f.family) q.set("family", f.family);
  if (f.free) q.set("free", "1");
  const s = q.toString();
  return s ? `/events?${s}` : "/events";
}

/** Past events of the current semester (from its start, else the last six months). */
export function pastOfSemester(past: SiteEvent[], semesterStart: string | null, today: Date = new Date()): SiteEvent[] {
  const from = semesterStart ? new Date(`${semesterStart}T00:00:00Z`) : new Date(today.getTime() - 183 * 86_400_000);
  return past.filter((e) => new Date(e.startsAt) >= from && new Date(e.startsAt) <= today);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);

/** The post's text for a calendar entry: Chat's *bold* lines without their asterisks, cut between characters. */
function entryText(description: string): string {
  const text = [...plainLinks(description).replace(/^\*(.+)\*$/gm, "$1")];
  return text.length > 600 ? `${text.slice(0, 600).join("").trimEnd()}…` : text.join("");
}

function vevent(e: SiteEvent, url: string, now: Date): string[] {
  const start = new Date(e.startsAt);
  const end = e.endsAt ? new Date(e.endsAt) : new Date(start.getTime() + 2 * 3_600_000);
  const place = [e.meetingPoint, e.location].filter(Boolean).join(" – ");
  return [
    "BEGIN:VEVENT",
    `UID:${e.id}@mesa.esn-germany.de`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    ...(place ? [`LOCATION:${esc(place)}`] : []),
    `DESCRIPTION:${esc(`${e.description ? `${entryText(e.description)}\n\n` : ""}${url}`)}`,
    `URL:${url}`,
    ...(e.status === "cancelled" ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT",
  ];
}

const vcalendar = (lines: string[]) =>
  // Lines longer than 75 octets are folded (RFC 5545 3.1).
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ESN MESA München//Website//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";

/** An iCalendar file for one event (Add to calendar). */
export function eventIcs(e: SiteEvent, url: string, now: Date = new Date()): string {
  return vcalendar(vevent(e, url, now));
}

/** All public events as a calendar to subscribe to (/calendar.ics, 2026-12-26); a cancelled one says so in its title. */
export function eventsIcs(events: SiteEvent[], siteUrl: string, now: Date = new Date()): string {
  return vcalendar([
    "X-WR-CALNAME:ESN MESA events",
    "X-WR-TIMEZONE:Europe/Berlin",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events.flatMap((e) => vevent(e.status === "cancelled" ? { ...e, title: `Cancelled: ${e.title}` } : e, `${siteUrl}/events/${e.slug}`, now)),
  ]);
}

function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}
