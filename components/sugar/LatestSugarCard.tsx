"use client";

// Home's "Latest sugar" card (spec "Homepage order" 3): the newest public
// notes across MESA, rotating through the 3 most recent every 8 s with a
// crossfade – paused on hover and focus and by its own button, never with
// prefers-reduced-motion, aria-live off. Author (or Anonymous), recipient,
// the text in at most 4 lines, the drawing small, the hearts. A tap opens
// the recipient's board at the note.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, Pause, Play, Plus } from "lucide-react";
import type { SugarNote } from "@/lib/sugar/load";
import { authorLine, nextIndex, noteHref, ROTATE_MS, shouldRotate } from "@/lib/sugar/ui";
import { cn } from "@/lib/utils";
import { SugarDrawing } from "@/components/sugar/SugarDrawing";

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function LatestSugarCard({ notes, viewerId }: { notes: SugarNote[]; viewerId: string }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduced = useReducedMotion();
  const rotating = shouldRotate(notes.length, hovered || focused || stopped, reduced);

  useEffect(() => {
    if (!rotating) return;
    const t = setInterval(() => setIndex((i) => nextIndex(i, notes.length)), ROTATE_MS);
    return () => clearInterval(t);
  }, [rotating, notes.length]);

  return (
    <section
      aria-labelledby="latest-sugar-title"
      className="relative overflow-hidden rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(29,27,58,.06),0_8px_24px_rgba(29,27,58,.08)] sm:p-5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocused(false)}
      data-testid="latest-sugar"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="latest-sugar-title" className="text-xs font-bold uppercase tracking-[0.08em] text-[#B0006A]">
          Latest sugar
        </h2>
        {notes.length > 1 && (
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              {notes.map((n, i) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setIndex(i);
                    setStopped(true);
                  }}
                  aria-label={`Show note ${i + 1} of ${notes.length}`}
                  aria-current={i === index ? "true" : undefined}
                  className="flex h-6 items-center"
                >
                  <span className={cn("block h-1.5 rounded-full transition-all duration-500", i === index ? "w-[18px] bg-[#1D1B3A]" : "w-1.5 bg-[#D6D1E0]")} />
                </button>
              ))}
            </div>
            {!reduced && (
              <button
                type="button"
                onClick={() => setStopped((s) => !s)}
                aria-label={stopped ? "Play the notes" : "Pause the notes"}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#5E5A72] hover:bg-gray-100 hover:text-[#1D1B3A]"
              >
                {stopped ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            )}
          </div>
        )}
      </div>

      {notes.length === 0 ? (
        <div className="py-3">
          <p className="text-[15px] text-[#1D1B3A]">No sugar yet. Be the first to thank someone who made a difference.</p>
          <Link href="/sugar/new" className="mt-3 inline-flex items-center gap-1.5 rounded-2xl bg-esn-magenta px-4 py-2 text-sm font-semibold text-white hover:bg-[#C70077]">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thank someone
          </Link>
        </div>
      ) : (
        // All notes stacked in one grid cell: the card keeps the tallest height, the shown one fades in.
        <div className="mt-2 grid" aria-live="off">
          {notes.map((note, i) => {
            const { from, to } = authorLine(note, viewerId);
            const shown = i === index;
            const hearts = note.reactions?.heart ?? 0;
            return (
              <Link
                key={note.id}
                href={noteHref(note, viewerId)}
                aria-hidden={!shown}
                tabIndex={shown ? 0 : -1}
                className={cn(
                  "col-start-1 row-start-1 block rounded-xl outline-none transition-[opacity,transform] duration-700 ease-out focus-visible:ring-2 focus-visible:ring-esn-accent motion-reduce:transition-none",
                  shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
                )}
                data-testid={shown ? "latest-sugar-note" : undefined}
              >
                <p className="text-[13px] text-[#5E5A72]">
                  {from} <span aria-hidden="true">→</span>
                  <span className="sr-only">to</span> <b className="font-semibold text-[#1D1B3A]">{to}</b>
                </p>
                <p className="mt-2 line-clamp-4 text-[17px] font-medium leading-snug text-[#1D1B3A]">“{note.body}”</p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  {note.drawing_svg ? <SugarDrawing svg={note.drawing_svg} alt={note.drawing_alt} className="h-14 w-auto max-w-[9rem]" replay={shown} /> : <span />}
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[#1D1B3A]">
                    <Heart className="h-[18px] w-[18px] text-esn-magenta" fill="currentColor" aria-hidden="true" />
                    <span aria-hidden="true">{hearts}</span>
                    <span className="sr-only">{`${hearts} ${hearts === 1 ? "heart" : "hearts"}`}</span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
