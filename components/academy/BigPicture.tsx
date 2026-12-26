"use client";

// The big picture (lib/academy/bigPicture.ts): one month of events as a
// swimlane figure – teams as rows, the month's phases as columns. On a
// laptop or projector the grid, on a phone a list by phase. A step opens its
// details: what happens, where it lives in MESA, the mission that practises it.
// The workshop's slide tells it phase by phase (PhaseSlide below).
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, X } from "lucide-react";
import { LANES, LIFECYCLE, PHASES, SIDE_TRACKS, STEPS, lane, stepsIn, type FlowStep, type LaneId, type Stage } from "@/lib/academy/bigPicture";
import { MISSIONS } from "@/lib/academy/missions";
import { cn } from "@/lib/utils";

/** One accent per team (with its name and emoji – never the colour alone). */
const ACCENT: Record<LaneId, string> = {
  members: "border-l-[#F39A3C]",
  events: "border-l-esn",
  staff: "border-l-emerald-600",
  comms: "border-l-[#484CA6]",
  finance: "border-l-sky-700",
  board: "border-l-gray-500",
};

const missionOf = (id?: string) => MISSIONS.find((m) => m.id === id);

function StepCard({ step, selected, onSelect }: { step: FlowStep; selected: boolean; onSelect: (s: FlowStep) => void }) {
  const m = missionOf(step.mission);
  return (
    <button
      type="button"
      onClick={() => onSelect(step)}
      aria-pressed={selected}
      data-testid={`flow-step-${step.id}`}
      className={cn(
        "w-full rounded-lg border border-gray-200 border-l-4 bg-white text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "px-2.5 py-2",
        ACCENT[step.lane],
        selected ? "ring-2 ring-[#F39A3C]" : "hover:shadow-md"
      )}
    >
      <span className="block font-semibold leading-snug text-gray-900 text-[13px]">{step.title}</span>
      {m && <span className="mt-1 inline-block rounded bg-esn/10 px-1.5 py-0.5 font-medium text-esn text-[11px]">Mission {m.number}</span>}
    </button>
  );
}

