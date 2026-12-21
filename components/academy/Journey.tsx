"use client";

// "Your first 30 days" (lib/academy/first30.ts): optional steps from the
// first login to the first idea, ticked in this browser. A step tied to a
// mission ticks itself once its badge is earned.
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { FIRST_30, first30Key, type JourneyStep } from "@/lib/academy/first30";
import { MISSIONS } from "@/lib/academy/missions";
import { overall, useAcademyProgress } from "@/lib/academy/progress";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./client";

export function First30() {
  const { state, has, set } = useAcademyProgress();
  const o = overall(state);
  const earned = new Set(o.per.filter((p) => p.complete).map((p) => p.mission.id));
  const isDone = (s: JourneyStep) => (s.mission ? earned.has(s.mission) : has(first30Key(s.id)));
  const all = FIRST_30.flatMap((st) => st.steps);
  const doneCount = all.filter(isDone).length;
  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <p className="text-sm text-gray-700">
          {doneCount} of {all.length} steps
        </p>
        <ProgressBar value={Math.round((doneCount / all.length) * 100)} label={`First 30 days: ${doneCount} of ${all.length} steps`} className="mt-1.5" />
      </div>
      <ol className="relative space-y-5 before:absolute before:bottom-4 before:left-[1.1rem] before:top-4 before:w-0.5 before:bg-gray-200">
        {FIRST_30.map((stage) => {
          const stageDone = stage.steps.every(isDone);
          return (
            <li key={stage.id} className="relative flex gap-4" data-testid={`journey-${stage.id}`}>
              <span
                className={cn("relative z-10 mt-4 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-[var(--background)]", stageDone ? "bg-emerald-600 text-white" : "bg-esn text-white")}
                aria-hidden="true"
              >
                {stageDone ? <Check className="h-4.5 w-4.5" /> : stage.when.replace("Week ", "W").replace("Day ", "D")}
              </span>
              <section aria-labelledby={`${stage.id}-title`} className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:p-5">
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">{stage.when}</p>
                <h2 id={`${stage.id}-title`} className="mt-0.5 text-lg font-bold text-gray-900">
                  {stage.title}
                  {stageDone && <span className="sr-only"> (done)</span>}
                </h2>
                <p className="text-sm text-gray-600">{stage.goal}</p>
                <ul className="mt-3 space-y-2.5">
                  {stage.steps.map((s) => {
                    const done = isDone(s);
                    const id = `f30-${s.id}`;
                    const m = s.mission && MISSIONS.find((x) => x.id === s.mission);
                    return (
                      <li key={s.id} className="flex items-start gap-3">
                        {m ? (
                          <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border", done ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300")} aria-hidden="true">
                            {done && <Check className="h-3.5 w-3.5" />}
                          </span>
                        ) : (
                          <input id={id} type="checkbox" checked={done} onChange={(e) => set(first30Key(s.id), e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-esn" data-testid={`f30-${s.id}`} />
                        )}
                        <span className="min-w-0 flex-1">
                          {m ? (
                            <span className={cn("text-[15px] leading-snug", done ? "text-gray-500" : "text-gray-800")}>
                              {s.text}
                              <span className="block text-xs text-gray-500">{done ? `Done – ${m.badge.emoji} ${m.badge.name} earned` : "Ticks itself when you earn the badge."}</span>
                            </span>
                          ) : (
                            <label htmlFor={id} className={cn("cursor-pointer text-[15px] leading-snug", done ? "text-gray-500 line-through decoration-gray-400" : "text-gray-800")}>
                              {s.text}
                            </label>
                          )}
                          {s.note && <span className="mt-0.5 block text-sm text-gray-600">{s.note}</span>}
                        </span>
                        {s.href && (
                          <Link href={s.href} className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium text-esn hover:bg-esn/[0.06]" aria-label={`Open: ${s.text}`}>
                            Open
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
