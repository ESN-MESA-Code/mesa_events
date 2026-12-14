"use client";

// A note's drawing. Stored drawings are canonical (lib/sugar/svg.ts – the
// database accepts nothing else): only <path>s with numeric path data and
// palette colours. Such a drawing is rebuilt here as React elements from
// those validated values (never innerHTML) so its strokes can replay when
// the card comes into view (stroke-dashoffset; off with
// prefers-reduced-motion). Anything that is not canonical is shown only as
// an <img> of its data: URL.
import { useEffect, useMemo, useRef, useState } from "react";
import { isCanonicalSugarSvg, svgDataUrl } from "@/lib/sugar/svg";
import { cn } from "@/lib/utils";

interface CanonicalPath {
  d: string;
  fill: string;
  stroke: string;
  width: number;
}

const PATH = /<path d="([^"]*)" fill="([^"]*)" stroke="([^"]*)" stroke-width="([^"]*)" stroke-linecap="round" stroke-linejoin="round"\/>/g;

/** The paths and viewBox of a canonical drawing, or null for anything else. */
export function canonicalParts(svg: string): { viewBox: string; paths: CanonicalPath[] } | null {
  if (!isCanonicalSugarSvg(svg)) return null;
  const viewBox = /viewBox="([^"]*)"/.exec(svg)![1]!;
  return { viewBox, paths: [...svg.matchAll(PATH)].map((m) => ({ d: m[1]!, fill: m[2]!, stroke: m[3]!, width: Number(m[4]) })) };
}

export function SugarDrawing({ svg, alt, className, replay }: { svg: string; alt: string | null; className?: string; replay?: boolean }) {
  const parts = useMemo(() => canonicalParts(svg), [svg]);
  const ref = useRef<SVGSVGElement>(null);
  const [run, setRun] = useState(0);

  // Replays once each time it scrolls into view (and when `replay` turns on).
  useEffect(() => {
    const el = ref.current;
    if (!el || !parts) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setRun((r) => r + 1);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [parts]);
  // `replay` turning on (the homepage card shows this note) draws it again.
  const [wasReplay, setWasReplay] = useState(replay);
  if (replay !== wasReplay) {
    setWasReplay(replay);
    if (replay) setRun((r) => r + 1);
  }

  if (!parts) {
    // eslint-disable-next-line @next/next/no-img-element -- a data: URL, never inline markup
    return <img src={svgDataUrl(svg)} alt={alt ?? ""} className={cn("block", className)} loading="lazy" decoding="async" data-testid="note-drawing" />;
  }
  const steps = parts.paths.length;
  // The whole replay stays under ~1.8 s however many strokes there are.
  const gap = Math.min(140, 1200 / Math.max(steps, 1));
  return (
    <svg
      ref={ref}
      viewBox={parts.viewBox}
      className={cn("block", className)}
      role={alt ? "img" : undefined}
      aria-label={alt ?? undefined}
      aria-hidden={alt ? undefined : true}
      data-testid="note-drawing"
    >
      <g key={run}>
        {parts.paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            fill={p.fill}
            stroke={p.stroke}
            strokeWidth={p.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            className={run > 0 ? (p.fill === "none" ? "sugar-ink" : "sugar-ink-fill") : undefined}
            style={run > 0 ? { animationDelay: `${Math.round(i * gap)}ms` } : undefined}
          />
        ))}
      </g>
    </svg>
  );
}
