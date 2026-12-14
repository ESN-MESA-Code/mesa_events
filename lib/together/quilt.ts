// The Semester Quilt's layout (spec "Feature: Semester Quilt"): one column
// per semester week, the events as patches in their week by date, dashed
// patches for the weeks still to come, month labels on the time axis, and
// the texts of a patch (date, accessible name, name chips). Ordered by time
// only: nothing here sorts or sizes by a person's count. Pure
// (tests/unit/together.test.ts).
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { TIME_ZONE } from "@/lib/env";
import type { Family } from "@/lib/appreciation/colors";
import { weekStart } from "@/lib/appreciation/semester";
import type { Contributor, QuiltEvent, TogetherData } from "@/lib/together/load";

/** Per-event extras of together_details() (migration 20261213003000). */
export interface EventDetails {
  id: string;
  ends_at: string | null;
  /** Check-ins whose browser came to another event too. */
  returning: number;
  /** ISO country codes of the event's check-ins. */
  country_codes: string[];
}

/** At most this many stitches (one per check-in) are drawn on a patch. */
export const MAX_STITCHES = 150;

export interface QuiltPatch {
  id: string;
  title: string;
  slug: string;
  startsAt: string;
  endsAt: string | null;
  week: number;
  family: Family;
  category: string | null;
  checkins: number;
  countries: number;
  returning: number;
  countryCodes: string[];
  oc: Contributor[];
  helpers: Contributor[];
  /** "29–30 Nov" */
  dateLabel: string;
  /** "Salzburg Trip, 29–30 Nov, 3 organisers, 5 helpers" */
  accessibleName: string;
  /** Dashes of the stitch texture (capped). */
  stitches: number;
  topNote: QuiltEvent["top_note"];
}

export interface QuiltWeek {
  week: number;
  /** Monday of the week, "YYYY-MM-DD". */
  start: string;
  patches: QuiltPatch[];
  /** A week still to come: one dashed empty patch. */
  future: boolean;
  /** The week holding today. */
  current: boolean;
  /** "Oct" on the week holding the 1st of a month (and on week 1). */
  monthLabel: string | null;
}

export interface QuiltLayout {
  weeks: QuiltWeek[];
  /** Every patch, by date. */
  patches: QuiltPatch[];
  /** The most recent event (the default selection). */
  latest: QuiltPatch | null;
}

const DAY = 86_400_000;
const berlin = (iso: string) => new TZDate(new Date(iso).getTime(), TIME_ZONE);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "29 Nov", "29–30 Nov", "30 Nov – 1 Dec" (Berlin dates; one day when it ends the same day). */
export function dateRangeLabel(startsAt: string, endsAt: string | null): string {
  const s = berlin(startsAt);
  const first = format(s, "d MMM");
  if (!endsAt) return first;
  const e = berlin(endsAt);
  if (format(s, "yyyy-MM-dd") === format(e, "yyyy-MM-dd") || e.getTime() < s.getTime()) return first;
  if (format(s, "yyyy-MM") === format(e, "yyyy-MM")) return `${format(s, "d")}–${format(e, "d MMM")}`;
  return `${first} – ${format(e, "d MMM")}`;
}

/** Named people of a role and how many are not named ("+1 more helper"). */
export function nameChips(people: Contributor[]): { names: string[]; more: number } {
  const names = people.flatMap((p) => (p.name ? [p.name] : []));
  return { names, more: people.length - names.length };
}

/** "+1 more helper", "+2 more organisers" */
export function moreLabel(more: number, role: "oc" | "helper"): string {
  return `+${more} more ${role === "oc" ? (more === 1 ? "organiser" : "organisers") : more === 1 ? "helper" : "helpers"}`;
}

/** "86 came · from 23 countries" (or what is known). */
export function cameLabel(checkins: number, countries: number): string {
  if (checkins <= 0) return "No check-ins recorded";
  return countries > 0 ? `${checkins} came · from ${plural(countries, "country", "countries")}` : `${checkins} came`;
}

export function accessibleName(title: string, dateLabel: string, oc: number, helpers: number): string {
  return `${title}, ${dateLabel}, ${plural(oc, "organiser")}, ${plural(helpers, "helper")}`;
}

export function toPatch(e: QuiltEvent, weeks: number, details?: EventDetails): QuiltPatch {
  const oc = e.contributors.filter((c) => c.role === "oc");
  const helpers = e.contributors.filter((c) => c.role === "helper");
  const dateLabel = dateRangeLabel(e.starts_at, details?.ends_at ?? null);
  return {
    id: e.id,
    title: e.title,
    slug: e.slug,
    startsAt: e.starts_at,
    endsAt: details?.ends_at ?? null,
    week: Math.min(Math.max(e.week, 1), Math.max(weeks, 1)),
    family: e.family,
    category: e.category,
    checkins: e.checkins,
    countries: e.countries,
    returning: details?.returning ?? 0,
    countryCodes: details?.country_codes ?? [],
    oc,
    helpers,
    dateLabel,
    accessibleName: accessibleName(e.title, dateLabel, oc.length, helpers.length),
    stitches: Math.min(Math.max(e.checkins, 0), MAX_STITCHES),
    topNote: e.top_note,
  };
}

/** The Quilt of one semester from together_data() (and together_details()). */
export function buildQuilt(data: Pick<TogetherData, "semester" | "events">, details: EventDetails[] = []): QuiltLayout {
  const { semester } = data;
  const byId = new Map(details.map((d) => [d.id, d]));
  const patches = [...data.events]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id))
    .map((e) => toPatch(e, semester.weeks, byId.get(e.id)));
  const current = semester.current_week ?? null;
  const weeks: QuiltWeek[] = [];
  for (let w = 1; w <= semester.weeks; w++) {
    const start = weekStart(semester.id, w);
    weeks.push({
      week: w,
      start,
      patches: patches.filter((p) => p.week === w),
      future: current !== null && w > current,
      current: current === w,
      monthLabel: monthLabelOf(start, w === 1),
    });
  }
  return { weeks, patches, latest: patches.at(-1) ?? null };
}

/** "Nov" when the week from `monday` holds the 1st of a month (or always, for the first week). */
export function monthLabelOf(monday: string, first = false): string | null {
  const t = Date.parse(`${monday}T12:00:00Z`);
  for (let d = 0; d < 7; d++) {
    const day = new Date(t + d * DAY);
    if (day.getUTCDate() === 1 || (first && d === 6)) {
      return format(new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 15)), "MMM");
    }
  }
  return null;
}

/** "This semester: 17 events, 48 people" style line for the thumbnail. */
export function thumbnailLine(events: number, people: number): string {
  if (events === 0) return "No events yet this semester. The first patch is coming.";
  return `${plural(events, "event")} so far, made by ${plural(people, "helper and OC", "helpers and OCs")}`;
}

/**
 * The homepage thumbnail: the last `count` weeks up to the current one
 * (or the semester's end), at most `rows` squares per week, "+n" for more.
 */
export function thumbnailWeeks(layout: QuiltLayout, current: number | null, count = 10, rows = 2) {
  const last = current ?? layout.weeks.length;
  const first = Math.max(1, last - count + 1);
  return layout.weeks
    .filter((w) => w.week >= first && w.week <= last)
    .map((w) => ({
      week: w.week,
      squares: w.patches.slice(0, rows).map((p) => ({ id: p.id, family: p.family, title: p.title })),
      more: Math.max(0, w.patches.length - rows),
    }));
}
