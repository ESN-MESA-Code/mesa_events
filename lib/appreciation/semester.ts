// Semesters of the appreciation features, as everywhere in the app
// (lib/photos.ts semesterOf, the leaderboard): "2026-1" = summer
// (April–September), "2026-2" = winter (October–March), by the Berlin date.
// Mirrors public.semester_of / semester_bounds / semester_label /
// semester_week / semester_weeks (migration 20261213000100): week 1 is the
// Monday-based week holding the semester's first day. Pure
// (tests/unit/appreciationSemester.test.ts).
import { berlinDate } from "@/lib/dates";
import { semesterOf } from "@/lib/photos";

export interface SemesterInfo {
  /** "2026-2" */
  id: string;
  /** "Winter 2026/27" */
  label: string;
  /** "2026-10-01" */
  startsOn: string;
  /** "2027-03-31" */
  endsOn: string;
  weeks: number;
}

const DAY = 86_400_000;
const pad2 = (n: number) => String(n).padStart(2, "0");

export function isSemesterId(id: string): boolean {
  return /^\d{4}-[12]$/.test(id);
}

/** The Berlin calendar day of a moment, "YYYY-MM-DD". */
export function berlinDay(at: Date | string): string {
  return berlinDate(typeof at === "string" ? at : at.toISOString());
}

/** "2026-2" for a moment (its Berlin date) or a "YYYY-MM-DD" day. */
export function semesterIdOf(at: Date | string): string {
  const day = typeof at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : berlinDay(at);
  return semesterOf(day).key;
}

export function semesterBounds(id: string): { startsOn: string; endsOn: string } {
  if (!isSemesterId(id)) throw new Error(`Not a semester: ${id}`);
  const year = Number(id.slice(0, 4));
  return id.endsWith("-1") ? { startsOn: `${year}-04-01`, endsOn: `${year}-09-30` } : { startsOn: `${year}-10-01`, endsOn: `${year + 1}-03-31` };
}

/** "Summer 2026" / "Winter 2026/27". */
export function semesterLabel(id: string): string {
  if (!isSemesterId(id)) throw new Error(`Not a semester: ${id}`);
  const year = Number(id.slice(0, 4));
  return id.endsWith("-1") ? `Summer ${year}` : `Winter ${year}/${pad2((year + 1) % 100)}`;
}

const utc = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

/** Monday of the week holding `day`, as a UTC timestamp. */
function mondayOf(day: string): number {
  const t = utc(day);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  return t - dow * DAY;
}

/** 1-based semester week of a "YYYY-MM-DD" day (may be ≤ 0 or > weeks outside the semester). */
export function semesterWeek(id: string, day: string): number {
  return Math.floor((utc(day) - mondayOf(semesterBounds(id).startsOn)) / (7 * DAY)) + 1;
}

export function semesterWeeks(id: string): number {
  return semesterWeek(id, semesterBounds(id).endsOn);
}

/** The Monday of a semester week, "YYYY-MM-DD" (time axis labels). */
export function weekStart(id: string, week: number): string {
  return new Date(mondayOf(semesterBounds(id).startsOn) + (week - 1) * 7 * DAY).toISOString().slice(0, 10);
}

export function semesterInfo(id: string): SemesterInfo {
  const { startsOn, endsOn } = semesterBounds(id);
  return { id, label: semesterLabel(id), startsOn, endsOn, weeks: semesterWeeks(id) };
}

/** The semester before ("2026-2" → "2026-1", "2026-1" → "2025-2"). */
export function previousSemester(id: string): string {
  const year = Number(id.slice(0, 4));
  return id.endsWith("-2") ? `${year}-1` : `${year - 1}-2`;
}

export function nextSemester(id: string): string {
  const year = Number(id.slice(0, 4));
  return id.endsWith("-1") ? `${year}-2` : `${year + 1}-1`;
}

/** Semester Wrapped opens in the semester's last 2 weeks (public.wrapped_me()). */
export function wrappedOpensOn(id: string): string {
  return new Date(utc(semesterBounds(id).endsOn) - 13 * DAY).toISOString().slice(0, 10);
}
