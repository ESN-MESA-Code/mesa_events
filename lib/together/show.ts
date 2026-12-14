// Show mode (spec "Feature: Show mode"): the setup's settings as URL
// parameters, the slides and their durations, and the loop's playlist with
// the note rotation (4–6 notes per loop from the top 12, none over 280
// characters, reshuffled every loop, notes of the previous loop last). Pure
// (tests/unit/together.test.ts); the signed public links are in showLink.ts.
import type { ShowAudience, ShowData, ShowNote, ShowWindow } from "@/lib/together/load";
import { seededRandom, shuffled } from "@/lib/together/random";

/** In the order of the website's Together page: numbers, sky, notes, Quilt. */
export const SLIDE_KINDS = ["title", "numbers", "constellation", "notes", "quilt", "spotlight", "closing"] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

/** The setup's list: label, seconds at 1× and how often it shows per loop. */
export const SLIDE_INFO: Record<SlideKind, { label: string; seconds: number; per?: string; setupLabel: string }> = {
  title: { label: "Title", setupLabel: "Title", seconds: 5 },
  numbers: { label: "This semester", setupLabel: "Numbers + countries", seconds: 6, per: "6 s + 10 s" },
  quilt: { label: "Semester Quilt", setupLabel: "Semester Quilt", seconds: 15 },
  notes: { label: "Sugar note", setupLabel: "Sugar notes (4–6)", seconds: 8, per: "8 s each" },
  spotlight: { label: "Event spotlight", setupLabel: "Event spotlight (2)", seconds: 10, per: "10 s each" },
  constellation: { label: "Constellation", setupLabel: "Constellation", seconds: 20 },
  closing: { label: "Coming up", setupLabel: "Coming up + QR codes", seconds: 8 },
};
export const COUNTRIES_SECONDS = 10;
export const NOTES_MAX_LENGTH = 280;
export const NOTES_POOL = 12;

export const WINDOWS: { value: ShowWindow; label: string }[] = [
  { value: "two_weeks", label: "Last 2 weeks" },
  { value: "four_weeks", label: "Last 4 weeks" },
  { value: "semester", label: "Whole semester" },
];
export const AUDIENCES: { value: ShowAudience; label: string }[] = [
  { value: "members", label: "Members only" },
  { value: "public", label: "Public (open event)" },
];
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface ShowSettings {
  audience: ShowAudience;
  /** In playing order. */
  slides: SlideKind[];
  /** Time per slide: 0.5×–2× of the defaults. */
  speed: number;
  window: ShowWindow;
}

export const DEFAULT_SHOW: ShowSettings = { audience: "public", slides: [...SLIDE_KINDS], speed: 1, window: "four_weeks" };

type Params = URLSearchParams | Record<string, string | string[] | undefined>;
const param = (p: Params, k: string): string | undefined => {
  if (p instanceof URLSearchParams) return p.get(k) ?? undefined;
  const v = p[k];
  return Array.isArray(v) ? v[0] : v;
};

/** Settings from the URL; anything unknown falls back to the default. */
export function parseShowSettings(p: Params): ShowSettings {
  const audience = param(p, "audience") === "members" ? "members" : param(p, "audience") === "public" ? "public" : DEFAULT_SHOW.audience;
  const raw = param(p, "slides");
  const slides = raw === undefined ? [...DEFAULT_SHOW.slides] : [...new Set(raw.split(",").filter((s): s is SlideKind => (SLIDE_KINDS as readonly string[]).includes(s)))];
  const speedRaw = Number(param(p, "speed"));
  const speed = SPEEDS.includes(speedRaw as (typeof SPEEDS)[number]) ? speedRaw : DEFAULT_SHOW.speed;
  const w = param(p, "window");
  const window = WINDOWS.some((x) => x.value === w) ? (w as ShowWindow) : DEFAULT_SHOW.window;
  return { audience, slides: slides.length ? slides : [...DEFAULT_SHOW.slides], speed, window };
}

/** The canonical query of the settings (the signed part of a public link). */
export function showQuery(s: ShowSettings): string {
  return new URLSearchParams({ audience: s.audience, slides: s.slides.join(","), speed: String(s.speed), window: s.window }).toString();
}

