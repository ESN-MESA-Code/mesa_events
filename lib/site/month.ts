// The month calendar of /events: a Monday-first grid of one month. An event
// is a bar on its day, one over several days spans them; bars that share a
// day lie in lanes below each other. Pure (tests/unit/siteMonth.test.ts).
import type { SiteEvent } from "@/lib/public-data";
import { ymd } from "./format";

export type MonthEvent = Pick<SiteEvent, "id" | "slug" | "title" | "startsAt" | "endsAt" | "family" | "status" | "location" | "priceCents" | "priceTba">;

export interface MonthBar {
  id: string;
  /** First column in this week, 0 = Monday, and how many it covers. */
  col: number;
  span: number;
  /** 0 = directly below the day's number. */
  lane: number;
  /** The event began before this bar (last week or last month). */
  continued: boolean;
}

export interface MonthDay {
  /** "2026-12-17" */
  date: string;
  day: number;
  inMonth: boolean;
  today: boolean;
  past: boolean;
}

export interface MonthWeek {
  key: string;
  days: MonthDay[];
  bars: MonthBar[];
}

const DAY = 86_400_000;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** "2026-12" of an event's start, in Munich. */
export const monthOf = (startsAt: string) => ymd(startsAt).slice(0, 7);

/** "2026-12" ± n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 15)).toISOString().slice(0, 7);
}

/** { name: "December", year: "2026" } */
export function monthName(month: string): { name: string; year: string } {
  const d = new Date(`${month}-15T12:00:00Z`);
  return { name: d.toLocaleString("en-GB", { month: "long", timeZone: "UTC" }), year: month.slice(0, 4) };
}

/** Every month from the first event's (at the latest the current one) to the last one's. */
export function monthRange(events: Pick<SiteEvent, "startsAt">[], today: string): string[] {
  const all = [...events.map((e) => monthOf(e.startsAt)), today.slice(0, 7)].sort();
  const out = [all[0]!];
  while (out.at(-1)! < all.at(-1)!) out.push(addMonths(out.at(-1)!, 1));
  return out;
}

/** An event's last calendar day; a party that ends in the early morning stays on its evening. */
export function lastDay(e: Pick<SiteEvent, "startsAt" | "endsAt">): string {
  const first = ymd(e.startsAt);
  if (!e.endsAt || Date.parse(e.endsAt) - Date.parse(e.startsAt) < 0.75 * DAY) return first;
  const last = ymd(e.endsAt);
  return last < first ? first : last;
}

/** The event to show first: the next one still to come, else the month's last. */
export function firstPick<E extends Pick<SiteEvent, "id" | "startsAt" | "endsAt">>(events: E[], today: string): string | null {
  const sorted = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return (sorted.find((e) => lastDay(e) >= today) ?? sorted.at(-1))?.id ?? null;
}

export function buildMonth(month: string, events: Pick<MonthEvent, "id" | "startsAt" | "endsAt">[], today: string): MonthWeek[] {
  const first = noon(`${month}-01`);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
  const list = events
    .map((e) => ({ id: e.id, startsAt: e.startsAt, from: ymd(e.startsAt), to: lastDay(e) }))
    // Earlier first; events over several days above those of one day.
    .sort((a, b) => a.from.localeCompare(b.from) || Number(b.to > b.from) - Number(a.to > a.from) || a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));

  const weeks: MonthWeek[] = [];
  for (let monday = start; iso(monday).slice(0, 7) <= month; monday += 7 * DAY) {
    const days: MonthDay[] = Array.from({ length: 7 }, (_, i) => {
      const date = iso(monday + i * DAY);
      return { date, day: Number(date.slice(8)), inMonth: date.startsWith(month), today: date === today, past: date < today };
    });
    const bars: MonthBar[] = [];
    for (const e of list) {
      const cols = days.flatMap((d, i) => (d.inMonth && d.date >= e.from && d.date <= e.to ? [i] : []));
      if (!cols.length) continue;
      const col = cols[0]!;
      const end = cols.at(-1)!;
      let lane = 0;
      while (bars.some((b) => b.lane === lane && b.col <= end && b.col + b.span > col)) lane++;
      bars.push({ id: e.id, col, span: end - col + 1, lane, continued: e.from < days[col]!.date });
    }
    weeks.push({ key: iso(monday), days, bars });
  }
  return weeks;
}
