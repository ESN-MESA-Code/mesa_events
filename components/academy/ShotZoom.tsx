"use client";

// The enlarged screenshot: a button on every annotated screenshot opens it
// full size in a dialog, markers and legend included – on a phone it can be
// scrolled and zoomed. A native <dialog>: Esc closes it, focus stays inside.
import { useRef } from "react";
import { Maximize2, X } from "lucide-react";

export interface ShotData {
  src: string;
  srcSm: string;
  width: number;
  height: number;
  marks: Array<{ n: number; label: string; x: number; y: number; w: number; h: number }>;
}

export function ShotZoom({ shot, caption, mobile }: { shot: ShotData; caption: string; mobile?: boolean }) {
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
          <span className="sm:hidden">Enlarge</span> the screenshot: {caption}
        </span>
      </button>
      <dialog
        ref={ref}
        aria-label={`Screenshot: ${caption}`}
        className="m-auto h-[94vh] max-h-none w-[96vw] max-w-[1400px] overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-gray-950/70"
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        data-testid="shot-dialog"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-2.5">
            <p className="min-w-0 flex-1 truncate font-semibold text-gray-900">{caption}</p>
            <button type="button" onClick={() => ref.current?.close()} className="rounded-md p-1.5 text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid min-h-0 flex-1 overflow-auto lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 overflow-auto bg-gray-100 p-3">
              <div className={`relative mx-auto w-full overflow-hidden rounded-lg bg-white shadow ${mobile ? "max-w-[420px]" : "min-w-[640px] max-w-[1200px]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" src={shot.src} alt={`Screenshot of MESA: ${caption} (demo data). The numbered markers are listed beside it.`} width={shot.width} height={shot.height} className="block h-auto w-full" />
                {shot.marks.map((m) => (
                  <span key={m.n} aria-hidden="true">
                    <span className="pointer-events-none absolute rounded-md outline-2 outline-offset-2 outline-[#F39A3C] outline-dashed" style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` }} />
                    <span className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-esn text-sm font-bold text-white shadow-md ring-2 ring-white" style={{ left: `${Math.max(1.5, m.x)}%`, top: `${Math.max(2, m.y)}%` }}>
                      {m.n}
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <ol className="space-y-2.5 border-t border-gray-200 p-4 text-sm text-gray-800 lg:border-l lg:border-t-0">
              {shot.marks.map((m) => (
                <li key={m.n} className="flex gap-2">
                  <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-esn text-[11px] font-bold text-white" aria-hidden="true">
                    {m.n}
                  </span>
                  <span>
                    <span className="sr-only">Marker {m.n}: </span>
                    {m.label}
                  </span>
                </li>
              ))}
              <li className="pt-2 text-xs text-gray-500">Demo data – fictional people.</li>
            </ol>
          </div>
        </div>
      </dialog>
    </>
  );
}
