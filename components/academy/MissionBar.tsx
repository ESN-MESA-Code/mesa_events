"use client";

// The guide: a small card floating at the bottom of the window that takes a
// member through a part of an Academy mission, in MESA itself and on the
// mission's own page. One step at a time: something to look at with a question
// about it, then the part's own question. "Show me" highlights the spot. This is
// the only place where missions are done; their pages explain.
//
// It reads only the browser's Academy state (lib/academy/store.ts, which holds
// a copy of the part's steps): no mission texts, no server. With nothing
// started it renders nothing. It folds to a small pill, and stays folded from
// page to page.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, Crosshair, Sparkles, X } from "lucide-react";
import { EMPTY, read, subscribe, write, type Doing, type Step } from "@/lib/academy/store";

/** The first visible element for a selector on this page, if any. */
function findSpot(selector?: string): HTMLElement | null {
  if (!selector) return null;
  try {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) if (el.getClientRects().length && !el.closest("[data-mission-bar]")) return el;
  } catch {
    // Not a valid selector: no highlight.
  }
  return null;
}

/** A ring around the highlighted element for a few seconds, following it while the page scrolls. */
function Spotlight({ el, onDone }: { el: HTMLElement; onDone: () => void }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    const update = () => setRect(el.getBoundingClientRect());
    const first = setTimeout(update, 350);
    const end = setTimeout(onDone, 4000);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      clearTimeout(first);
      clearTimeout(end);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [el, onDone]);
  if (!rect) return null;
  // On the page itself, under the guide: the card's backdrop blur would make "fixed" relative to the card.
  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[19] animate-pulse rounded-xl ring-4 ring-[#F39A3C] ring-offset-2 motion-reduce:animate-none"
      style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
      data-testid="mission-spotlight"
    />,
    document.body,
  );
}

const primary = "inline-flex items-center gap-1.5 rounded-lg bg-esn px-3 py-1.5 text-sm font-semibold text-white hover:bg-esn/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50";
const quiet = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-esn hover:bg-esn/[0.06] focus-visible:outline-2 focus-visible:outline-ring";
const icon = "shrink-0 rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-ring";

