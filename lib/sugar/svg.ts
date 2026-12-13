// Sugar note drawings (docs/appreciation/01-appreciation-features-spec.md,
// "Drawing scratchpad"): the drawing pad saves an SVG string; before it is
// stored, this strict sanitiser rebuilds it from scratch in ONE canonical
// form – nothing from the input is copied through except validated numbers
// and palette colours:
//
//   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H">
//     <path d="M 1 2 L 3 4" fill="none" stroke="#EC008C" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
//     …
//   </svg>                                          (without line breaks)
//
// Only <path> elements survive (anything else – script, foreignObject,
// image, use, style, comments, CDATA, entities, event handlers, href – is
// dropped), `d` keeps only path commands and numbers (rounded to 2
// decimals), colours only the five palette colours (else "none"). At most
// 100 KB in and out and 300 paths. The database accepts only this form
// (private.is_canonical_svg(), migration 20261213000200) – keep both in step.
// Pure: runs on the server (actions) and in the browser (preview).

/** The five drawing colours (ink first; the ESN colours of the categories). */
export const SUGAR_PALETTE = [
  { name: "Ink", hex: "#1D1B3A" },
  { name: "Magenta", hex: "#EC008C" },
  { name: "Cyan", hex: "#00AEEF" },
  { name: "Orange", hex: "#F47B20" },
  { name: "Green", hex: "#7AC143" },
] as const;
export type SugarColor = (typeof SUGAR_PALETTE)[number]["hex"];

/** The pad's logical size (aspect ratio kept when scaled). */
export const SUGAR_VIEWBOX = { width: 358, height: 150 } as const;
export const SUGAR_STROKE_WIDTH = 4;
export const MAX_SVG_BYTES = 100 * 1024;
export const MAX_SVG_PATHS = 300;

export type SanitizeError = "not_svg" | "too_large" | "too_many_paths";
export type SanitizeResult = { ok: true; svg: string | null; paths: number } | { ok: false; error: SanitizeError; message: string };

const MESSAGES: Record<SanitizeError, string> = {
  not_svg: "The drawing could not be read.",
  too_large: "The drawing is too big – try fewer strokes.",
  too_many_paths: `A drawing can have up to ${MAX_SVG_PATHS} strokes.`,
};

const PALETTE_BY_LOWER = new Map<string, SugarColor>(SUGAR_PALETTE.map((c) => [c.hex.toLowerCase(), c.hex]));
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const MAX_COORD = 100_000;

const byteLength = (s: string) => new TextEncoder().encode(s).length;
const fail = (error: SanitizeError): SanitizeResult => ({ ok: false, error, message: MESSAGES[error] });

/** 12.345 → "12.35", -0.001 → "0", 1e3 → "1000"; null when not a finite number in range. */
function num(raw: string, max = MAX_COORD): string | null {
  if (!NUMBER.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > max) return null;
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) || r === 0 ? "0" : String(r);
}

