"use client";

// The mission guide: while a member works through a part of an Academy
// mission in MESA itself, a small card at the bottom of every app page walks
// them through it – what the part is for, then each task: a question to
// answer (choices with feedback, a number it checks, or their own words
// compared with what to look for), "Show me" to highlight the spot on the
// page, a tip once done, and what happens next at the end. No switching back
// to the Academy for every tick.
//
// Reads only the browser's Academy state (lib/academy/store.ts, which holds a
// copy of the part's tasks and questions) – never the mission texts or the
// server. With nothing started it renders nothing; it is hidden on the
// Academy's own pages, which show the tasks themselves.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, Crosshair, ShieldCheck, Sparkles, X } from "lucide-react";
import { EMPTY, read, subscribe, write, type Doing } from "@/lib/academy/store";

type Task = Doing["tasks"][number];

/** **bold** in the missions' texts, nothing else. */
function Bold({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((part, i) =>
        i % 2 ? (
          <strong key={i} className="font-semibold text-gray-900">
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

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
    el.scrollIntoView({ block: "center", behavior: "smooth" });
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
  // On the page itself: the card's backdrop blur would make "fixed" relative to the card.
  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[25] animate-pulse rounded-xl ring-4 ring-[#F39A3C] ring-offset-2"
      style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }}
      data-testid="mission-spotlight"
    />,
    document.body,
  );
}

const primary = "inline-flex items-center gap-1.5 rounded-lg bg-esn px-3 py-1.5 text-sm font-semibold text-white hover:bg-esn/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50";
const quiet = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold text-esn hover:bg-esn/[0.06] focus-visible:outline-2 focus-visible:outline-ring";

/** One task: its question (or a plain Done), then its tip, then Next. Keyed by the task, so its answers reset with it. */
function Step({ task, onDone, pathname }: { task: Task; onDone: () => void; pathname: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [spot, setSpot] = useState<HTMLElement | null>(null);
  const [canSpot, setCanSpot] = useState(false);
  const ask = task.ask;
  const clearSpot = useCallback(() => setSpot(null), []);

  // Whether "Show me" has something to show on this page (after it has rendered).
  useEffect(() => {
    const t = setTimeout(() => setCanSpot(!!findSpot(task.spot)), 300);
    return () => clearTimeout(t);
  }, [task.spot, pathname]);

  let solved = false;
  let feedback: { ok: boolean; text: string } | null = null;
  if (ask?.kind === "choice" && picked !== null) {
    const c = ask.choices[picked];
    solved = !!c.correct;
    feedback = { ok: solved, text: c.feedback };
  } else if (ask?.kind === "number" && checked) {
    const n = Number(typed.replace(",", ".").replace(/[^\d.-]/g, ""));
    solved = Number.isFinite(n) && Math.abs(n - ask.answer) < 0.005;
    feedback = { ok: solved, text: solved ? ask.right : `Not quite. ${ask.hint}` };
  } else if (ask?.kind === "text" && checked) {
    solved = true;
    feedback = { ok: true, text: ask.reveal };
  } else if (!ask && checked) {
    solved = true;
  }
  const tell = solved ? task.tell : undefined;
  const offPage = task.href && task.href.split("#")[0] !== pathname;

  return (
    <div className="space-y-2">
      <p className="text-[15px] font-medium leading-snug text-gray-900" data-testid="mission-bar-task">
        {task.text}
      </p>
      {(canSpot || offPage) && (
        <div className="flex flex-wrap gap-1">
          {canSpot && (
            <button type="button" className={quiet} onClick={() => setSpot(findSpot(task.spot))} data-testid="mission-bar-show">
              <Crosshair className="h-4 w-4" aria-hidden="true" /> Show me
            </button>
          )}
          {offPage && (
            <Link href={task.href!} className={quiet}>
              Take me there <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
      {spot && <Spotlight el={spot} onDone={clearSpot} />}

      {ask && (
        <fieldset className="space-y-1.5" disabled={solved}>
          <legend className="mb-1 text-sm font-semibold text-esn">{ask.question}</legend>
          {ask.kind === "choice" &&
            ask.choices.map((c, i) => (
              <button
                key={c.text}
                type="button"
                onClick={() => setPicked(i)}
                aria-pressed={picked === i}
                className={`block w-full rounded-lg border px-3 py-1.5 text-left text-sm leading-snug transition-colors ${
                  picked === i ? (c.correct ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-[#F39A3C] bg-warning-soft text-gray-900") : "border-gray-200 bg-white text-gray-800 hover:border-esn/40"
                }`}
                data-testid="mission-bar-choice"
              >
                {c.text}
              </button>
            ))}
          {ask.kind !== "choice" && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) setChecked(true);
              }}
            >
              {ask.kind === "number" && <span className="self-center text-sm text-gray-600">{ask.unit}</span>}
              <input
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (ask.kind === "number") setChecked(false);
                }}
                inputMode={ask.kind === "number" ? "decimal" : "text"}
                placeholder={ask.kind === "text" ? (ask.placeholder ?? "Your answer") : "0.00"}
                aria-label={ask.question}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                data-testid="mission-bar-input"
              />
              <button type="submit" className={primary} disabled={!typed.trim()} data-testid="mission-bar-check">
                Check
              </button>
            </form>
          )}
        </fieldset>
      )}

      <div aria-live="polite">
        {feedback && (
          <p className={`rounded-lg px-3 py-2 text-sm leading-snug ${feedback.ok ? "bg-emerald-50 text-emerald-900" : "bg-warning-soft text-gray-900"}`} data-testid="mission-bar-feedback">
            {ask?.kind === "text" && <span className="font-semibold">Compare: </span>}
            {feedback.text}
          </p>
        )}
        {tell && (
          <p className="mt-1.5 rounded-lg bg-esn/[0.05] px-3 py-2 text-sm leading-snug text-gray-800" data-testid="mission-bar-tell">
            <span className="font-semibold text-esn">Good to know: </span>
            {tell}
          </p>
        )}
      </div>

      <div className="flex justify-end">
        {!ask && !checked && (
          <button type="button" className={primary} onClick={() => (task.tell ? setChecked(true) : onDone())} data-testid="mission-bar-done">
            <Check className="h-4 w-4" aria-hidden="true" /> Done
          </button>
        )}
        {solved && (
          <button type="button" className={primary} onClick={onDone} data-testid="mission-bar-next">
            Next <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function MissionBar() {
  const pathname = usePathname();
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  const doing = state.doing;
  if (!doing || pathname.startsWith("/academy")) return null;

  const done = new Set(state.done);
  const idOf = (t: { id: string }) => `${doing.mission}:${doing.workflow}:${t.id}`;
  const index = doing.tasks.findIndex((t) => !done.has(idOf(t)));
  const task = index >= 0 ? doing.tasks[index] : null;
  const back = `/academy/${doing.mission}#${doing.workflow}`;
  const showIntro = !!doing.intro && !doing.introSeen && index === 0;

  const tick = (t: Task) => {
    const cur = read();
    write({ ...cur, done: cur.done.includes(idOf(t)) ? cur.done : [...cur.done, idOf(t)] });
  };
  const patch = (p: Partial<Doing>) => {
    const cur = read();
    if (cur.doing) write({ ...cur, doing: { ...cur.doing, ...p } });
  };
  const close = () => write({ ...read(), doing: undefined });

  return (
    <>
      {/* Room for the card, so it never covers the end of a page. */}
      <div aria-hidden="true" className="h-56" />
      <section
        aria-label={`MESA Academy: Mission ${doing.number}`}
        className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-h-[60vh] max-w-xl overflow-y-auto rounded-2xl border border-esn/20 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur lg:bottom-4"
        data-mission-bar
        data-testid="mission-bar"
      >
        <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-esn">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">
            Mission {doing.number} · {doing.part}
          </span>
          <span className="ml-auto shrink-0 tabular-nums text-gray-500" data-testid="mission-bar-count">
            {showIntro ? "Start" : task ? `${index + 1} of ${doing.tasks.length}` : "Done"}
          </span>
          <button type="button" onClick={close} className="-mr-1 shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close the mission bar">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {showIntro ? (
          <div className="space-y-2" data-testid="mission-bar-intro">
            <p className="text-[15px] leading-snug text-gray-800">
              <Bold text={doing.intro!} />
            </p>
            <p className="text-sm text-gray-600">
              {`${doing.tasks.length} ${doing.tasks.length === 1 ? "task" : "tasks"} – I'll ask as we go, and show you where things are.`}
            </p>
            <div className="flex justify-end">
              <button type="button" className={primary} onClick={() => patch({ introSeen: true })} data-testid="mission-bar-start">
                {"Let's go"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : task ? (
          <>
            <Step key={task.id} task={task} pathname={pathname} onDone={() => tick(task)} />
            {doing.safety && (
              <p className="mt-2 flex gap-1.5 text-xs text-gray-600">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-esn" aria-hidden="true" />
                <span>
                  <Bold text={doing.safety} />
                </span>
              </p>
            )}
            <p className="mt-2 text-right">
              <Link href={back} className="text-sm font-medium text-gray-600 hover:text-gray-900 hover:underline" data-testid="mission-bar-back">
                Back to the mission
              </Link>
            </p>
          </>
        ) : (
          <div className="space-y-2" data-testid="mission-bar-end">
            <p className="text-[15px] font-semibold text-gray-900">Part done ✓</p>
            {doing.outro && (
              <p className="text-sm leading-snug text-gray-700">
                <span className="font-semibold text-esn">What happens next: </span>
                <Bold text={doing.outro} />
              </p>
            )}
            <div className="flex justify-end">
              <Link href={back} onClick={close} className={primary} data-testid="mission-bar-back">
                Continue the mission <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
