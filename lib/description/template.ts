// The ESN MESA event description template, ported from the Apps Script bot
// (esn-event-description-bot: src/Description.gs, src/Config.gs, src/Esn.gs).
// Pure functions: fields, normalisation, validation and rendering. The house
// template, emojis, headings, TBA time and price and the 4,096-character
// limit are unchanged; tests/unit/description.test.ts pins them.
import { link as chatLink } from "@/lib/chatMarkup";
import { plural } from "@/lib/plural";

export const CONFIG = {
  BULLET: "•",
  DEFAULT_IMPORTANT_HEADING: "IMPORTANT INFORMATION",
  WEATHER_NOTE: "🌧️ Weather-dependent! Check Telegram and Instagram for updates before you leave.",
  SIGNATURE: ["With lots of love,", "Team ESN MESA", "#MESAlovesYOU 🥨🩷💜"],
  // Hard limit for a whole description (Google Chat and Telegram messages allow 4,096 characters).
  MAX_CHARS: 4096,
  /** The attendance form's limit for the risk notice (attendance_lists). */
  MAX_RISK_NOTICE: 2000,
  // Soft rules (shown as warnings, they don't block submitting).
  INTRO_SENTENCES: { min: 2, max: 4 },
  MAX_BULLETS: 6,
  MAX_LINKS: 5,
  VENUE_SUGGESTIONS: ["LMU Main Building", "TUM Main Campus", "Marienplatz", "Englischer Garten"],
} as const;

// "esn": what ESN Activities needs beyond the text (round 2026-10-30) – shown below the preview.
// "pricing": the post's price line (round 2026-12-20: its own stage, beside the prices sent to Finance).
export const STEP_IDS = ["basics", "intro", "program", "extras", "esn", "pricing"] as const;
export type StepId = (typeof STEP_IDS)[number];

export const STEP_FIELDS: Record<StepId, Array<keyof DescriptionFields>> = {
  basics: ["title", "dateIso", "time", "venue", "meeting", "meetingTime"],
  intro: ["hook", "intro"],
  program: ["program", "bring", "links"],
  extras: ["importantHeading", "important", "weather", "closing", "riskNotice"],
  esn: ["esnType", "esnObjectives", "esnGoal", "esnAccess", "esnSustain"],
  pricing: ["price", "esncardPrice", "priceNote"],
};

export interface DescriptionFields {
  title: string;
  /** yyyy-MM-dd */
  dateIso: string;
  time: string;
  venue: string;
  /** Where people meet when it is not the venue (round 2026-11-02): "München Hauptbahnhof (Bayerstraße 10a, 80335 München)"; empty = at the venue. */
  meeting: string;
  /** When to be at the meeting point (19:30 or TBA); empty = not said. */
  meetingTime: string;
  /** The normal price from the pricing: "9.50", "free" or "TBA" (round 2026-12-20: no longer typed). */
  price: string;
  /** The ESNcard price from the pricing: "7.50"; empty = none (round 2026-12-20). */
  esncardPrice: string;
  /** One note after the price, free or not: "drinks included". */
  priceNote: string;
  hook: string;
  intro: string;
  program: string;
  bring: string;
  /** Named links, one per line: "Route | https://…" (2026-12-27; components/LinksField.tsx). */
  links: string;
  importantHeading: string;
  important: string;
  weather: boolean;
  closing: string;
  /** Risks people agree to when they sign in at the event (2026-12-25): on the attendance form, not in the post; reviewed by Comms with the rest. */
  riskNotice: string;
  /** ESN Activities classification: saved, not part of the published text. */
  esnType: string;
  esnObjectives: string;
  /** ESN Activities: the goal of the event (1–3 sentences). */
  esnGoal: string;
  /** ESN Activities ratings, 0 = N/A … 3 = high: "noise,people,location,terrain" and "zeroWaste,travel"; empty = the type's defaults. */
  esnAccess: string;
  esnSustain: string;
}

export const TEXT_FIELDS = [
  "title",
  "dateIso",
  "time",
  "venue",
  "meeting",
  "meetingTime",
  "price",
  "esncardPrice",
  "priceNote",
  "hook",
  "intro",
  "program",
  "bring",
  "links",
  "importantHeading",
  "important",
  "closing",
  "riskNotice",
  "esnType",
  "esnObjectives",
  "esnGoal",
  "esnAccess",
  "esnSustain",
] as const;

