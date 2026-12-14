"use client";

// The little drawing (spec "Drawing scratchpad"): an SVG pad of 358 × 150
// units that scales to its container, pointer events with touch-action:
// none (drawing does not scroll the page), strokes smoothed with
// perfect-freehand (lib/sugar/drawing.ts), five colours, Undo and Clear.
// Keyboard users pass it with one tab stop (the colour radios); Undo and
// Clear are off until there is a stroke.
import { useId, useRef, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { clampPoint, keepPoint, strokePathData, type Stroke } from "@/lib/sugar/drawing";
import { MAX_SVG_PATHS, SUGAR_PALETTE, SUGAR_STROKE_WIDTH, SUGAR_VIEWBOX, type SugarColor } from "@/lib/sugar/svg";
import { cn } from "@/lib/utils";

export function DrawingPad({ strokes, onChange }: { strokes: Stroke[]; onChange: (strokes: Stroke[]) => void }) {
  const [color, setColor] = useState<SugarColor>(SUGAR_PALETTE[1].hex);
  const [current, setCurrentState] = useState<Stroke | null>(null);
  // The stroke being drawn, also as a ref: pointerup and lostpointercapture both end it, only once.
  const live = useRef<Stroke | null>(null);
  const setCurrent = (s: Stroke | null) => {
    live.current = s;
    setCurrentState(s);
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const titleId = useId();
  const full = strokes.length >= MAX_SVG_PATHS;

  function pointAt(e: React.PointerEvent): [number, number] {
    const box = svgRef.current!.getBoundingClientRect();
    return clampPoint(((e.clientX - box.left) * SUGAR_VIEWBOX.width) / box.width, ((e.clientY - box.top) * SUGAR_VIEWBOX.height) / box.height);
  }

  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (full || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setCurrent({ color, points: [pointAt(e)] });
  }

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const s = live.current;
    if (!s) return;
    const p = pointAt(e);
    if (keepPoint(s.points, p)) setCurrent({ ...s, points: [...s.points, p] });
  }

  function up() {
    const s = live.current;
    if (!s) return;
    setCurrent(null);
    onChange([...strokes, s]);
  }

  const shown = current ? [...strokes, current] : strokes;
  return (
    <div role="group" aria-labelledby={titleId} className="space-y-2" data-testid="drawing-pad">
      <div className="flex items-center justify-between gap-2">
        <span id={titleId} className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">
          Drawing pad (optional)
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => onChange(strokes.slice(0, -1))}
            disabled={!strokes.length}
            aria-label="Undo the last stroke"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white text-[#1D1B3A] shadow-sm hover:bg-gray-50 disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={!strokes.length}
            aria-label="Clear the drawing"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white text-[#1D1B3A] shadow-sm hover:bg-gray-50 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SUGAR_VIEWBOX.width} ${SUGAR_VIEWBOX.height}`}
        className={cn("block aspect-[358/150] w-full rounded-xl border border-dashed border-[#CFC8DA] bg-white", full ? "cursor-not-allowed" : "cursor-crosshair")}
        style={{ touchAction: "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        aria-hidden="true"
        data-testid="drawing-canvas"
      >
        {shown.map((s, i) => (
          <path key={i} d={strokePathData(s.points)} fill="none" stroke={s.color} strokeWidth={SUGAR_STROKE_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      <div className="flex items-center gap-2.5" role="radiogroup" aria-label="Drawing colour">
        {SUGAR_PALETTE.map((c) => (
          <label key={c.hex} className="relative cursor-pointer rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-esn-accent">
            <input type="radio" name="sugar-colour" value={c.hex} checked={color === c.hex} onChange={() => setColor(c.hex)} className="sr-only" aria-label={c.name} />
            <span
              aria-hidden="true"
              className={cn(
                "block h-8 w-8 rounded-full border-[3px] ring-1 ring-[#CFC8DA] transition-transform duration-150 active:scale-90 motion-reduce:transition-none",
                color === c.hex ? "scale-110 border-[#1D1B3A] shadow-md" : "border-white hover:scale-105"
              )}
              style={{ background: c.hex }}
            />
          </label>
        ))}
        {full && <span className="text-xs text-[#5E5A72]">That is the most strokes a drawing can have.</span>}
      </div>
    </div>
  );
}
