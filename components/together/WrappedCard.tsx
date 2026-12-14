"use client";

// Semester Wrapped (spec "Semester Wrapped"): a story on phones – tap the
// right side (or →) for the next page, the left side (or ←) for the one
// before, pages move on by themselves after 4.5 s – ending on the card; on
// wider screens the 390 × 700 card with each stat revealed in turn and a
// "Play as story" button. Share as image opens a dialog ("Names are shown as
// each member has chosen right now."), then shares the server-rendered PNG
// (/wrapped/image) with the Web Share API on phones or downloads it.
// Keep private publishes nothing. Reduced motion: no auto-advance, no
// reveal animation.
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Heart, Lock, Play, Share2, X } from "lucide-react";
import { familyStyle } from "@/lib/appreciation/colors";
import type { WrappedData } from "@/lib/together/load";
import { notesLine, storyPages, wrappedKicker, wrappedTitle } from "@/lib/together/wrapped";
import { useFeedback } from "@/components/Feedback";
import { useReducedMotion } from "@/components/together/useReducedMotion";
import css from "@/components/together/together.module.css";
import { cn } from "@/lib/utils";

type Open = Extract<WrappedData, { available: true }>;
const PAGE_MS = 4500;

function Decor() {
  return (
    <>
      <div aria-hidden className="absolute -right-[60px] -top-[60px] size-[200px] rounded-full bg-[#EC008C]" />
      <div aria-hidden className="absolute right-[50px] top-[100px] size-[60px] rotate-[14deg] rounded-[14px] bg-[#F47B20]" />
    </>
  );
}