/** Fields that make up the published text (the risk notice and the ESN classification are not part of it). */
export const CONTENT_FIELDS: Array<keyof DescriptionFields> = [...STEP_FIELDS.basics, ...STEP_FIELDS.pricing, ...STEP_FIELDS.intro, ...STEP_FIELDS.program, "importantHeading", "important", "weather", "closing"];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function emptyFields(title = ""): DescriptionFields {
  return {
    title,
    dateIso: "",
    time: "",
    venue: "",
    meeting: "",
    meetingTime: "",
    price: "",
    esncardPrice: "",
    priceNote: "",
    hook: "",
    intro: "",
    program: "",
    bring: "",
    links: "",
    importantHeading: "",
    important: "",
    weather: false,
    closing: "",
    riskNotice: "",
    esnType: "",
    esnObjectives: "",
    esnGoal: "",
    esnAccess: "",
    esnSustain: "",
  };
}

/** Any stored object → complete fields (unknown keys dropped, wrong types emptied). */
export function coerceFields(raw: unknown): DescriptionFields {
  const out = emptyFields();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const k of TEXT_FIELDS) if (typeof r[k] === "string") out[k] = r[k] as string;
  out.weather = r.weather === true || r.weather === "true";
  return out;
}

export function isDraftEmpty(d: DescriptionFields): boolean {
  return (["dateIso", "time", "venue", "price", "hook", "intro", "program", "bring", "closing"] as const).every((k) => !oneLine(d[k]));
}

/** True if two drafts differ in any field of the published text. */
export function draftsDiffer(a: DescriptionFields | null, b: DescriptionFields | null): boolean {
  if (!a || !b) return true;
  return CONTENT_FIELDS.some((f) => String(a[f] ?? "") !== String(b[f] ?? ""));
}

// ── Text helpers ────────────────────────────────────────────────────────────

/**
 * The steps whose fields differ between two versions (usability review #17):
 * what the OC changed since Comms asked for changes.
 */
export function changedSteps(before: DescriptionFields, after: DescriptionFields): StepId[] {
  return STEP_IDS.filter((step) => STEP_FIELDS[step].some((f) => String(before[f] ?? "").trim() !== String(after[f] ?? "").trim()));
}

