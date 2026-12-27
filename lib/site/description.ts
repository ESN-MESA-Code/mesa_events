// An event's description by its fields (site_events.details), ready to lay
// out: the website never prints the Chat/Telegram text with its asterisks,
// emojis and repeated date lines. The field rules (bullets, paragraphs, hook,
// closing) are the template's own (lib/description/template.ts, pure).
// Tests: tests/unit/siteDescription.test.ts.
import { bullets, descriptionLinks, normalizeClosing, normalizeHook, oneLine, paragraph, plainLinks } from "@/lib/description/template";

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
  /** The route, a ticket page … */
  links: { label: string; url: string }[];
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
    links: descriptionLinks(text("links")),
    important: important.length ? { title: heading ? capital(heading === heading.toUpperCase() ? heading.toLowerCase() : heading) : "Good to know", items: important } : null,
    weather: r.weather === true,
    closing: normalizeClosing(text("closing")) || null,
    priceNote: oneLine(text("priceNote")).replace(/^\((.*)\)$/, "$1") || null,
  };
  return d.hook || d.intro.length || d.program.length || d.bring.length || d.links.length || d.important ? d : null;
}

/** The published text without the bold markers: for events whose fields are not there. */
export const plainDescription = (text: string | null) => plainLinks(text ?? "").replace(/(^|\n)\*([^*\n]+)\*(?=\n|$)/g, "$1$2");

// ── The pretix page's text, laid out the same way (round 2026-12-19) ───────
// Comms writes the pretix text from the app's template, so it has a known
// shape: the fact lines (🗓️ ⏰ 📍 💸 🤝 – the facts box shows those),
// "Dear …,", "Are you ready for …?", paragraphs, headings in capitals
// ("🎒 WHAT SHOULD I BRING?") with "-" / "•" / "→" items, "We can't wait to
// …", then the signature. Text that does not fit stays plain paragraphs.

const FACT_LINE = /^\s*(?:🗓️?|📅|⏰|📍|💸|🤝)/u;
const ITEM_LINE = /^\s*(?:[-•→*–]|\d+[.)])\s+/;
const stripEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s{2,}/g, " ").trim();

/** "🎒 WHAT SHOULD I BRING?" – a short line in capitals. */
function isHeading(line: string): boolean {
  const letters = stripEmoji(line).replace(/[^\p{L}]/gu, "");
  return line.length <= 70 && letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}

const headingTitle = (line: string) => {
  const t = stripEmoji(line).replace(/[:?!.\s]+$/, "");
  return capital(t.toLowerCase());
};

/** The pretix text as sections, or null when it has nothing to lay out beyond plain paragraphs. */
export function detailsFromText(text: string | null | undefined): EventDetails | null {
  if (!text) return null;
  const d: EventDetails = { hook: null, intro: [], program: [], bring: [], links: [], important: null, weather: false, closing: null, priceNote: null };
  type Section = "program" | "bring" | "links" | "important";
  let section: Section | null = null;
  const extra: { title: string; items: string[] }[] = [];
  const blocks = text.split(/\n{2,}/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean));
  outer: for (const block of blocks) {
    // A heading's items may follow in their own paragraph; anything else ends the section.
    if (section && !ITEM_LINE.test(block[0]!)) section = null;
    const prose: string[] = [];
    const flushProse = () => {
      if (prose.length) d.intro.push(prose.join("\n"));
      prose.length = 0;
    };
    for (const line of block) {
      if (FACT_LINE.test(line)) continue;
      if (/^dear\b.*,$/i.test(line)) continue;
      if (/^with (lots of )?love\b/i.test(line) || /^#mesa/i.test(line)) break outer;
      const closing = line.match(/^we can[’']t wait to (.+?)[\s!.✨🎉]*$/iu);
      if (closing) {
        flushProse();
        d.closing = closing[1]!.trim();
        break outer;
      }
      const hook = line.match(/^are you ready for (.+?)\?/i);
      if (hook && !d.hook && !d.intro.length) {
        d.hook = hook[1]!.trim();
        continue;
      }
      if (isHeading(line)) {
        flushProse();
        const t = line.toUpperCase();
        section = /^\W*LINKS?\W*$/u.test(t) ? "links" : /BRING|PACK|NEED/.test(t) ? "bring" : /PLAN|LOOK LIKE|PROGRAM|SCHEDULE|AGENDA|HAPPEN/.test(t) ? "program" : "important";
        if (section === "important") extra.push({ title: headingTitle(line), items: [] });
        continue;
      }
      const item = ITEM_LINE.test(line) ? line.replace(ITEM_LINE, "").trim() : null;
      if (section && (item !== null || block.indexOf(line) > 0)) {
        const value = item ?? line;
        if (section === "program") d.program.push(programStep(value));
        else if (section === "bring") d.bring.push(capital(value));
        else if (section === "links") {
          // "Route: https://…", or "Route (https://…)" as pretixText.ts writes a named link.
          const m = value.match(/^(.*?)\s*\((https?:\/\/\S+)\)$/i) ?? value.match(/^(.*?)[\s:–-]*(https?:\/\/\S+)$/i);
          const found = m ? descriptionLinks(`${m[1]!.replace(/\|/g, " ")} | ${m[2]}`) : [];
          if (found.length) d.links.push(...found);
          else d.intro.push(value);
        }
        else extra.at(-1)!.items.push(value);
        continue;
      }
      section = null;
      prose.push(line);
    }
    flushProse();
  }
  // The first notes box keeps its own heading; later ones join it.
  const notes = extra.filter((e) => e.items.length);
  if (notes.length) d.important = { title: notes[0]!.title, items: notes.flatMap((n) => n.items) };
  const laidOut = d.program.length || d.bring.length || d.links.length || d.important || d.closing || d.hook;
  return laidOut ? d : null;
}