function Details({ step, onClose }: { step: FlowStep; onClose: () => void }) {
  const l = lane(step.lane);
  const m = missionOf(step.mission);
  return (
    <div className="rounded-xl border border-[#F39A3C]/50 bg-[#FEF3E6] p-4" data-testid="flow-details">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#9A4F06]">
            <span aria-hidden="true">{l.emoji}</span> {l.name} · {PHASES.find((p) => p.id === step.phase)!.name}
          </p>
          <h3 className="mt-1 text-lg font-bold text-gray-900">{step.title}</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-gray-600 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Close the details">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-gray-800">{step.detail}</p>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-gray-800">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4F06]" aria-hidden="true" />
        <span>
          <span className="font-semibold">In MESA:</span> {step.where}
        </span>
      </p>
      {m && (
        <Link href={`/academy/${m.id}`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-esn hover:underline">
          Practise it: Mission {m.number} – {m.title} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function BigPicture() {
  const [selected, setSelected] = useState<FlowStep | null>(null);
  const toggle = (s: FlowStep) => setSelected((cur) => (cur?.id === s.id ? null : s));

  return (
    <div className="space-y-4" data-testid="big-picture">
      {/* Laptop and projector: teams × phases. */}
      <div className="hidden lg:block">
        <div role="table" aria-label="One month of events: who does what, when" className="grid gap-1.5" style={{ gridTemplateColumns: `9.5rem repeat(${PHASES.length}, minmax(0, 1fr))` }}>
          <div role="row" className="contents">
            <div role="columnheader">
              <span className="sr-only">Team</span>
            </div>
            {PHASES.map((p) => (
              <div
                key={p.id}
                role="columnheader"
                className={cn(
                  "rounded-lg px-2 py-2 text-center",
                  p.month === "before" ? "bg-esn/10 text-esn" : "bg-[#F39A3C]/15 text-[#7A3E05]"
                )}
              >
                <span className="block font-bold leading-tight text-sm">{p.name}</span>
                <span className="block text-xs">{p.when}</span>
              </div>
            ))}
          </div>
          {LANES.map((l) => (
            <div role="row" key={l.id} className="contents">
              <div role="rowheader" className={cn("flex flex-col justify-center rounded-lg border-l-4 bg-gray-50 px-2.5 py-2", ACCENT[l.id])}>
                <span className="font-bold leading-tight text-gray-900 text-sm">
                  <span aria-hidden="true">{l.emoji}</span> {l.name}
                </span>
                <span className="leading-snug text-gray-600 text-[11px]">{l.who}</span>
              </div>
              {PHASES.map((p) => (
                <div role="cell" key={p.id} className="flex min-h-[3.25rem] flex-col justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 p-1">
                  {stepsIn(l.id, p.id).map((s) => (
                    <StepCard key={s.id} step={s} selected={selected?.id === s.id} onSelect={toggle} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-2 grid gap-1.5 text-center font-semibold text-xs" style={{ gridTemplateColumns: "9.5rem 4fr 2fr" }} aria-hidden="true">
          <span />
          <span className="rounded-full bg-esn/10 py-1 text-esn">The month before: planning</span>
          <span className="rounded-full bg-[#F39A3C]/15 py-1 text-[#7A3E05]">The event month</span>
        </div>
      </div>

      {/* Phone: the same steps by phase, each with its team. */}
      <ol className="space-y-4 lg:hidden" aria-label="One month of events, step by step">
        {PHASES.map((p, i) => (
          <li key={p.id}>
            <h3 className="flex items-baseline gap-2">
              <span className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", p.month === "before" ? "bg-esn" : "bg-[#B4610E]")}>{i + 1}</span>
              <span className="font-bold text-gray-900">{p.name}</span>
              <span className="text-xs text-gray-600">{p.when}</span>
            </h3>
            <ul className="mt-2 space-y-2 border-l-2 border-gray-200 pl-4 ml-3">
              {STEPS.filter((s) => s.phase === p.id).map((s) => {
                const l = lane(s.lane);
                return (
                  <li key={s.id}>
                    <StepCard step={s} selected={selected?.id === s.id} onSelect={toggle} />
                    <p className="mt-0.5 pl-1 text-xs text-gray-600">
                      <span aria-hidden="true">{l.emoji}</span> {l.name}
                    </p>
                    {selected?.id === s.id && (
                      <div className="mt-2">
                        <Details step={s} onClose={() => setSelected(null)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {/* Details below the grid (laptop); live region so a screen reader hears the choice. */}
      <div aria-live="polite" className="hidden lg:block">
        {selected ? <Details step={selected} onClose={() => setSelected(null)} /> : <p className="text-sm text-gray-600">Pick a step to see what happens and where it lives in MESA.</p>}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {SIDE_TRACKS.map((t) => (
          <section key={t.title} className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="font-bold text-gray-900">
              <span aria-hidden="true">{t.emoji}</span> Beside the month: {t.title}
            </h3>
            <p className="text-xs text-gray-600">{t.who}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
              {t.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-gray-800">
              <span className="font-semibold">In MESA:</span> {t.where}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * The life of one event (LIFECYCLE): nine stages in a row on a laptop, a list
 * on a phone. Picking a stage shows what happens, the teams in it, where it
 * lives in MESA and the mission part that practises it.
 */
export function Lifecycle() {
  const [sel, setSel] = useState(0);
  const stage = LIFECYCLE[sel];
  const detail = (s: Stage) => {
    const m = s.learn && missionOf(s.learn.mission);
    return (
      <div className="rounded-xl border border-esn/15 bg-white p-4 shadow-card sm:p-5" data-testid="stage-details">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">
          Stage {LIFECYCLE.indexOf(s) + 1} of {LIFECYCLE.length}
        </p>
        <h3 className="mt-0.5 text-lg font-bold text-gray-900">
          <span aria-hidden="true">{s.emoji}</span> {s.name}
        </h3>
        <p className="mt-2 text-[15px] leading-relaxed text-gray-800">{s.what}</p>
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Who takes part">
          {s.teams.map((t) => (
            <li key={t} className={cn("rounded-md border border-gray-200 border-l-4 bg-gray-50 px-2 py-0.5 text-xs font-semibold text-gray-800", ACCENT[t])}>
              <span aria-hidden="true">{lane(t).emoji}</span> {lane(t).name}
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-start gap-1.5 text-sm text-gray-800">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-esn" aria-hidden="true" />
          <span>
            <span className="font-semibold">In MESA:</span> {s.where}
          </span>
        </p>
        {m && s.learn && (
          <Link href={`/academy/${m.id}${s.learn.part ? `#${s.learn.part}` : ""}`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-esn hover:underline" data-testid="stage-learn">
            Practise it: Mission {m.number} – {s.learn.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    );
  };
  return (
    <div data-testid="lifecycle">
      <ol className="grid gap-2 lg:grid-cols-9 lg:gap-1.5">
        {LIFECYCLE.map((s, i) => {
          const on = i === sel;
          return (
            <li key={s.id} className="relative">
              <button
                type="button"
                onClick={() => setSel(i)}
                aria-pressed={on}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-full lg:flex-col lg:gap-1.5 lg:px-1.5 lg:py-3 lg:text-center",
                  on ? "border-esn bg-esn text-white shadow-card" : "border-gray-200 bg-white text-gray-800 hover:border-esn/40"
                )}
                data-testid={`stage-${s.id}`}
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg", on ? "bg-white/15" : "bg-esn/[0.06]")} aria-hidden="true">
                  {s.emoji}
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-[11px] font-bold", on ? "text-white/75" : "text-gray-500")}>{i + 1}</span>
                  <span className="block text-sm font-semibold leading-tight">{s.name}</span>
                </span>
              </button>
              {on && <div className="mt-2 lg:hidden">{detail(LIFECYCLE[i])}</div>}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 hidden lg:block" aria-live="polite">
        {detail(stage)}
      </div>
    </div>
  );
}

/**
 * The workshop's slide: the month as a line of phases, and the one being told
 * in large type – who does what, and where. The whole grid was unreadable from
 * the back of a room (2026-12-26). Sizes in cqw, like the other slides.
 */
export function PhaseSlide({ step }: { step: number }) {
  const at = Math.min(Math.max(step, 0), PHASES.length - 1);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[2cqw]" data-testid="phase-slide">
      <ol className="grid grid-cols-6 gap-[0.6cqw]" aria-label="One month of events">
        {PHASES.map((p, i) => (
          <li
            key={p.id}
            aria-current={i === at ? "step" : undefined}
            className={cn("rounded-[0.8cqw] px-[1cqw] py-[0.8cqw] leading-tight", i === at ? "bg-[#F39A3C] text-gray-950" : i < at ? "bg-white/25" : "bg-white/10")}
          >
            <span className="block text-[1.4cqw] font-bold">{p.name}</span>
            <span className="mt-[0.2cqw] block text-[1.2cqw]">{p.when}</span>
          </li>
        ))}
      </ol>
      <ul className="grid grid-cols-2 content-start gap-[1.2cqw]">
        {LANES.flatMap((l) => stepsIn(l.id, PHASES[at].id)).map((s) => {
          const l = lane(s.lane);
          const m = missionOf(s.mission);
          return (
            <li key={s.id} className={cn("rounded-[1cqw] border-l-[0.8cqw] bg-white px-[1.8cqw] py-[1.3cqw] text-gray-900", ACCENT[s.lane], (s.lane === "events" || s.lane === "comms") && "border-l-[#9DA2E8]")}>
              <p className="flex items-baseline justify-between gap-[1cqw] text-[1.5cqw] font-semibold text-gray-600">
                <span>
                  <span aria-hidden="true">{l.emoji}</span> {l.name}
                </span>
                {m && <span className="shrink-0 text-esn">Mission {m.number}</span>}
              </p>
              <p className="mt-[0.3cqw] text-[2.5cqw] font-bold leading-tight">{s.title}</p>
              <p className="mt-[0.4cqw] text-[1.5cqw] leading-snug text-gray-700">In MESA: {s.where}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
