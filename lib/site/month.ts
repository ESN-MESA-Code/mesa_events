// The month calendar of /events ("the month as a night sky"): a Monday-first
// grid of one month in which every event is a star on its day. The stars of
// a week hang at different heights and are joined in the order they happen –
// each week its own small constellation; a trip over several days trails its
// light to its last day. Pure (tests/unit/siteMonth.test.ts): positions are
// per cent of the week's row, so nothing is measured in the browser.
import { seededRandom } from "@/lib/together/random";
import type { SiteEvent } from "@/lib/public-data";
import { ymd } from "./format";

export type MonthEvent = Pick<SiteEvent, "id" | "slug" | "title" | "startsAt" | "endsAt" | "family" | "status" | "priceCents" | "priceTba">;

export interface MonthStar {
  id: string;
  /** Per cent of the row's width and of the star field's height. */
  x: number;
  y: number;
  /** Where the trail of an event over several days ends in this week. */
  trail: number | null;
  /** The event began in an earlier week: only its trail goes on here. */
  continued: boolean;
}

export interface MonthDay {
  /** "2026-12-17" */
  date: string;
  day: number;
  inMonth: boolean;
  today: boolean;
  past: boolean;
  /** Events starting on the day (and, on later days of a trip, the trip). */
  events: string[];
  /** The ones that start here: the day's labels. */
  starts: string[];
}

export interface MonthWeek {
  key: string;
  days: MonthDay[];
  stars: MonthStar[];
  /** The week's constellation, from star to star. */
  line: { x: number; y: number }[];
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

export function buildMonth(month: string, events: MonthEvent[], today: string): MonthWeek[] {
  const first = noon(`${month}-01`);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY;
  const list = events
    .map((e) => ({ id: e.id, startsAt: e.startsAt, from: ymd(e.startsAt), to: lastDay(e) }))
    .filter((e) => e.from.slice(0, 7) <= month && e.to.slice(0, 7) >= month)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));

  const weeks: MonthWeek[] = [];
  for (let monday = start; iso(monday).slice(0, 7) <= month; monday += 7 * DAY) {
    const days: MonthDay[] = Array.from({ length: 7 }, (_, i) => {
      const date = iso(monday + i * DAY);
      const inMonth = date.startsWith(month);
      const on = inMonth ? list.filter((e) => e.from <= date && e.to >= date) : [];
      return { date, day: Number(date.slice(8)), inMonth, today: date === today, past: date < today, events: on.map((e) => e.id), starts: on.filter((e) => e.from === date).map((e) => e.id) };
    });

    const stars: MonthStar[] = [];
    const cell = 100 / 7;
    days.forEach((d, i) => {
      // A trip from last week (or last month) goes on from the row's first day of it.
      const firstInRow = i === 0 || !days[i - 1]!.inMonth;
      const here = d.events.filter((id) => d.starts.includes(id) || firstInRow);
      here.forEach((id, k) => {
        const e = list.find((x) => x.id === id)!;
        const continued = e.from < d.date;
        const until = days.findLastIndex((x) => x.inMonth && x.date <= e.to);
        const r = seededRandom(`month:${id}`);
        // High, low, high … so the week's line zigzags like a constellation.
        const high = (stars.length + (weeks.length % 2)) % 2 === 0;
        stars.push({
          id,
          x: continued ? i * cell : Math.round((i + (k + 1) / (here.length + 1)) * cell * 100) / 100,
          y: Math.round((high ? 22 + r() * 16 : 62 + r() * 18) * 10) / 10,
          trail: until > i || continued ? Math.round((until + 0.82) * cell * 100) / 100 : null,
          continued,
        });
      });
    });
    weeks.push({ key: iso(monday), days, stars, line: stars.filter((s) => !s.continued).map(({ x, y }) => ({ x, y })) });
  }
  return weeks;
}
