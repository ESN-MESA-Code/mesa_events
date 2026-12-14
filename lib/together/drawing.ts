// A stored Sugar drawing (always canonical: lib/sugar/svg.ts, checked by the
// database) as data, so show mode can replay its strokes as React elements
// instead of inserting markup. Anything not canonical returns null (shown as
// an <img> instead). Pure (tests/unit/together.test.ts).
import { isCanonicalSugarSvg } from "@/lib/sugar/svg";

export interface DrawingPath {
  d: string;
  fill: string;
  stroke: string;
  width: number;
}

export function parseDrawing(svg: string | null | undefined): { width: number; height: number; paths: DrawingPath[] } | null {
  if (!svg || !isCanonicalSugarSvg(svg)) return null;
  const box = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)!;
  const paths = [...svg.matchAll(/<path d="([^"]*)" fill="([^"]*)" stroke="([^"]*)" stroke-width="([^"]*)"/g)].map((m) => ({
    d: m[1]!,
    fill: m[2]!,
    stroke: m[3]!,
    width: Number(m[4]),
  }));
  return { width: Number(box[1]), height: Number(box[2]), paths };
}