function Summary({ w, reveal }: { w: Open; reveal: boolean }) {
  const r = (i: number) => (reveal ? { className: css.fadeUp, style: { animationDelay: `${200 + i * 260}ms` } } : {});
  return (
    <>
      <div className="relative text-[13px] font-bold uppercase tracking-[.1em]">{wrappedKicker(w.semester.label)}</div>
      <h1 className="relative max-w-[240px] text-[40px] font-bold leading-[1.05]">{wrappedTitle(w.first_name)}</h1>
      <div {...r(0)}>
        <div className="relative flex flex-col gap-3.5 rounded-[20px] bg-white p-[18px]">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <div className="text-[34px] font-bold">{w.events_count}</div>
              <div className="text-[13px] text-[#5E5A72]">{w.events_count === 1 ? "event you helped make" : "events you helped make"}</div>
            </div>
            <div>
              <div className="text-[34px] font-bold">{w.people_worked_with}</div>
              <div className="text-[13px] text-[#5E5A72]">{w.people_worked_with === 1 ? "person you worked with" : "people you worked with"}</div>
            </div>
          </div>
          {w.first_time_oc && (
            <>
              <div className="h-px bg-[#ECE8F1]" />
              <div className="flex flex-col gap-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">Your first time as OC</div>
                <div className="text-xl font-bold">{w.first_time_oc.title}</div>
              </div>
            </>
          )}
          {w.events.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">Your patches</div>
              <ul className="flex gap-1.5" aria-label={w.events.map((e) => e.title).join(", ")}>
                {w.events.slice(0, 12).map((e, i) => (
                  <li
                    key={`${e.id}-${e.role}`}
                    title={e.title}
                    className={cn("h-[34px] flex-1 rounded-lg", reveal && css.pop)}
                    style={{ background: familyStyle(e.family).color, animationDelay: reveal ? `${700 + i * 90}ms` : undefined }}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <div {...r(1)}>
        <div className="relative flex items-center gap-3 rounded-[20px] bg-[#1D1B3A] px-[18px] py-4 text-white">
          <Heart className="size-7 shrink-0 text-[#EC008C]" fill="currentColor" aria-hidden />
          <p className="text-[15px] leading-snug">{notesLine(w.notes_received, w.notes_from_participants)}</p>
        </div>
      </div>
    </>
  );
}

export function WrappedCard({ w }: { w: Open }) {
  const reduced = useReducedMotion();
  const { toast } = useFeedback();
  const pages = storyPages(w);
  // -1: the summary card; 0…n-1: story pages.
  const [page, setPage] = useState(-1);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const imageUrl = `/wrapped/image?semester=${w.semester.id}`;

  // Phones start with the story (once). Browser-only checks, after hydration.
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches && !started) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- needs the viewport, known only in the browser.
      setStarted(true);
      setPage(0);
    }
    const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
    setCanShareFiles(typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }) && window.matchMedia("(pointer: coarse)").matches);
  }, [started]);

  const next = useCallback(() => setPage((p) => (p < 0 ? p : p + 1 >= pages.length ? -1 : p + 1)), [pages.length]);
  const prev = useCallback(() => setPage((p) => (p <= 0 ? p : p - 1)), []);

  useEffect(() => {
    if (page < 0 || reduced) return;
    const t = setTimeout(next, PAGE_MS);
    return () => clearTimeout(t);
  }, [page, reduced, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (page < 0 || dialog.current?.open) return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") prev();
      else if (e.key === "Escape") setPage(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page, next, prev]);

  async function shareImage() {
    setBusy(true);
    try {
      const res = await fetch(imageUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const file = new File([blob], `semester-wrapped-${w.semester.id}.png`, { type: "image/png" });
      if (canShareFiles && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: wrappedTitle(w.first_name) }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast("Image downloaded.");
      }
      dialog.current?.close();
    } catch {
      toast("Could not make the image. Please try again.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const storyPage = page >= 0 ? pages[page] : null;
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        className="relative flex h-[calc(100dvh-9rem)] max-h-[700px] min-h-[560px] w-full max-w-[390px] flex-col gap-[18px] overflow-hidden rounded-[28px] bg-[#00AEEF] px-6 py-7 text-[#1D1B3A] shadow-xl sm:h-[700px]"
        data-testid="wrapped-card"
      >
        <Decor />
        {storyPage ? (
          <>
            <div className="relative flex gap-1" aria-hidden>
              {pages.map((p, i) => (
                <span key={p.key} className="h-1 flex-1 overflow-hidden rounded-full bg-[#1D1B3A]/20">
                  {i < page && <span className="block h-full bg-[#1D1B3A]" />}
                  {i === page && <span key={page} className={cn("block h-full bg-[#1D1B3A]", reduced ? "" : css.progress)} style={{ "--pd": `${PAGE_MS}ms` } as React.CSSProperties} />}
                </span>
              ))}
            </div>
            <div key={storyPage.key} className={cn("relative mt-auto mb-auto flex flex-col gap-3", css.fadeUp)} role="status">
              <p className="text-sm font-bold uppercase tracking-[.1em]">{storyPage.kicker}</p>
              <p className={cn("font-bold leading-none", storyPage.big.length > 6 ? "text-[44px] leading-tight" : "text-[120px]")}>{storyPage.big}</p>
              <p className="text-xl font-semibold">{storyPage.text}</p>
            </div>
            <button type="button" aria-label="Previous" onClick={prev} className="absolute inset-y-0 left-0 w-1/3" />
            <button type="button" aria-label="Next" onClick={next} className="absolute inset-y-0 right-0 w-2/3" />
            <button type="button" onClick={() => setPage(-1)} className="relative z-10 self-center rounded-full bg-[#1D1B3A]/10 px-4 py-2 text-sm font-semibold">
              Skip to my card
            </button>
          </>
        ) : (
          <>
            <Summary w={w} reveal={!reduced} />
            <div className="relative mt-auto flex gap-2.5">
              <button
                type="button"
                onClick={() => dialog.current?.showModal()}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#1D1B3A] text-[15px] font-semibold text-white"
                data-testid="wrapped-share"
              >
                <Share2 className="size-4" aria-hidden />
                Share as image
              </button>
              <button
                type="button"
                onClick={() => toast("Kept private. Only you can see your Wrapped.")}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-white text-[15px] font-semibold text-[#1D1B3A]"
              >
                <Lock className="size-4" aria-hidden />
                Keep private
              </button>
            </div>
          </>
        )}
      </div>
      {page < 0 && (
        <button type="button" onClick={() => setPage(0)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-esn hover:underline">
          <Play className="size-4" aria-hidden />
          Play as story
        </button>
      )}

      <dialog ref={dialog} className="m-auto w-[min(92vw,420px)] rounded-3xl p-0 text-[#1D1B3A] backdrop:bg-black/60" aria-labelledby="wrapped-share-title">
        <div className="flex flex-col gap-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="wrapped-share-title" className="text-xl font-bold">
              Share your Wrapped
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="flex size-10 items-center justify-center rounded-full bg-[#F1EEF6]">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- the generated PNG, same origin */}
          <img src={imageUrl} alt="Your Semester Wrapped as an image for stories" className="mx-auto h-72 rounded-2xl shadow-md" loading="lazy" />
          <p className="rounded-xl bg-[#FFF1E3] px-3 py-2 text-sm">Names are shown as each member has chosen right now.</p>
          <p className="text-sm text-[#5E5A72]">Nothing is posted for you. You decide where the image goes.</p>
          <button type="button" onClick={shareImage} disabled={busy} className="flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-[#1D1B3A] font-semibold text-white disabled:opacity-60" data-testid="wrapped-share-go">
            {canShareFiles ? <Share2 className="size-4" aria-hidden /> : <Download className="size-4" aria-hidden />}
            {canShareFiles ? "Share image" : "Download image"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
