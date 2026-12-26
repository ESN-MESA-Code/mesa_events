"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepState = "done" | "todo" | "later" | "others" | "optional";

/** The steps of the hand-in for the bar: an id, a short name, its icon, where it stands. */
export interface StepTab {
  id: string;
  short: string;
  icon: React.ReactNode;
  state: StepState;
}

const Selected = createContext<{ selected: string; select: (id: string) => void }>({ selected: "", select: () => {} });

/**
 * The hand-in's steps as one bar (round 2026-12-20), since the product
 * redesign (2026-12-20, later) tiles under a progress bar: an icon, a short
 * name and the state in words per step; choosing one shows that step below. It replaced a count, a progress bar and a progress card that all said
 * the same. A link into a step (#event-report, #your-receipts, #register-receipt)
 * selects the step that holds it and unfolds what is folded around it.
 */
export function HandInSteps({ steps, initial, children }: { steps: StepTab[]; initial: string; children: React.ReactNode }) {
  const [selected, setSelected] = useState(initial);

  useEffect(() => {
    const reveal = (hash: string) => {
      const el = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
      const panel = el?.closest<HTMLElement>("[data-step]");
      if (!el || !panel) return;
      setSelected(panel.dataset.step!);
      // After the panel is shown: unfold and scroll to the target.
      window.setTimeout(() => {
        for (let node: HTMLElement | null = el; node; node = node.parentElement) if (node instanceof HTMLDetailsElement) node.open = true;
        el.scrollIntoView({ block: "start" });
      }, 0);
    };
    reveal(window.location.hash);
    const onHash = () => reveal(window.location.hash);
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']");
      if (a instanceof HTMLAnchorElement && a.pathname === window.location.pathname && a.hash) window.setTimeout(() => reveal(a.hash), 0);
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // Progress over the steps that count (optional ones are extra).
  const counted = steps.filter((st) => st.state !== "optional");
  const done = counted.filter((st) => st.state === "done").length;
  const pct = counted.length ? Math.round((done / counted.length) * 100) : 0;

  return (
    <Selected.Provider value={{ selected, select: setSelected }}>
      <section id="hand-in-status" aria-label="Hand-in" className="scroll-mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card">
        {/* Progress, then the steps as tiles (product redesign 2026-12-20): each shows its icon, name and state in words, the chosen one outlined. */}
        <div className="border-b border-gray-100 px-5 pb-4 pt-5 sm:px-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-lg font-bold tracking-tight text-gray-900">Hand-in</h2>
            <p className="text-sm text-gray-500" data-testid="handin-progress">
              {done === counted.length ? "Everything is handed in" : `${done} of ${counted.length} steps done`}
            </p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Hand-in progress">
            <div className={cn("h-full rounded-full transition-[width] duration-500", done === counted.length ? "bg-emerald-500" : "bg-esn")} style={{ width: `${pct}%` }} />
          </div>
          <nav aria-label="Hand-in steps" className="relative -mx-1 mt-4 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="handin-steps">
            <ol className="flex gap-2 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
              {steps.map((st) => {
                const on = st.id === selected;
                return (
                  <li key={st.id} className="min-w-[8.5rem] sm:min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelected(st.id)}
                      aria-current={on ? "step" : undefined}
                      className={cn(
                        "flex h-full w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-[background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        on ? "border-esn/40 bg-esn/[0.04] shadow-[0_0_0_3px_rgb(48_55_131/0.08)]" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                      )}
                      data-testid={`handin-tab-${st.id}`}
                      data-state={st.state}
                    >
                      <StateIcon state={st.state} icon={st.icon} />
                      <span className="min-w-0">
                        <span className={cn("block truncate text-sm font-semibold", on ? "text-esn" : "text-gray-900")}>{st.short}</span>
                        <span className={cn("block truncate text-xs", STATE_TONE[st.state])}>{STATE_LABEL[st.state]}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
        {children}
      </section>
    </Selected.Provider>
  );
}

const STATE_LABEL: Record<StepState, string> = { done: "Done", todo: "To do", later: "Later", others: "The OC's", optional: "Optional" };
const STATE_TONE: Record<StepState, string> = { done: "text-emerald-700", todo: "font-medium text-amber-700", later: "text-gray-500", others: "text-gray-500", optional: "text-gray-500" };

/** A step's mark: a green tick when done, its icon on amber when to do, else its icon on grey. */
function StateIcon({ state, icon }: { state: StepState; icon: React.ReactNode }) {
  if (state === "done")
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden="true">
        <Check className="h-4 w-4" strokeWidth={3} />
      </span>
    );
  return (
    <span
      className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full [&>svg]:h-4 [&>svg]:w-4", state === "todo" ? "bg-warning-soft text-amber-700 ring-1 ring-amber-300" : "bg-gray-100 text-gray-500")}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}

/** One step's content: shown while it is chosen in the bar (kept in the page, so links into it work). */
export function StepPanel({ id, testId, state, children }: { id: string; testId?: string; state: StepState; children: React.ReactNode }) {
  const { selected } = useContext(Selected);
  return (
    <div id={id} data-step={id} data-testid={testId} data-state={state} hidden={selected !== id} className="scroll-mt-4">
      {children}
    </div>
  );
}
