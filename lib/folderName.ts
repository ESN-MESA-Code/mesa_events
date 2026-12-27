// An event's title as a folder name in Drive (2026-12-27). The folder begins
// with the semester and the first day, so a title that says the same again
// ("Pub Quiz — 05.12 WiSe26") loses that part, doubled spaces and the
// separators left over. Everything else stays: numbers, "(2)", venues, names,
// "cancelled". A day or semester that is not the event's stays too, and is
// shown to the organisers (titleDoubts()): nobody can guess which one is
// wrong. The published title is never changed. Cleaning twice changes
// nothing (tests/unit/folderName.test.ts).
import { semesterFolderName } from "@/lib/photos";

const MONTHS = ["jan(?:uary|uar)?", "feb(?:ruary|ruar)?", "mar(?:ch)?|märz|mär", "apr(?:il)?", "may|mai", "june?|juni", "july?|juli", "aug(?:ust)?", "sep(?:t(?:ember)?)?", "oct(?:ober)?|okt(?:ober)?", "nov(?:ember)?", "dec(?:ember)?|dez(?:ember)?"];
const DAYS = ["mon(?:day)?|montag|mo", "tue(?:s(?:day)?)?|dienstag|di", "wed(?:nesday)?|mittwoch|mi", "thu(?:rs(?:day)?)?|donnerstag|do", "fri(?:day)?|freitag|fr", "sat(?:urday)?|samstag|sa", "sun(?:day)?|sonntag|so"];
const MONTH = `(?:${MONTHS.join("|")})`;
const nth = (list: string[], word: string) => list.findIndex((p) => new RegExp(`^(?:${p})$`, "i").test(word));
/** Not inside a longer number, and no price, distance or time. */
const START = "(?<![\\p{L}\\d.,:/€-])";
const END = "(?![\\p{L}\\d]|[.,:/]\\d|\\s?(?:€|%|km\\b|m\\b|h\\b|uhr\\b|euro?\\b))";
const YEAR = "\\d{4}|\\d{2}";

export interface EventDays {
  /** First day, "2026-12-05". */
  start: string;
  /** Last day, when it is known. */
  end?: string | null;
}
/** What a part of the title says about when the event is: the same as the event, something else, or no telling. */
type Says = "same" | "other" | "open";