export function oneLine(s: unknown): string {
  return String(s ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Joins wrapped lines into one paragraph; keeps blank-line paragraph breaks. */
export function paragraph(s: unknown): string {
  return String(s ?? "")
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join(" ")
    )
    .filter(Boolean)
    .join("\n\n");
}

/** One bullet per line; strips bullets/numbering people type themselves, and splits "good things • good mood" pasted as one line. */
export function bullets(s: unknown): string[] {
  return String(s ?? "")
    .split(/\r?\n|\s+[•→]\s+/)
    .map((l) =>
      l
        .replace(/^\s*(?:[-*•·–—→]|\d+[.)])\s*/, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);
}

/** The lines of `links`; also half-written ones, for the form. */
export function splitLinks(s: unknown): Array<{ label: string; url: string }> {
  return String(s ?? "")
    .split("\n")
    .filter((l) => l.replace("|", "").trim())
    .map((l) => {
      const at = l.indexOf("|");
      const [label, url] = at < 0 ? ["", l] : [l.slice(0, at), l.slice(at + 1)];
      return { label: label.replace(/ $/, ""), url: url.trim() };
    });
}

export function joinLinks(rows: Array<{ label: string; url: string }>): string {
  return rows
    .map((r) => ({ label: r.label.replace(/[|\r\n]/g, " "), url: r.url.replace(/\s*[\r\n]\s*/g, " ").trim() }))
    .filter((r) => r.label.trim() || r.url)
    .map((r) => `${r.label} | ${r.url}`)
    .join("\n");
}

/** A web address and nothing else: safe as a link everywhere (no quotes, no javascript:). */
export const isWebAddress = (url: string) => /^https?:\/\/[^\s<>"/?#]+\.[^\s<>"/?#]+([/?#][^\s<>"]*)?$/i.test(url);

/** The links as readers get them: with a name (else the site's), only real addresses. */
export function descriptionLinks(s: unknown): Array<{ label: string; url: string }> {
  return splitLinks(s)
    .filter((l) => isWebAddress(l.url))
    .map((l) => ({ url: l.url, label: oneLine(l.label).replace(/\s*:$/, "") || l.url.replace(/^https?:\/\/(www\.)?/i, "").replace(/[/?#].*$/, "") }));
}

/**
 * Example lines that say nothing about the event (usability review #2):
 * "Welcome and introductions / The main part / Drinks afterwards". They pass
 * as filled in, so a description still holding them is refused until the OC
 * writes the real programme – the OC before submitting, Comms before approving.
 */
const EXAMPLE_LINES = new Set(["welcome and introductions", "the main part", "drinks afterwards"]);

export function exampleLines(text: unknown): string[] {
  return bullets(text).filter((l) => EXAMPLE_LINES.has(l.toLowerCase().replace(/[.!…]+$/, "")));
}

/**
 * What a reusable text leaves open because it is new each time (2026-12-27):
 * "The train leaves at [fill in: train time]". The post cannot be submitted
 * or approved while one is left.
 */
export function openGaps(text: unknown): string[] {
  return [...String(text ?? "").matchAll(/\[fill in:?\s*([^\]]*)\]/gi)].map((m) => oneLine(m[1]) || "a gap");
}

export function hasEmoji(s: string): boolean {
  return /\p{Extended_Pictographic}/u.test(s);
}

export function countSentences(s: string): number {
  return paragraph(s)
    .split(/(?<=[.!?])\s+/)
    .filter((x) => x.trim()).length;
}

const pad2 = (n: number) => (n < 10 ? "0" : "") + n;

export function escapeHtml(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Dates ───────────────────────────────────────────────────────────────────

export function formatLongDate(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return null;
  const [y, m, day] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${DAY_NAMES[dt.getUTCDay()]}, ${day} ${MONTH_NAMES[m - 1]} ${y}`;
}

// ── Field normalisers ───────────────────────────────────────────────────────

export type Normalised = { value: string; error?: undefined } | { error: string; value?: undefined };

/** Accepts 19:30, 19.30, 1930, 19h30, 7:30pm, 19 Uhr, ranges like 19:30-22:00; TBA. */
export function normalizeTime(raw: string): Normalised {
  const s = oneLine(raw);
  if (!s) return { error: "Please enter a time, e.g. 19:30." };
  if (/^(tba|tbd|tbc|to be announced)$/i.test(s)) return { value: "TBA" };
  const parts = s.split(/\s*(?:–|—|-|\bto\b|\bbis\b|\buntil\b)\s*/i).filter(Boolean);
  const times = parts.length <= 2 ? parts.map(parseClock) : [null];
  if (times.some((t) => !t)) {
    return { error: `"${s}" is not a valid time – use the 24-hour clock, e.g. 19:30 (or 19:30–22:00).` };
  }
  return { value: times.join(" – ") };
}

function parseClock(p: string): string | null {
  let s = p
    .trim()
    .toLowerCase()
    .replace(/\s*(uhr|h|o'?clock)$/, "");
  let ampm: string | null = null;
  const ap = s.match(/\s*([ap])\.?\s*m\.?$/);
  if (ap) {
    ampm = ap[1];
    s = s.slice(0, ap.index);
  }
  const m = s.match(/^(\d{1,2})(?:[:.h]?(\d{2}))?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (ampm) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ampm === "p" ? 12 : 0);
  }
  if (h > 23 || min > 59) return null;
  return `${pad2(h)}:${pad2(min)}`;
}

export function isTbaPrice(raw: string): boolean {
  return /^(tba|tbd|tbc|to be announced|\?+)$/i.test(oneLine(raw));
}

/** "9,5" / "€9.50" / "9.50 EUR" → 9.5; anything else → null. */
function parseAmount(s: string): number | null {
  const num = s
    .replace(/€|\beur(os?)?\b/gi, "")
    .replace(/\s+/g, "")
    .replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(num) ? Number(num) : null;
}

/**
 * The post's price line: 9,5 / €9.50 / 9.50 EUR → "€ 9.50"; 0 / free → "FREE"; tba → "TBA";
 * then the ESNcard price ("€ 9.50 · ESNcard € 7.50", round 2026-12-20) and the note in brackets
 * ("FREE (drinks included)").
 */
export function formatPrice(raw: string, note: string, esncard = ""): Normalised {
  const s = oneLine(raw);
  if (!s) return { error: "The price is missing – set it in the pricing above (or say the event is free)." };
  let value: string;
  if (isTbaPrice(s)) {
    value = "TBA";
  } else if (/^(for )?(free|gratis|kostenlos)$/i.test(s)) {
    value = "FREE";
  } else {
    const n = parseAmount(s);
    if (n === null) {
      return { error: `"${s}" is not a valid price. Enter just the amount (e.g. 9.50), FREE or TBA – put extra details into the price note.` };
    }
    value = n === 0 ? "FREE" : `€ ${n.toFixed(2)}`;
    const card = oneLine(esncard);
    if (card && value !== "FREE") {
      const c = parseAmount(card);
      if (c === null) return { error: `"${card}" is not a valid ESNcard price.` };
      value += ` · ESNcard ${c === 0 ? "FREE" : `€ ${c.toFixed(2)}`}`;
    }
  }
  const extra = oneLine(note).replace(/^\((.*)\)$/, "$1");
  return { value: extra ? `${value} (${extra})` : value };
}

/** "Are you ready for a night at the museum?! 🎉" → "a night at the museum" */
export function normalizeHook(s: string): string {
  return oneLine(s)
    .replace(/^are you ready for\s+/i, "")
    .replace(/[\s?!.🎉]+$/u, "");
}

/** "We can't wait to see you there! ✨" → "see you there!" */
export function normalizeClosing(s: string): string {
  return oneLine(s)
    .replace(/^we can[’']?t wait to\s+/i, "")
    .replace(/[\s.✨]+$/u, "");
}

export function importantHeading(d: DescriptionFields): string {
  return (
    oneLine(d.importantHeading)
      .replace(/^⚠️?\s*/u, "")
      .toUpperCase() || CONFIG.DEFAULT_IMPORTANT_HEADING
  );
}

// ── ESN Activities classification (src/Esn.gs) ──────────────────────────────

export const ESN_TYPES = [
  { id: "10", label: "Game or social activity", objectives: ["413", "426"] },
  { id: "442", label: "Party (responsible party)", objectives: ["413", "418"] },
  { id: "441", label: "International dinner", objectives: ["413", "407"] },
  { id: "31", label: "Sport & outdoor", objectives: ["422", "413"] },
  { id: "438", label: "Tour or visit (city tour, museum …)", objectives: ["424", "426"] },
  { id: "9", label: "Trip or excursion (outside the city)", objectives: ["424", "425", "428"] },
  { id: "13", label: "Workshop / capacity building", objectives: ["412", "423"] },
  { id: "11", label: "Seminar, debate or panel", objectives: ["412", "411"] },
  { id: "439", label: "Volunteering", objectives: ["410", "426"] },
  { id: "12", label: "Mobility fair / info day", objectives: ["420", "411"] },
  { id: "440", label: "Career / job fair", objectives: ["409", "423"] },
  { id: "14", label: "Mapping of university facilities", objectives: ["417", "408"] },
] as const;

export const ESN_OBJECTIVES: ReadonlyArray<readonly [string, string]> = [
  ["413", "Foster Intercultural Dialogue"],
  ["426", "Social and Cultural Integration in Local Community"],
  ["407", "Counter Stereotypes & Embrace Cultural Differences"],
  ["424", "Showcase Cultural Heritage"],
  ["425", "Showcase Natural Heritage"],
  ["422", "Physical Health & Well-Being"],
  ["418", "Mental Health & Well-Being"],
  ["427", "Support Language Learning"],
  ["412", "Foster Experiential Learning (NFE)"],
  ["423", "Recognition of Skills"],
  ["428", "Slow and Sustainable Tourism"],
  ["411", "Foster Europe and European Citizenship"],
  ["410", "Foster Active Citizenship & Volunteering"],
  ["420", "Promotion of Participation in Student Mobility"],
  ["409", "Entrepreneurship & Career Development"],
  ["408", "Diversity and Inclusion of Minority Groups"],
  ["417", "Inclusive Education"],
  ["416", "Gender Equality"],
  ["414", "Foster LGBTQ+ Rights"],
  ["429", "Youth Rights and Democratic Participation"],
  ["421", "Post-Mobility Reintegration"],
  ["1024", "Fostering Responsible Consumption"],
  ["1025", "Fostering Circular Economy"],
  ["1026", "Encouraging Energy Efficiency"],
  ["1027", "Fighting Climate Crisis"],
  ["1028", "Boosting Urban Nature"],
  ["1029", "Encouraging Wildlife Protection"],
  ["1030", "Encouraging Slow Food"],
  ["415", "Reducing Waste and Promoting Recycling"],
  ["419", "Protecting Nature and Promoting Biodiversity"],
];

export function esnType(id: string) {
  return ESN_TYPES.find((t) => t.id === String(id || "")) ?? null;
}

export function esnObjectiveIds(d: Pick<DescriptionFields, "esnObjectives">): string[] {
  return String(d.esnObjectives || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** After the type changed: objectives that are empty or still the old type's defaults follow the new type. */
export function applyEsnDefaults(d: DescriptionFields, previousType: string): DescriptionFields {
  const type = esnType(d.esnType);
  if (!type) return d;
  const prev = esnType(previousType);
  const current = esnObjectiveIds(d).join(",");
  if (!current || (prev && current === prev.objectives.join(","))) return { ...d, esnObjectives: type.objectives.join(",") };
  return d;
}

export function validateEsn(d: DescriptionFields): string[] {
  const errors: string[] = [];
  if (!esnType(d.esnType)) errors.push("Pick the ESN activity type (needed for ESN Activities).");
  if (!esnObjectiveIds(d).length) errors.push("Pick at least one ESN objective.");
  const goal = oneLine(d.esnGoal);
  if (!goal) errors.push("Describe the goal of the event (needed for ESN Activities).");
  else if (goal.length < 20) errors.push("The goal is very short – say in a sentence what the event wants to achieve.");
  else if (goal.length > 600) errors.push("Keep the goal under 600 characters.");
  return errors;
}

// ── Validation ──────────────────────────────────────────────────────────────

export interface StepValidation {
  errors: string[];
  warnings: string[];
}

/** Errors block submitting; warnings are only shown. */
export function validateStep(d: DescriptionFields, step: StepId, todayIso?: string): StepValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const required = (v: string, msg: string) => {
    if (!oneLine(v)) errors.push(msg);
  };

  switch (step) {
    case "basics": {
      required(d.title, "The event name is missing.");
      if (!formatLongDate(d.dateIso)) errors.push("Pick the event date.");
      else if (todayIso && d.dateIso < todayIso) warnings.push("The event date is in the past.");
      const time = normalizeTime(d.time);
      if (time.error) errors.push(time.error);
      else if (time.value === "TBA") warnings.push('The time is still "TBA" – update it once it is fixed.');
      required(d.venue, "The venue is missing.");
      if (oneLine(d.meetingTime)) {
        const meet = normalizeTime(d.meetingTime);
        if (!oneLine(d.meeting)) errors.push("Add the meeting point for the meeting time – or clear the time.");
        else if (meet.error || meet.value!.includes("–")) errors.push(`"${oneLine(d.meetingTime)}" is not a meeting time – one time on the 24-hour clock, e.g. 08:15.`);
        else if (time.value && time.value !== "TBA" && meet.value !== "TBA" && meet.value! > time.value.slice(0, 5)) {
          warnings.push(`The meeting time (${meet.value}) is after the start (${time.value.slice(0, 5)}).`);
        }
      }
      break;
    }
    case "pricing": {
      const price = formatPrice(d.price, d.priceNote, d.esncardPrice);
      if (price.error) errors.push(price.error);
      else if (isTbaPrice(d.price)) warnings.push('The price is still "TBA" – add it with a later edit.');
      break;
    }
    case "intro": {
      required(d.hook, 'Add a short hook ("Are you ready for …?").');
      if (normalizeHook(d.hook).length > 90) warnings.push("The hook is quite long – keep it short and catchy.");
      if (!paragraph(d.intro)) {
        errors.push("Describe the event in 2–4 sentences.");
      } else {
        const n = countSentences(d.intro);
        const { min, max } = CONFIG.INTRO_SENTENCES;
        if (n < min || n > max) warnings.push(`The intro has ${plural(n, "sentence")} – the template asks for ${min}–${max}.`);
      }
      break;
    }
    case "program": {
      const program = bullets(d.program);
      const bring = bullets(d.bring);
      if (!program.length) errors.push('Add at least one point to "What does the event look like?".');
      const example = exampleLines(d.program);
      if (example.length) errors.push(`"What does the event look like?" still has the example text ("${example[0]}") – describe what really happens.`);
      if (!bring.length) errors.push('Add at least one item to "What should I bring?" (e.g. "Good mood 😄").');
      if (program.length > CONFIG.MAX_BULLETS || bring.length > CONFIG.MAX_BULLETS) {
        warnings.push(`Try to keep lists at ${CONFIG.MAX_BULLETS} bullet points or fewer.`);
      }
      const links = splitLinks(d.links);
      for (const l of links) {
        const name = oneLine(l.label);
        if (openGaps(l.url).length) continue;
        if (!isWebAddress(l.url)) errors.push(l.url ? `"${l.url.slice(0, 60)}" is not a web address – copy it from the browser, beginning with https://.` : `The link "${name}" has no address.`);
        else if (!name) warnings.push("Give every link a name, e.g. “Route” or “Buy your ticket”.");
      }
      if (links.length > CONFIG.MAX_LINKS) errors.push(`At most ${CONFIG.MAX_LINKS} links.`);
      if (bring.some((i) => !hasEmoji(i))) warnings.push('Tip: end every "What should I bring?" item with a fitting emoji, e.g. "Water 💧".');
      break;
    }
    case "extras": {
      required(d.closing, "Finish the closing sentence “We can’t wait to …”.");
      if (oneLine(d.importantHeading) && !bullets(d.important).length) {
        warnings.push("The important-info heading has no bullet points, so that section is left out.");
      }
      if (d.riskNotice.trim().length > CONFIG.MAX_RISK_NOTICE) errors.push(`The risk notice is too long – at most ${formatCount(CONFIG.MAX_RISK_NOTICE)} characters.`);
      break;
    }
    case "esn":
      errors.push(...validateEsn(d));
      break;
  }
  const gaps = STEP_FIELDS[step].flatMap((k) => openGaps(d[k]));
  if (gaps.length) errors.push(`Fill in what is new this time: ${gaps.join(", ")}.`);
  // Hard limit for the whole description, checked on every text step.
  if (step === "intro" || step === "program" || step === "extras") {
    const tooLong = lengthError(d);
    if (tooLong) errors.push(tooLong);
  }
  return { errors, warnings };
}

export interface FullValidation {
  ok: boolean;
  errors: Record<StepId, string[]>;
  warnings: string[];
  firstInvalid: StepId | null;
}

export function validateAll(d: DescriptionFields, todayIso?: string): FullValidation {
  const errors = {} as Record<StepId, string[]>;
  const warnings: string[] = [];
  for (const s of STEP_IDS) {
    const v = validateStep(d, s, todayIso);
    errors[s] = v.errors;
    warnings.push(...v.warnings);
  }
  const firstInvalid = STEP_IDS.find((s) => errors[s].length) ?? null;
  return { ok: !firstInvalid, errors, warnings, firstInvalid };
}

// ── Rendering ───────────────────────────────────────────────────────────────

export interface Line {
  text: string;
  bold: boolean;
  /** The line ends with a named link: `text` reads "• Route: https://…"; where links can have names it is "• Route". */
  link?: { label: string; url: string };
}

export interface Rendered {
  /** Plain text */
  plain: string;
  /** [start, end) ranges of bold text in `plain` */
  bold: Array<[number, number]>;
  /** Google Chat markup (*bold*) – what gets posted, and what the limit counts */
  chat: string;
  /** For the live preview */
  html: string;
  /** Telegram Bot API HTML */
  telegram: string;
  /** pretix Markdown */
  markdown: string;
}

/** Chat's "<https://…|Route>" for places that show the posted text as it is: "Route: https://…". */
export const plainLinks = (text: string) => text.replace(/<(https?:\/\/[^\s<>|]+)\|([^<>|\n]+)>/g, "$2: $1");

/**
 * The post for one channel, to copy (2026-12-27): links have their names there, not long addresses. pretix reads
 * Markdown; Telegram takes the formatted text, with the plain one as a fallback.
 */
export type Channel = "telegram" | "pretix";
export function textFor(channel: Channel, d: DescriptionFields): { text: string; html?: string } {
  const r = renderDescription(d);
  return channel === "pretix" ? { text: r.markdown } : { text: r.plain, html: r.telegram.replace(/\n/g, "<br>") };
}

/** Renders the template. Missing parts become [PLACEHOLDERS] so the preview always works. */
export function renderDescription(d: DescriptionFields, opts: { title?: boolean } = {}): Rendered {
  const lines: Line[] = [];
  const add = (text: string, bold = false) => lines.push({ text, bold });
  const gap = () => add("");
  const list = (items: string[], placeholder?: string) => (items.length ? items : placeholder ? [placeholder] : []).forEach((i) => add(`${CONFIG.BULLET} ${i}`));

  // Layout "B" (round 2026-11-08): the name on top, then the facts in the
  // order people need them (meet first, then where it starts), headings
  // straight above their lists.
  // Left out where the name is a field of its own (the ESN Activities form).
  const title = opts.title === false ? "" : oneLine(d.title);
  if (title) {
    add(title.toUpperCase(), true);
    gap();
  }
  add(`🗓️ ${formatLongDate(d.dateIso) || "[DAY], [DATE] [MONTH] [YEAR]"}`);
  const time = normalizeTime(d.time).value || "[TIME]";
  const venue = oneLine(d.venue) || "[VENUE]";
  const meeting = oneLine(d.meeting);
  if (meeting) {
    const at = normalizeTime(d.meetingTime).value;
    add(at && at !== "TBA" ? `🤝 ${at} · ${meeting}` : `🤝 Meeting point: ${meeting}`);
    add(`📍 ${time} · ${venue}`);
  } else {
    add(`⏰ ${time}`);
    add(`📍 ${venue}`);
  }
  add(`💸 ${formatPrice(d.price, d.priceNote, d.esncardPrice).value || "[PRICE]"}`);
  gap();
  add("Dear Internationals,");
  gap();
  add(`are you ready for ${normalizeHook(d.hook) || "[EXCITING HOOK]"}? 🎉`);
  gap();
  add(paragraph(d.intro) || "[2–4 SENTENCES DESCRIBING THE EVENT]");
  gap();
  add("🗺️ THE PLAN", true);
  (bullets(d.program).length ? bullets(d.program) : ["[WHAT WILL HAPPEN?]"]).forEach((i) => add(`→ ${i}`));
  gap();
  add("🎒 BRING ALONG", true);
  list(bullets(d.bring), "[ITEM]");

  const important = bullets(d.important);
  if (important.length) {
    gap();
    add(`⚠️ ${importantHeading(d)}`, true);
    list(important);
  }
  if (d.weather === true) {
    gap();
    add(CONFIG.WEATHER_NOTE);
  }
  // Where people click (2026-12-27): always the last thing before the goodbye – easy to find, and out of the way of the text.
  const links = descriptionLinks(d.links);
  if (links.length) {
    gap();
    add("🔗 LINKS", true);
    links.forEach((link) => lines.push({ text: `${CONFIG.BULLET} ${link.label}: ${link.url}`, bold: false, link }));
  }
  gap();
  add(`We can’t wait to ${normalizeClosing(d.closing) || "[FUN EVENT-SPECIFIC SENTENCE]"} ✨`);
  gap();
  CONFIG.SIGNATURE.forEach((s) => add(s));

  return renderLines(lines);
}

/**
 * Web addresses typed into the fields (round 2026-11-08). Telegram and Google
 * Chat link them by themselves; the preview, the ESN Activities form (HTML)
 * and pretix (Markdown) need them marked. Trailing punctuation stays text:
 * "see https://komoot.com/tour/1." links without the full stop.
 */
const URL_RE = /\bhttps?:\/\/[^\s<>"]+/gi;
const count = (s: string, c: string) => s.split(c).length - 1;

export function splitUrls(text: string): Array<{ text: string; url: boolean }> {
  const parts: Array<{ text: string; url: boolean }> = [];
  let at = 0;
  for (const m of text.matchAll(URL_RE)) {
    let url = m[0];
    // A closing bracket belongs to the address only when it opened one: "(https://x.de/a_(b))".
    while (/[.,;:!?'’”)\]]$/.test(url)) {
      const last = url.slice(-1);
      const open = last === ")" ? "(" : last === "]" ? "[" : null;
      if (open && count(url, open) >= count(url, last)) break;
      url = url.slice(0, -1);
    }
    if (!/^https?:\/\/[^/?#]+\.[^/?#]/i.test(url) && !/^https?:\/\/localhost\b/i.test(url)) continue;
    if (m.index! > at) parts.push({ text: text.slice(at, m.index), url: false });
    parts.push({ text: url, url: true });
    at = m.index! + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), url: false });
  return parts;
}

const htmlWithLinks = (text: string) =>
  splitUrls(text)
    .map((p) => (p.url ? `<a href="${escapeHtml(p.text)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.text)}</a>` : escapeHtml(p.text)))
    .join("");

const markdownWithLinks = (text: string) =>
  splitUrls(text)
    .map((p) => (p.url ? `<${p.text}>` : p.text.replace(/([\\`*_[\]#<>|])/g, "\\$1")))
    .join("");

export function renderLines(lines: Line[]): Rendered {
  let plain = "";
  let markdown = "";
  const bold: Array<[number, number]> = [];
  const chat: string[] = [];
  const html: string[] = [];
  const telegram: string[] = [];
  lines.forEach((l, i) => {
    const b = l.bold && l.text;
    if (i) plain += "\n";
    if (b) bold.push([plain.length, plain.length + l.text.length]);
    plain += l.text;
    chat.push(l.link ? `${CONFIG.BULLET} ${chatLink(l.link.url, l.link.label)}` : b ? `*${l.text}*` : l.text);
    const h = l.link ? `${CONFIG.BULLET} <a href="${escapeHtml(l.link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.link.label)}</a>` : htmlWithLinks(l.text);
    html.push(b ? `<b>${h}</b>` : h);
    // Telegram links bare addresses itself (and its HTML allows no target/rel).
    telegram.push(l.link ? `${CONFIG.BULLET} <a href="${escapeHtml(l.link.url)}">${escapeHtml(l.link.label)}</a>` : b ? `<b>${escapeHtml(l.text)}</b>` : escapeHtml(l.text));
    const md = l.link ? `${CONFIG.BULLET} [${l.link.label.replace(/([\\`*_[\]#<>|])/g, "\\$1")}](<${l.link.url}>)` : markdownWithLinks(l.text);
    if (i) markdown += l.text && lines[i - 1].text ? "  \n" : "\n";
    markdown += b ? `**${md}**` : md;
  });
  return {
    plain,
    bold,
    chat: chat.join("\n"),
    html: html.join("<br>").replace(/\n/g, "<br>"),
    telegram: telegram.join("\n"),
    markdown,
  };
}

/** What counts against CONFIG.MAX_CHARS: the Chat message as posted (incl. *bold* markers). */
export function descriptionLength(d: DescriptionFields): number {
  return renderDescription(d).chat.length;
}

export function formatCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function lengthError(d: DescriptionFields): string | null {
  const n = descriptionLength(d);
  return n > CONFIG.MAX_CHARS
    ? `The description is ${formatCount(n)} characters long – the maximum is ${formatCount(CONFIG.MAX_CHARS)}. ` +
        `Please shorten it by ${formatCount(n - CONFIG.MAX_CHARS)} characters.`
    : null;
}

/**
 * What a series keeps as its text (2026-12-27): the words. Date, time, place and price are each event's own
 * (save_series_text() drops them too).
 */
export const SERIES_TEXT_FIELDS = [
  "hook",
  "intro",
  "program",
  "bring",
  "links",
  "importantHeading",
  "important",
  "weather",
  "closing",
  "priceNote",
  "riskNotice",
  "esnType",
  "esnObjectives",
  "esnGoal",
  "esnAccess",
  "esnSustain",
] as const satisfies ReadonlyArray<keyof DescriptionFields>;
export type SeriesText = Pick<DescriptionFields, (typeof SERIES_TEXT_FIELDS)[number]>;

export function seriesText(d: DescriptionFields): SeriesText {
  return Object.fromEntries(SERIES_TEXT_FIELDS.map((k) => [k, d[k]])) as SeriesText;
}

/** The words people read, in their order: what "says something else" means below. */
export const SERIES_TEXT_AREAS = [
  { key: "hook", label: "Are you ready for …?" },
  { key: "intro", label: "Intro" },
  { key: "program", label: "What will happen?" },
  { key: "bring", label: "What should people bring?" },
  { key: "links", label: "Links" },
  { key: "important", label: "Important information" },
  { key: "closing", label: "We can’t wait to …" },
  { key: "priceNote", label: "Note after the price" },
] as const satisfies ReadonlyArray<{ key: keyof SeriesText; label: string }>;

/** "Train at [fill in: train time]" says the same as "Train at 08:12": only the gap is filled in. */
function fillsIn(line: string, gapped: string): boolean {
  const parts = oneLine(gapped).split(/\[fill in:?[^\]]*\]/i);
  if (parts.length === 1) return oneLine(line) === parts[0];
  return new RegExp(`^${parts.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+?")}$`, "u").test(oneLine(line));
}

/** An event's words as the next text of its series: lines that only fill in a gap of the text there now keep the gap. */
export function nextSeriesText(old: DescriptionFields | null, d: DescriptionFields): DescriptionFields {
  if (!old) return d;
  const next = { ...d };
  for (const { key } of SERIES_TEXT_AREAS) {
    const gapped = old[key].split("\n").filter((x) => openGaps(x).length);
    if (gapped.length) next[key] = d[key].split("\n").map((line) => (line.trim() && gapped.find((g) => fillsIn(line, g))) || line).join("\n");
  }
  return next;
}

/** Where an event's words say something else than its series' text (filled-in gaps and blank lines aside). */
export function seriesTextChanges(old: DescriptionFields, d: DescriptionFields): Array<{ key: keyof SeriesText; label: string; before: string; after: string }> {
  const next = nextSeriesText(old, d);
  const plain = (x: string) => x.split("\n").map(oneLine).filter(Boolean).join("\n");
  return SERIES_TEXT_AREAS.filter(({ key }) => plain(old[key]) !== plain(next[key])).map(({ key, label }) => ({ key, label, before: plain(old[key]), after: plain(next[key]) }));
}

/** "€ 9.50 (ESNcard € 7.50)" → { price, priceNote }. */
export function splitPriceText(text: string): { price: string; priceNote: string } {
  const s = oneLine(text);
  const m = s.match(/^(.*?)\s*\((.*)\)$/);
  return m ? { price: m[1], priceNote: m[2] } : { price: s, priceNote: "" };
}

/**
 * A template from an earlier event: its words. Date, time, place and price are this event's (2026-12-27: the
 * bot's "Use" kept only the date, so last year's price and platform came along unseen). An event without a
 * place takes the earlier one, with its meeting point but not the old meeting time.
 */
export function fromTemplate(template: DescriptionFields, current: DescriptionFields, riskLocked = false): DescriptionFields {
  // Once people signed in, the risk notice they agreed to stays.
  const { dateIso, time, price, esncardPrice, venue, meeting, meetingTime } = current;
  const place = oneLine(venue) ? { venue, meeting, meetingTime } : { venue: template.venue, meeting: template.meeting, meetingTime: "" };
  return { ...template, dateIso, time, price, esncardPrice, ...place, title: current.title || template.title, ...(riskLocked && { riskNotice: current.riskNotice }) };
}
