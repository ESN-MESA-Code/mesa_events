"use client";

// The enlarged picture: a button on every one opens it full size in a dialog,
// markers and steps included – on a phone it can be scrolled and zoomed. A
// native <dialog>: Esc closes it, focus stays inside.
import { useRef } from "react";
import { Maximize2, X } from "lucide-react";

export interface ShotData {
  src: string;
  width: number;
  height: number;
  marks: Mark[];
}

interface Mark {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The numbered markers over a picture, in percent of it. The number sits outside the frame's corner, so it covers no text. */
export function Markers({ marks }: { marks: Mark[] }) {
  return marks.map((m, i) => (
    <span key={i} aria-hidden="true">
      <span className="pointer-events-none absolute rounded-md outline-2 outline-offset-2 outline-[#F39A3C]" style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` }} />
      <span
        className="pointer-events-none absolute flex h-5 w-5 -translate-x-3/4 -translate-y-3/4 items-center justify-center rounded-full bg-esn text-[11px] font-bold text-white shadow-md ring-2 ring-white sm:h-6 sm:w-6 sm:text-xs"
        style={{ left: `max(${m.x}%, 1.4rem)`, top: `max(${m.y}%, 1.4rem)` }}
      >
        {i + 1}
      </span>
    </span>
  ));
}

export function ShotZoom({ shot, title, children }: { shot: ShotData; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-gray-900/80 p-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold text-white shadow-md backdrop-blur hover:bg-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        data-testid="shot-zoom"
      >
        <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Enlarge</span>
        <span className="sr-only">
          <span className="sm:hidden">Enlarge</span> the picture: {title}
        </span>
      </button>
      <dialog
        ref={ref}
        aria-label={`Screenshot: ${title}`}
        className="m-auto h-[94vh] max-h-none w-[96vw] max-w-[1400px] overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-gray-950/70"
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        data-testid="shot-dialog"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-2.5">
            <p className="min-w-0 flex-1 truncate font-semibold text-gray-900">{title}</p>
            <button type="button" onClick={() => ref.current?.close()} className="rounded-md p-1.5 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid min-h-0 flex-1 overflow-auto lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 overflow-auto bg-gray-100 p-3">
              <div className="relative mx-auto w-full min-w-[640px] max-w-[1200px] overflow-hidden rounded-lg bg-white shadow">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" src={shot.src} alt={`${title}: the page in MESA, with demo data. The numbered steps beside it explain it.`} width={shot.width} height={shot.height} className="block h-auto w-full" />
                <Markers marks={shot.marks} />
              </div>
            </div>
            <div className="border-t border-gray-200 p-4 lg:border-l lg:border-t-0">{children}</div>
          </div>
        </div>
      </dialog>
    </>
  );
}