const pad = (n: number | string) => String(n).padStart(2, "0");
const full = (y: string) => (y.length === 2 ? `20${y}` : y);
const real = (m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
/** A day with or without its year against one of the event's. */
const isDay = (iso: string, d: string | number, m: number, y?: string) => iso.slice(5) === `${pad(m)}-${pad(d)}` && (!y || iso.slice(0, 4) === full(y));

const day = (e: EventDays, d: string, m: number, y?: string): Says => (!real(m, Number(d)) ? "open" : isDay(e.start, d, m, y) ? "same" : e.end && isDay(e.end, d, m, y) ? "open" : "other");
const range = (e: EventDays, a: [string, number], b: [string, number], y?: string): Says => {
  if (!real(a[1], Number(a[0])) || !real(b[1], Number(b[0]))) return "open";
  if (!isDay(e.start, a[0], a[1])) return "other";
  // Without an end the app cannot say more than that it begins on the right day.
  return !e.end ? "open" : isDay(e.end, b[0], b[1], y) ? "same" : "other";
};
const semester = (e: EventDays, word: string, y: string): Says => (`${full(y)} ${/^w/i.test(word) ? "WiSe" : "SoSe"}` === semesterFolderName(e.start) ? "same" : "other");

const SEASON = "WiSe|SoSe|wise|sose|WISE|SOSE|WS|SS";
const SEM_YEAR = "(\\d{4}|\\d{2})(?:\\s?[/_–-]\\s?(\\d{4}|\\d{2}))?";
/** The second year of "26/27" has to be the next one; "25/26" said of a summer is no summer semester. */
const pair = (word: string, a: string, b?: string) => !b || (/^w/i.test(word) && Number(full(b)) === Number(full(a)) + 1);

const PARTS: Array<[pattern: string, says: (g: string[], e: EventDays) => Says]> = [
  // 23.–25.10.(2026), 23.10.–25.10.
  [`(\\d{1,2})\\.(?:(\\d{1,2})\\.?)?\\s?[–—-]\\s?(\\d{1,2})\\.(\\d{1,2})(?:\\.(${YEAR})?)?`, ([, d1, m1, d2, m2, y], e) => range(e, [d1!, Number(m1 ?? m2)], [d2!, Number(m2)], y)],
  // 23–25 Oct (2026)
  [`(\\d{1,2})\\.?\\s?[–—-]\\s?(\\d{1,2})\\.?\\s+(${MONTH})\\b\\.?(?:,?\\s+(\\d{4}))?`, ([, d1, d2, m, y], e) => range(e, [d1!, nth(MONTHS, m!) + 1], [d2!, nth(MONTHS, m!) + 1], y)],
  ["(\\d{4})-(\\d{2})-(\\d{2})", ([, y, m, d], e) => day(e, d!, Number(m), y)],
  // 05.12. / 5.12.2026 / 05.12 (two digits, or it may be any number)
  [`(\\d{1,2})\\.(\\d{1,2})\\.(${YEAR})?`, ([, d, m, y], e) => day(e, d!, Number(m), y)],
  ["(\\d{1,2})\\.(\\d{2})", ([, d, m], e) => day(e, d!, Number(m))],
  ["(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})", ([, d, m, y], e) => day(e, d!, Number(m), y)],
  // 5 December (2026), 5th of Dec, December 5th(, 2026)
  [`(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+)?(${MONTH})\\b\\.?(?:,?\\s+(\\d{4}))?`, ([, d, m, y], e) => day(e, d!, nth(MONTHS, m!) + 1, y)],
  [`(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, ([, m, d, y], e) => day(e, d!, nth(MONTHS, m!) + 1, y)],
  // (Oct) WiSe26, WiSe 26/27, 2026 WiSe
  [`(?:(${MONTH})\\.?\\s+)?(${SEASON})[\\s_]?${SEM_YEAR}`, ([, m, s, a, b], e) => (m && nth(MONTHS, m) + 1 !== Number(e.start.slice(5, 7)) ? "other" : pair(s!, a!, b) ? semester(e, s!, a!) : "other")],
  [`${SEM_YEAR}[\\s_](${SEASON})`, ([, a, b, s], e) => (pair(s!, a!, b) ? semester(e, s!, a!) : "other")],
  // December 2026
  [`(${MONTH})\\.?\\s+(\\d{4})`, ([, m, y], e) => (e.start.startsWith(`${y}-${pad(nth(MONTHS, m!) + 1)}`) ? "same" : "other")],
];
/** "on Saturday, " before a day goes with it. */
const BEFORE = `(?:(?:on|am|vom|from)\\s+)?(?:(?:${DAYS.join("|")})\\.?,?\\s+)?`;
const ANY = new RegExp(`${START}${BEFORE}(?:${PARTS.map(([p]) => p.replace(/\((?!\?)/g, "(?:")).join("|")})${END}`, "giu");
const ONE = PARTS.map(([p, says]) => ({ re: new RegExp(`^(?:(?:on|am|vom|from)\\s+)?(?:(${DAYS.join("|")})\\.?,?\\s+)?(?:${p})$`, "iu"), says }));

function judge(part: string, e: EventDays): Says {
  for (const { re, says } of ONE) {
    const g = re.exec(part);
    if (!g) continue;
    const result = says([g[0], ...g.slice(2)] as string[], e);
    // The right day with the wrong weekday: one of the two is wrong.
    const weekday = g[1] ? nth(DAYS, g[1]) : -1;
    return result === "same" && weekday >= 0 && weekday !== (new Date(`${e.start}T12:00:00Z`).getUTCDay() + 6) % 7 ? "other" : result;
  }
  return "open";
}

const SEPARATORS = "[-–—|·•,;:_/]";
function tidy(s: string): string {
  let now = s;
  for (let last = ""; last !== now; ) {
    last = now;
    now = now
      .replace(new RegExp(`[(\\[]\\s*(?:${SEPARATORS}\\s*)*[)\\]]`, "g"), " ")
      .replace(/\s+/g, " ")
      .replace(new RegExp(`\\s${SEPARATORS}+(?=\\s${SEPARATORS}+(?:\\s|$))`, "g"), "")
      .replace(new RegExp(`^[\\s]*${SEPARATORS}+\\s+|(?:\\s*${SEPARATORS})+\\s*$`, "g"), "")
      .trim();
  }
  return now;
}
/** Slashes would make subfolders. */
const flat = (s: string) => s.replace(/[\\/]/g, "-");

/** The title without what the folder's name says already. */
export function folderTitle(title: string, e: EventDays): string {
  let now = title;
  for (let last = ""; last !== now; ) {
    last = now;
    now = flat(tidy(now.replace(ANY, (part) => (judge(part, e) === "same" ? " " : part))));
  }
  return now || flat(title.replace(/\s+/g, " ").trim());
}

/** Days and semesters in the title that are not the event's: somebody has to say which is right. */
export const titleDoubts = (title: string, e: EventDays): string[] => [...title.matchAll(ANY)].map((m) => m[0].trim()).filter((part) => judge(part, e) === "other");

/** The name as typed, only spaces and slashes put right. */
export const flatName = (name: string) => flat(name.replace(/\s+/g, " ").trim());

/** A series' name is for all its runs: no day, no semester. Null when nothing else is left. */
export function seriesTitle(title: string): string | null {
  return flat(tidy(title.replace(ANY, " "))) || null;
}