/** Attributes of a tag's inside (`name="value"` / `name='value'`), names as written. */
function attributes(inside: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of inside.matchAll(/([^\s=/"'<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const name = m[1]!;
    if (!out.has(name)) out.set(name, m[2] ?? m[3] ?? "");
  }
  return out;
}

/** A path's `d` in canonical form ("M 1 2 L 3 4 Z"), or null if anything else is in it. */
export function canonicalPathData(d: string): string | null {
  if (d.includes("&")) return null;
  const tokens: string[] = [];
  const re = /\s*,?\s*([MLHVCSQTAZmlhvcsqtaz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/y;
  let pos = 0;
  while (pos < d.length) {
    re.lastIndex = pos;
    const m = re.exec(d);
    if (!m) {
      if (/^[\s,]*$/.test(d.slice(pos))) break;
      return null;
    }
    pos = re.lastIndex;
    const t = m[1]!;
    if (/^[A-Za-z]$/.test(t)) tokens.push(t);
    else {
      const n = num(t);
      if (n === null) return null;
      tokens.push(n);
    }
  }
  if (!tokens.length || !/^[Mm]$/.test(tokens[0]!)) return null;
  return tokens.join(" ");
}

function color(raw: string | undefined): SugarColor | "none" | null {
  if (raw === undefined) return null;
  const v = raw.trim().toLowerCase();
  if (v === "none" || v === "transparent") return "none";
  return PALETTE_BY_LOWER.get(v) ?? "none";
}

function strokeWidth(raw: string | undefined, fallback: number): string {
  if (raw !== undefined) {
    const n = num(raw.trim().replace(/px$/, ""), 99.99);
    if (n !== null && Number(n) > 0) return n;
  }
  return String(fallback);
}

/** One <path> in canonical form, or null when it would draw nothing / is not valid. */
function canonicalPath(attrs: Map<string, string>): string | null {
  const d = canonicalPathData(attrs.get("d") ?? "");
  if (!d) return null;
  let fill = color(attrs.get("fill"));
  const stroke = color(attrs.get("stroke")) ?? "none";
  // SVG fills a path black when no fill is given: the pad's ink instead (unless it is a stroke).
  if (fill === null) fill = stroke === "none" ? SUGAR_PALETTE[0].hex : "none";
  if (fill === "none" && stroke === "none") return null;
  const width = stroke === "none" ? "0" : strokeWidth(attrs.get("stroke-width"), SUGAR_STROKE_WIDTH);
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function viewBox(raw: string | undefined): string {
  const parts = (raw ?? "").trim().split(/[\s,]+/);
  if (parts.length === 4 && parts.every((p) => NUMBER.test(p))) {
    const [x, y, w, h] = parts.map(Number) as [number, number, number, number];
    const W = Math.round(w);
    const H = Math.round(h);
    if (x === 0 && y === 0 && W >= 1 && W <= 9999 && H >= 1 && H <= 9999) return `0 0 ${W} ${H}`;
  }
  return `0 0 ${SUGAR_VIEWBOX.width} ${SUGAR_VIEWBOX.height}`;
}

/**
 * The canonical drawing of an untrusted SVG string. `svg: null` when it
 * holds no drawable path (store no drawing). Never throws.
 */
export function sanitizeSugarSvg(input: unknown): SanitizeResult {
  if (typeof input !== "string") return fail("not_svg");
  if (input.length > MAX_SVG_BYTES || byteLength(input) > MAX_SVG_BYTES) return fail("too_large");
  // Comments, CDATA, processing instructions and the DOCTYPE (entity definitions) go first.
  const text = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\])?\s*>/gi, "");
  const root = /<svg(?=[\s/>])([^<>]*)>/.exec(text);
  if (!root) return fail("not_svg");
  const box = viewBox(attributes(root[1]!).get("viewBox"));
  const paths: string[] = [];
  for (const m of text.slice(root.index).matchAll(/<path(?=[\s/>])([^<>]*)>/g)) {
    const p = canonicalPath(attributes(m[1]!.replace(/\/\s*$/, "")));
    if (!p) continue;
    paths.push(p);
    if (paths.length > MAX_SVG_PATHS) return fail("too_many_paths");
  }
  if (!paths.length) return { ok: true, svg: null, paths: 0 };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${paths.join("")}</svg>`;
  if (byteLength(svg) > MAX_SVG_BYTES) return fail("too_large");
  return { ok: true, svg, paths: paths.length };
}

const PATH_RE =
  /<path d="[MLHVCSQTAZmlhvcsqtaz][MLHVCSQTAZmlhvcsqtaz0-9 .-]*" fill="(none|#1D1B3A|#EC008C|#00AEEF|#F47B20|#7AC143)" stroke="(none|#1D1B3A|#EC008C|#00AEEF|#F47B20|#7AC143)" stroke-width="[0-9]{1,2}(\.[0-9]{1,2})?" stroke-linecap="round" stroke-linejoin="round"\/>/g;

/** The database's check (private.is_canonical_svg()), in TypeScript – for tests and the UI. */
export function isCanonicalSugarSvg(svg: string): boolean {
  if (byteLength(svg) > MAX_SVG_BYTES) return false;
  const m = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 [1-9][0-9]{0,3} [1-9][0-9]{0,3}">([\s\S]*)<\/svg>$/.exec(svg);
  if (!m) return false;
  const paths = m[1]!.match(PATH_RE)?.length ?? 0;
  return paths >= 1 && paths <= MAX_SVG_PATHS && m[1]!.replace(PATH_RE, "") === "";
}

/** For <img src>: a stored (canonical) drawing as a data URL – never inline user markup. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