/** One step: what to look at, its question with feedback, then Next. Keyed by the step, so its answers reset with it. */
function StepCard({ step, last, onSolved, onNext, pathname, back }: { step: Step; last: boolean; onSolved: () => void; onNext: () => void; pathname: string; back: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [spot, setSpot] = useState<HTMLElement | null>(null);
  const [canSpot, setCanSpot] = useState(false);
  const ask = step.ask;
  const clearSpot = useCallback(() => setSpot(null), []);
  const inAcademy = pathname.startsWith("/academy");

  // "Take me there" until the page was reached; an event opened from the Calendar isn't a wrong turn.
  const [arrived, setArrived] = useState(false);
  if (!arrived && step.href === pathname) setArrived(true);
  const offPage = !!step.href && step.href !== pathname && (!arrived || inAcademy);

  // Whether "Show me" has something to show on this page (after it has rendered).
  useEffect(() => {
    const t = setTimeout(() => setCanSpot(!!findSpot(step.spot)), 300);
    return () => clearTimeout(t);
  }, [step.spot, pathname]);

  const number = Number(typed.trim().replace(",", ".") || NaN);
  const right = (n: number) => ask.kind === "number" && Math.abs(n - ask.answer) < 0.005;
  let feedback: { ok: boolean; text: string } | null = null;
  if (ask.kind === "choice" && picked !== null) feedback = { ok: !!ask.choices[picked].correct, text: ask.choices[picked].feedback };
  if (ask.kind === "number" && checked) feedback = right(number) ? { ok: true, text: ask.right } : { ok: false, text: ask.hint };
  const solved = !!feedback?.ok;

  return (
    <div className="space-y-2">
      {step.text && (
        <p className="text-[15px] font-medium leading-snug text-gray-900" data-testid="mission-bar-task">
          {step.text}
        </p>
      )}
      {!solved && (canSpot || offPage) && (
        <div className="-ml-3 flex flex-wrap gap-1">
          {canSpot && (
            <button type="button" className={quiet} onClick={() => setSpot(findSpot(step.spot))} data-testid="mission-bar-show">
              <Crosshair className="h-4 w-4" aria-hidden="true" /> Show me
            </button>
          )}
          {offPage && (
            <Link href={step.href!} className={quiet} data-testid="mission-bar-go">
              Take me there <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
      {spot && <Spotlight el={spot} onDone={clearSpot} />}

      <fieldset className="space-y-1.5" disabled={solved}>
        <legend className={step.text ? "mb-1.5 text-sm font-semibold text-esn" : "mb-1.5 text-[15px] font-semibold leading-snug text-gray-900"} data-testid="mission-bar-question">
          {ask.question}
        </legend>
        {ask.kind === "choice" ? (
          ask.choices.map((c, i) => (
            <button
              key={c.text}
              type="button"
              onClick={() => {
                setPicked(i);
                if (c.correct) onSolved();
              }}
              aria-pressed={picked === i}
              className={`block w-full rounded-lg border px-3 py-2 text-left text-sm leading-snug transition-colors ${
                picked === i ? (c.correct ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-[#F39A3C] bg-warning-soft text-gray-900") : "border-gray-200 bg-white text-gray-800 hover:border-esn/40"
              }`}
              data-testid="mission-bar-choice"
            >
              {c.text}
            </button>
          ))
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (Number.isNaN(number)) return;
              setChecked(true);
              if (right(number)) onSolved();
            }}
          >
            <span className="self-center text-sm text-gray-600">{ask.unit}</span>
            <input
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setChecked(false);
              }}
              inputMode="decimal"
              placeholder="0.00"
              aria-label={ask.question}
              className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              data-testid="mission-bar-input"
            />
            <button type="submit" className={primary} disabled={Number.isNaN(number)} data-testid="mission-bar-check">
              Check
            </button>
          </form>
        )}
      </fieldset>

      <div aria-live="polite">
        {feedback && (
          <p className={`rounded-lg px-3 py-2 text-sm leading-snug ${feedback.ok ? "bg-emerald-50 text-emerald-900" : "bg-warning-soft text-gray-900"}`} data-testid="mission-bar-feedback">
            {!feedback.ok && <strong className="font-semibold">Not quite. </strong>}
            {feedback.text}
            {!feedback.ok && !inAcademy && (
              <Link href={back} className="mt-1 flex items-center gap-1 font-semibold text-esn hover:underline" data-testid="mission-bar-learn">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Read it in the mission
              </Link>
            )}
          </p>
        )}
      </div>

      {(solved || !inAcademy) && (
        <div className="flex items-center justify-between gap-3">
          {inAcademy ? (
            <span />
          ) : (
            <Link href={back} className="text-sm font-medium text-gray-600 hover:text-gray-900 hover:underline" data-testid="mission-bar-back">
              Back to the mission
            </Link>
          )}
          {solved && (
            <button type="button" className={primary} onClick={onNext} data-testid="mission-bar-next">
              {last ? "Finish" : "Next"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * How far to lift the guide: the height of a page's own bottom bar (marked
 * data-page-bottom-bar – the volunteer form's count, "Thank someone" on a
 * phone, …) while one is visible near the bottom of the window, so neither
 * covers the other.
 */
function usePageBarLift(pathname: string) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      let h = 0;
      // Where the guide sits without a lift: above the phone tab bar (4.5rem), or 1rem from the bottom on a laptop.
      const base = window.matchMedia("(min-width: 1024px)").matches ? 16 : 72;
      for (const el of document.querySelectorAll<HTMLElement>("[data-page-bottom-bar]")) {
        const r = el.getBoundingClientRect();
        if (!r.height || getComputedStyle(el).visibility === "hidden") continue;
        if (r.bottom > window.innerHeight - 160 && r.top < window.innerHeight) h = Math.max(h, window.innerHeight - r.top - base + 8);
      }
      setLift(Math.max(0, Math.round(h)));
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const t = setTimeout(measure, 300);
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, [pathname]);
  return lift;
}

/** The steps: done, current, still to do – in words for screen readers. */
function Dots({ total, at }: { total: number; at: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1" role="img" aria-label={at >= total ? "All steps done" : `Step ${at + 1} of ${total}`} data-testid="mission-bar-dots">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${i < at ? "w-3 bg-emerald-500" : i === at ? "w-5 bg-esn" : "w-3 bg-gray-200"}`} />
      ))}
    </span>
  );
}

export function MissionBar() {
  const pathname = usePathname();
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  const lift = usePageBarLift(pathname);
  const doing = state.doing;
  // In the Academy only on the mission it belongs to.
  if (!doing || (pathname.startsWith("/academy") && pathname !== `/academy/${doing.mission}`)) return null;

  const total = doing.steps.length;
  const step = doing.steps.at(doing.at);
  const back = `/academy/${doing.mission}#${doing.part}`;
  const patch = (p: Partial<Doing>) => {
    const cur = read();
    if (cur.doing) write({ ...cur, doing: { ...cur.doing, ...p } });
  };
  const solved = (id: string) => {
    const cur = read();
    if (!cur.done.includes(id)) write({ ...cur, done: [...cur.done, id] });
  };
  const close = () => write({ ...read(), doing: undefined });

  if (doing.minimised)
    return (
      <>
        <div aria-hidden="true" className="h-16 print:hidden" />
        <button
          type="button"
          onClick={() => patch({ minimised: false })}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-20 inline-flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-esn/20 bg-white/95 py-2 pl-3 pr-3.5 text-sm font-semibold text-esn shadow-xl backdrop-blur focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:bottom-4 print:hidden"
          style={lift ? { transform: `translateY(-${lift}px)` } : undefined}
          data-mission-bar
          data-testid="mission-bar-pill"
          aria-label={`Open the mission guide: Mission ${doing.number}, ${doing.title}`}
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Mission {doing.number} · {step ? `${total - doing.at} left` : "done"}
          </span>
          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </>
    );

  return (
    <>
      {/* Room for the card, so it never covers the end of a page. */}
      <div aria-hidden="true" className="h-72 print:hidden" />
      <section
        aria-label={`MESA Academy: Mission ${doing.number}`}
        tabIndex={-1}
        className="academy-rise fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-h-[55vh] max-w-xl overflow-y-auto rounded-2xl border border-esn/20 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur focus:outline-none sm:max-h-[60vh] lg:bottom-4 print:hidden"
        style={lift ? { marginBottom: lift, maxHeight: `calc(55vh - ${lift}px)` } : undefined}
        data-mission-bar
        data-testid="mission-bar"
      >
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-esn">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            Mission {doing.number} · {doing.title}
          </span>
          <span className="ml-auto" />
          <Dots total={total} at={doing.at} />
          <button type="button" onClick={() => patch({ minimised: true })} className={icon} aria-label="Fold the guide" data-testid="mission-bar-minimise">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={close} className={`-ml-1 -mr-1.5 ${icon}`} aria-label="Close the guide">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {step ? (
          <StepCard key={step.id} step={step} last={doing.at === total - 1} pathname={pathname} back={back} onSolved={() => solved(step.id)} onNext={() => patch({ at: doing.at + 1 })} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3" data-testid="mission-bar-end">
            <p className="text-[15px] font-semibold text-gray-900">{doing.next ? "Part done. Well done!" : "That was the last part."}</p>
            <EndLink mission={doing.mission} hash={doing.next?.id ?? "end"} here={pathname.startsWith("/academy")} onClick={close}>
              {doing.next ? `Next: ${doing.next.title}` : "Finish the mission"}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </EndLink>
          </div>
        )}
      </section>
    </>
  );
}

/** On to the next part. On the mission's own page a plain link: the browser then says that the part changed (hashchange), and it unfolds. */
function EndLink({ mission, hash, here, onClick, children }: { mission: string; hash: string; here: boolean; onClick: () => void; children: React.ReactNode }) {
  const props = { onClick, className: `${primary} text-left`, "data-testid": "mission-bar-continue", children };
  return here ? <a href={`#${hash}`} {...props} /> : <Link href={`/academy/${mission}#${hash}`} {...props} />;
}
