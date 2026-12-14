// The 5-step face scale of /feedback and the copy around it (pure, shared by
// the page, the event's feedback tab and the tests).
import { TIME_ZONE } from "@/lib/env";

export const RATINGS = [1, 2, 3, 4, 5] as const;
export type Rating = (typeof RATINGS)[number];

/** Not great → Amazing (the spec's two ends, three steps between). */
export const FACE_LABELS: Record<Rating, string> = {
  1: "Not great",
  2: "Could be better",
  3: "Okay",
  4: "Good",
  5: "Amazing",
};

export function isRating(v: unknown): v is Rating {
  return typeof v === "number" && (RATINGS as readonly number[]).includes(v);
}

/**
 * Radiogroup keyboard rules (WAI-ARIA): arrows move (and choose) with
 * wrap-around, Home/End jump to the ends. Returns the face to move to, or
 * null for keys the group does not handle. With nothing chosen yet, the
 * first arrow press chooses the first (→) or last (←) face.
 */
export function faceForKey(current: Rating | null, key: string): Rating | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return current === null ? 1 : (((current % 5) + 1) as Rating);
    case "ArrowLeft":
    case "ArrowUp":
      return current === null ? 5 : ((((current + 3) % 5) + 1) as Rating);
    case "Home":
      return 1;
    case "End":
      return 5;
    default:
      return null;
  }
}

/** The one face in the tab order: the chosen one, else the first. */
export function tabbableFace(current: Rating | null): Rating {
  return current ?? 1;
}

const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

/**
 * When the event was, as in "You were at X <on Saturday>": "today",
 * "yesterday", "on Saturday" within the last week, else "on 29 Nov".
 */
export function whenPhrase(startsAt: string, now: Date = new Date()): string {
  const start = new Date(startsAt);
  const days = Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(start))) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `on ${start.toLocaleDateString("en-GB", { weekday: "long", timeZone: TIME_ZONE })}`;
  return `on ${start.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TIME_ZONE })}`;
}

/** "Mon 8 Dec" – the date in lists of events. */
export function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TIME_ZONE });
}

/** Percent bar widths of a distribution (the largest step = 100 %). */
export function distributionBars(distribution: Partial<Record<"1" | "2" | "3" | "4" | "5", number>>): { rating: Rating; count: number; width: number }[] {
  const counts = RATINGS.map((r) => Math.max(0, distribution[String(r) as "1"] ?? 0));
  const max = Math.max(1, ...counts);
  return RATINGS.map((rating, i) => ({ rating, count: counts[i]!, width: Math.round((counts[i]! / max) * 100) }));
}

/** Messages people see for the API's errors (rate limits and closed events keep a friendly tone). */
export function feedbackErrorMessage(error: string | undefined, message?: string): string {
  switch (error) {
    case "rate_limited":
      return message && /thanked this team/i.test(message) ? message : "That's a lot at once – please wait a few minutes and try again.";
    case "closed":
      return "This event no longer takes feedback.";
    case "invalid_input":
      return message && message.length < 120 && !/:/.test(message) ? message : "Something doesn't look right – please check and try again.";
    default:
      return "Something went wrong – please try again.";
  }
}