/** About how long one loop takes (5 notes, 2 spotlights, with the countries slide). */
export function loopSeconds(s: Pick<ShowSettings, "slides" | "speed">): number {
  let total = 0;
  for (const k of s.slides) {
    const base = SLIDE_INFO[k].seconds;
    total += k === "notes" ? base * 5 : k === "spotlight" ? base * 2 : k === "numbers" ? base + COUNTRIES_SECONDS : base;
  }
  return total * s.speed;
}

/** "about 3½ min", "about 50 s" */
export function loopLabel(seconds: number): string {
  if (seconds < 90) return `about ${Math.round(seconds / 5) * 5} s`;
  const halves = Math.round(seconds / 30);
  const whole = Math.floor(halves / 2);
  return `about ${whole}${halves % 2 ? "½" : ""} min`;
}

export type Slide =
  | { kind: "title" | "numbers" | "countries" | "quilt" | "constellation" | "closing"; seconds: number; label: string }
  | { kind: "note"; seconds: number; label: string; note: ShowNote }
  | { kind: "spotlight"; seconds: number; label: string; event: ShowData["spotlight"][number] };

/**
 * The notes of one loop: from the top 12 (as show_data ranks them), none
 * over 280 characters, 4–6 of them, shuffled per loop with notes shown in
 * the previous loop last, so repeats are rare.
 */
export function pickNotes(notes: ShowNote[], loop: number, previous: readonly string[] = [], seed = "show"): ShowNote[] {
  const pool = notes.filter((n) => n.body.length <= NOTES_MAX_LENGTH).slice(0, NOTES_POOL);
  if (pool.length === 0) return [];
  const rnd = seededRandom(`${seed}:${loop}`);
  const want = pool.length <= 4 ? pool.length : Math.min(pool.length, 4 + Math.floor(rnd() * 3));
  const mixed = shuffled(pool, rnd);
  const prev = new Set(previous);
  const ordered = [...mixed.filter((n) => !prev.has(n.id)), ...mixed.filter((n) => prev.has(n.id))];
  return ordered.slice(0, want);
}

/** The slides of one loop, with the data at hand (slides without content are left out). */
export function buildPlaylist(s: ShowSettings, data: ShowData, loop = 0, previousNotes: readonly string[] = []): Slide[] {
  const out: Slide[] = [];
  const sec = (n: number) => n * s.speed;
  for (const k of s.slides) {
    const info = SLIDE_INFO[k];
    if (k === "notes") {
      for (const note of pickNotes(data.notes, loop, previousNotes)) out.push({ kind: "note", seconds: sec(info.seconds), label: info.label, note });
    } else if (k === "spotlight") {
      for (const event of data.spotlight.slice(0, 2)) out.push({ kind: "spotlight", seconds: sec(info.seconds), label: info.label, event });
    } else if (k === "numbers") {
      out.push({ kind: "numbers", seconds: sec(info.seconds), label: info.label });
      if (data.country_totals.length) out.push({ kind: "countries", seconds: sec(COUNTRIES_SECONDS), label: "Countries" });
    } else if (k === "quilt" || k === "constellation") {
      if (data.quilt.length) out.push({ kind: k, seconds: sec(info.seconds), label: info.label });
    } else {
      out.push({ kind: k, seconds: sec(info.seconds), label: info.label });
    }
  }
  // Never an empty loop: at least the title.
  return out.length ? out : [{ kind: "title", seconds: sec(SLIDE_INFO.title.seconds), label: SLIDE_INFO.title.label }];
}

/**
 * The Countries slide: the named countries (3 or more people; show_data
 * groups the others) and "and N more countries".
 */
export function countrySlide(totals: ShowData["country_totals"], max = 12) {
  const named = totals.filter((c) => c.code !== "other");
  const other = totals.find((c) => c.code === "other");
  const shown = named.slice(0, max);
  const more = named.length - shown.length + (other?.countries ?? 0);
  return { shown, more, total: named.length + (other?.countries ?? 0) };
}
