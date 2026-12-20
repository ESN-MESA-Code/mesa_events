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

const SR_STATE: Record<StepState, string> = { done: "done", todo: "to do", later: "later", others: "the OC's", optional: "optional" };

const Selected = createContext<{ selected: string; select: (id: string) => void }>({ selected: "", select: () => {} });

/**
 * The hand-in's steps as one bar (round 2026-12-20): an icon, a short name and
 * a mark per step (✓ done, amber dot to do); choosing one shows that step
 * below. It replaced a count, a progress bar and a progress card that all said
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

  return (
    <Selected.Provider value={{ selected, select: setSelected }}>
      <section id="hand-in-status" aria-label="Hand-in" className="scroll-mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <nav aria-label="Hand-in steps" className="border-b border-gray-100 p-2" data-testid="handin-steps">
          <ol className="flex flex-wrap gap-1">
            {steps.map((s) => {
              const on = s.id === selected;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(s.id)}
                    aria-current={on ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                      on ? "bg-esn text-white" : s.state === "done" ? "text-gray-500 hover:bg-gray-100" : "text-gray-700 hover:bg-gray-100"
                    )}
                    data-testid={`handin-tab-${s.id}`}
                    data-state={s.state}
                  >
                    <span className={cn("[&>svg]:h-4 [&>svg]:w-4", on ? "text-white" : "text-gray-400")} aria-hidden="true">
                      {s.icon}
                    </span>
                    {s.short}
                    {s.state === "done" ? (
                      <span className={cn("flex h-4 w-4 items-center justify-center rounded-full", on ? "bg-white/25" : "bg-emerald-500 text-white")} aria-hidden="true">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    ) : s.state === "todo" ? (
                      <span className={cn("h-2 w-2 rounded-full", on ? "bg-white" : "bg-amber-400")} aria-hidden="true" />
                    ) : null}
                    <span className="sr-only">({SR_STATE[s.state]})</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        {children}
      </section>
    </Selected.Provider>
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
