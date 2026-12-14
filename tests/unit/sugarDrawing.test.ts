import { describe, expect, it } from "vitest";
import { clampPoint, drawingForSend, keepPoint, strokePathData, strokesToSvg, type Stroke } from "@/lib/sugar/drawing";
import { isCanonicalSugarSvg, MAX_SVG_PATHS, sanitizeSugarSvg, SUGAR_PALETTE } from "@/lib/sugar/svg";

const wave = (n: number, dy = 0): [number, number][] => Array.from({ length: n }, (_, i) => [10 + i * 3, 60 + dy + Math.sin(i / 3) * 20] as [number, number]);

describe("drawing pad → canonical SVG", () => {
  it("smooth strokes in every palette colour pass the database's check unchanged", () => {
    const strokes: Stroke[] = SUGAR_PALETTE.map((c, i) => ({ color: c.hex, points: wave(40, i * 5) }));
    const raw = strokesToSvg(strokes)!;
    const sent = drawingForSend(strokes);
    expect(sent.ok).toBe(true);
    const svg = (sent as { svg: string }).svg;
    expect(isCanonicalSugarSvg(svg)).toBe(true);
    // The pad already writes the canonical form: sanitising changes nothing.
    expect(sanitizeSugarSvg(raw)).toMatchObject({ ok: true, svg: raw, paths: 5 });
    expect(svg).toContain('stroke="#EC008C" stroke-width="4"');
  });

  it("a tap is a dot; two points a line; curves in between", () => {
    expect(strokePathData([[5, 5]])).toBe("M 5 5 L 5 5");
    expect(strokePathData([])).toBe("");
    expect(strokePathData(wave(10))).toMatch(/^M [\d.]+ [\d.]+ (Q [\d. ]+ )+L [\d.]+ [\d.]+$/);
    const dot = drawingForSend([{ color: "#1D1B3A", points: [[100, 50]] }]);
    expect(dot.ok && dot.svg && isCanonicalSugarSvg(dot.svg)).toBe(true);
  });

  it("no strokes: no drawing; too many strokes: a message", () => {
    expect(drawingForSend([])).toEqual({ ok: true, svg: null });
    const many: Stroke[] = Array.from({ length: MAX_SVG_PATHS + 1 }, () => ({ color: "#1D1B3A", points: [[1, 1]] }));
    expect(drawingForSend(many)).toMatchObject({ ok: false });
  });

  it("points stay on the pad and close points are skipped", () => {
    expect(clampPoint(-5, 400)).toEqual([0, 150]);
    expect(keepPoint([[10, 10]], [10.5, 10.5])).toBe(false);
    expect(keepPoint([[10, 10]], [12, 10])).toBe(true);
    expect(keepPoint([], [0, 0])).toBe(true);
  });
});
