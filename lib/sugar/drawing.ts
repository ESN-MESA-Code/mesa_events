// The drawing pad's strokes as the canonical SVG of lib/sugar/svg.ts (spec
// "Drawing scratchpad"): perfect-freehand smooths each stroke's points
// (getStrokePoints, streamline), the smoothed centre line becomes one
// stroked <path> (M, then quadratic curves through the midpoints) in a
// palette colour at SUGAR_STROKE_WIDTH – exactly the shape the sanitiser
// keeps and the database's check accepts. Pure (tests/unit/sugarDrawing.test.ts).
import { getStrokePoints } from "perfect-freehand";
import { MAX_SVG_BYTES, MAX_SVG_PATHS, SUGAR_STROKE_WIDTH, SUGAR_VIEWBOX, sanitizeSugarSvg, type SugarColor } from "@/lib/sugar/svg";

export interface Stroke {
  color: SugarColor;
  /** Pad coordinates (viewBox units). */
  points: [number, number][];
}

/** Points closer than this (viewBox units) to the last one are skipped while drawing. */
export const MIN_POINT_DISTANCE = 1.2;

const r = (n: number) => {
  const v = Math.round(Math.min(Math.max(n, -999), 9999) * 10) / 10;
  return Object.is(v, -0) ? "0" : String(v);
};

/** Clamps a point to the pad. */
export function clampPoint(x: number, y: number): [number, number] {
  return [Math.min(Math.max(x, 0), SUGAR_VIEWBOX.width), Math.min(Math.max(y, 0), SUGAR_VIEWBOX.height)];
}

/** Whether a new point is far enough from the last one to keep. */
export function keepPoint(points: readonly [number, number][], p: [number, number]): boolean {
  const last = points.at(-1);
  return !last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= MIN_POINT_DISTANCE;
}

/** A stroke's path data: a dot for one point, else smoothed quadratic curves. */
export function strokePathData(points: readonly [number, number][]): string {
  if (!points.length) return "";
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${r(x)} ${r(y)} L ${r(x)} ${r(y)}`;
  }
  const smooth = getStrokePoints(points as [number, number][], { size: SUGAR_STROKE_WIDTH, streamline: 0.45, last: true }).map((p) => p.point);
  const pts = smooth.length >= 2 ? smooth : (points as [number, number][]);
  const parts = [`M ${r(pts[0]![0])} ${r(pts[0]![1])}`];
  if (pts.length === 2) {
    parts.push(`L ${r(pts[1]![0])} ${r(pts[1]![1])}`);
    return parts.join(" ");
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    parts.push(`Q ${r(x)} ${r(y)} ${r((x + nx) / 2)} ${r((y + ny) / 2)}`);
  }
  const end = pts.at(-1)!;
  parts.push(`L ${r(end[0])} ${r(end[1])}`);
  return parts.join(" ");
}

/** The pad's drawing as SVG (before sanitising), or null when there is no stroke. */
export function strokesToSvg(strokes: readonly Stroke[]): string | null {
  const paths = strokes
    .filter((s) => s.points.length)
    .map((s) => `<path d="${strokePathData(s.points)}" fill="none" stroke="${s.color}" stroke-width="${SUGAR_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (!paths.length) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SUGAR_VIEWBOX.width} ${SUGAR_VIEWBOX.height}">${paths.join("")}</svg>`;
}

export type DrawingResult = { ok: true; svg: string | null } | { ok: false; message: string };

/** The drawing to send: canonical (as the server will store it), null without strokes, or why it cannot be sent. */
export function drawingForSend(strokes: readonly Stroke[]): DrawingResult {
  if (strokes.length > MAX_SVG_PATHS) return { ok: false, message: `A drawing can have up to ${MAX_SVG_PATHS} strokes.` };
  const raw = strokesToSvg(strokes);
  if (!raw) return { ok: true, svg: null };
  if (new TextEncoder().encode(raw).length > MAX_SVG_BYTES) return { ok: false, message: "The drawing is too big – try fewer strokes." };
  const clean = sanitizeSugarSvg(raw);
  return clean.ok ? { ok: true, svg: clean.svg } : { ok: false, message: clean.message };
}
