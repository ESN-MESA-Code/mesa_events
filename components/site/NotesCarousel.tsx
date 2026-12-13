"use client";

import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Sugar notes drifting by: a slow carousel (one step every 7 s) that pauses
 * on hover, on focus and with its pause button. With reduced motion (and
 * without JavaScript) it is a plain, swipeable row.
 */
export function NotesCarousel({ children, label }: { children: ReactNode; label: string }) {
  const slides = Children.toArray(children);
  const track = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const running = !reduced && !paused && !hovered && slides.length > 1;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 7000);
    return () => window.clearInterval(t);
  }, [running, slides.length]);

  useEffect(() => {
    const el = track.current;
    const slide = el?.children[index] as HTMLElement | undefined;
    if (!el || !slide || reduced) return;
    el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: "smooth" });
  }, [index, reduced]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="flex flex-col gap-5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
    >
      <div ref={track} className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0" aria-live={running ? "off" : "polite"}>
        {slides.map((s, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} className="w-[85%] shrink-0 snap-start sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-40px)/3)]">
            {s}
          </div>
        ))}
      </div>
      {slides.length > 1 && !reduced && (
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-paper px-5 text-[19px] font-black text-paper hover:bg-paper hover:text-magenta"
          >
            {paused ? "Play" : "Pause"}
            <span className="sr-only"> the notes carousel</span>
          </button>
          <div className="flex gap-1.5" aria-hidden="true">
            {slides.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full bg-paper transition-all duration-500", i === index ? "w-6" : "w-1.5 opacity-60")} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
