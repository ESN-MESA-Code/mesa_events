// An event's description by its fields (site_events.details), ready to lay
// out: the website never prints the Chat/Telegram text with its asterisks,
// emojis and repeated date lines. The field rules (bullets, paragraphs, hook,
// closing) are the template's own (lib/description/template.ts, pure).
// Tests: tests/unit/siteDescription.test.ts.
import { bullets, normalizeClosing, normalizeHook, oneLine, paragraph } from "@/lib/description/template";

export interface ProgramStep {
  /** "Saturday", "20:30", "Day 2" – when the line starts with one */
  when: string | null;
  text: string;
}

export interface EventDetails {
  hook: string | null;
  intro: string[];
  program: ProgramStep[];
  bring: string[];
  important: { title: string; items: string[] } | null;
  /** The event depends on the weather. */
  weather: boolean;
  closing: string | null;
  /** "travel and hostel included" */
  priceNote: string | null;
}

const CLOCK = String.raw`\d{1,2}[:.]\d{2}(?:\s*(?:–|—|-|to)\s*\d{1,2}[:.]\d{2})?`;
const DAY = String.raw`(?:mon|tues|wednes|thurs|fri|satur|sun)day(?:\s+(?:morning|noon|afternoon|evening|night))?`;
const WHEN = new RegExp(String.raw`^((?:${DAY}|day\s+\d{1,2})(?:,?\s+${CLOCK})?|${CLOCK}(?:\s*(?:h|uhr))?)\s*(?:[:–—-]\s*|\s+)(\S.*)$`, "i");

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Saturday: Lindau old town" → { when: "Saturday", text: "Lindau old town" }; "Saturday night out" stays whole. */
export function programStep(line: string): ProgramStep {
  const m = line.match(WHEN);
  // A day needs its colon or dash: "Sunday brunch at …" is no time of day.
  const dayOnly = m && !/\d[:.]\d{2}/.test(m[1]!);
  if (!m || (dayOnly && !/^\s*[:–—-]/.test(line.slice(m[1]!.length)))) return { when: null, text: capital(line) };
  return { when: capital(m[1]!.replace(/\s*-\s*/g, "–")), text: capital(m[2]!) };
}

export function eventDetails(raw: unknown): EventDetails | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const text = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : "");
  const important = bullets(text("important"));
  const heading = oneLine(text("importantHeading")).replace(/^⚠️?\s*/u, "");
  const d: EventDetails = {
    hook: normalizeHook(text("hook")) || null,
    intro: paragraph(text("intro")).split("\n\n").filter(Boolean),
    program: bullets(text("program")).map(programStep),
    bring: bullets(text("bring")).map(capital),
    important: important.length ? { title: heading ? capital(heading === heading.toUpperCase() ? heading.toLowerCase() : heading) : "Good to know", items: important } : null,
    weather: r.weather === true,
    closing: normalizeClosing(text("closing")) || null,
    priceNote: oneLine(text("priceNote")).replace(/^\((.*)\)$/, "$1") || null,
  };
  return d.hook || d.intro.length || d.program.length || d.bring.length || d.important ? d : null;
}

/** The published text without the bold markers: for events whose fields are not there. */
export const plainDescription = (text: string | null) => (text ?? "").replace(/(^|\n)\*([^*\n]+)\*(?=\n|$)/g, "$1$2");
