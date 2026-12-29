"use client";

// The big picture (lib/academy/bigPicture.ts): one month of events as a
// matrix, teams as rows and the month's phases as columns; on a phone a list by
// phase. A step opens its details in place: what happens, where it is in MESA,
// the mission part that explains it. The workshop's slide tells the same phase
// by phase (PhaseSlide below).
import { Fragment, useState } from "react";
import Link from "@/components/Link";
import { ArrowRight, MapPin, X } from "lucide-react";
import { LANES, PHASES, lane, stepsIn, type FlowStep, type LaneId, type Phase } from "@/lib/academy/bigPicture";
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

function StepCard({ step, selected, onSelect, withTeam }: { step: FlowStep; selected: boolean; onSelect: (s: FlowStep) => void; withTeam?: boolean }) {
  const m = missionOf(step.learn?.mission);
  const l = lane(step.lane);
  return (
    <button
      type="button"
      onClick={() => onSelect(step)}
      aria-expanded={selected}
      data-testid={`${withTeam ? "phone-" : ""}flow-step-${step.id}`}
      className={cn(
        "w-full rounded-lg border border-gray-200 border-l-4 bg-white text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "px-2.5 py-2",
        ACCENT[step.lane],
        selected ? "ring-2 ring-[#F39A3C]" : "hover:shadow-md"
      )}
    >
      {withTeam && (
        <span className="block text-xs text-gray-600">
          <span aria-hidden="true">{l.emoji}</span> {l.name}
        </span>
      )}
      <span className={cn("block font-semibold leading-snug text-gray-900", withTeam ? "text-[15px]" : "text-[13px]")}>{step.title}</span>
      {m && <span className="mt-1 inline-block rounded bg-esn/10 px-1.5 py-0.5 font-medium text-esn text-[11px]">Mission {m.number}</span>}
    </button>
  );
}

function Details({ step, onClose }: { step: FlowStep; onClose: () => void }) {
  const m = missionOf(step.learn?.mission);
  const part = m?.parts.find((p) => p.id === step.learn!.part);
  return (
    <div className="rounded-xl border border-[#F39A3C]/50 bg-[#FEF3E6] p-4" data-testid="flow-details">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-gray-900">{step.title}</h3>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-gray-800">{step.detail}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-gray-600 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Close the details">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-sm text-gray-800">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4F06]" aria-hidden="true" />
        <span>
          <span className="font-semibold">In MESA:</span> {step.where}
        </span>
      </p>
      {m && part && (
        <Link href={`/academy/${m.id}#${part.id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-esn hover:underline" data-testid="flow-learn">
          Mission {m.number}: {part.title} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/**
 * `phases`: the columns with the days in force. `pages`: the team pages this
 * viewer may open, by lane.
 */
export function BigPicture({ phases, pages }: { phases: Phase[]; pages: Partial<Record<LaneId, string>> }) {
  const [selected, setSelected] = useState<FlowStep | null>(null);
  const toggle = (s: FlowStep) => setSelected((cur) => (cur?.id === s.id ? null : s));
  const close = () => setSelected(null);
  const details = selected && <Details step={selected} onClose={close} />;
  const teamPage = (id: LaneId) =>
    pages[id] && (
      <Link href={pages[id]} className="mt-0.5 inline-block text-xs font-semibold text-esn hover:underline" data-testid={`team-page-${id}`}>
        Your team&apos;s page
      </Link>
    );
  const planning = phases.filter((p) => p.month === "before").length;

  return (
    <div data-testid="big-picture">
      {/* Laptop and projector: teams × phases. */}
      <div role="table" aria-label="One month of events: who does what, when" className="hidden gap-1.5 lg:grid" style={{ gridTemplateColumns: `10.5rem repeat(${phases.length}, minmax(0, 1fr))` }}>
        <div className="contents text-center text-xs font-semibold" aria-hidden="true">
          <span />
          <span className="rounded-full bg-esn/10 py-1 text-esn" style={{ gridColumn: `span ${planning}` }}>
            The month before
          </span>
          <span className="rounded-full bg-[#F39A3C]/15 py-1 text-[#7A3E05]" style={{ gridColumn: `span ${phases.length - planning}` }}>
            The month of the event
          </span>
        </div>
        <div role="row" className="contents">
          <div role="columnheader">
            <span className="sr-only">Team</span>
          </div>
          {phases.map((p) => (
            <div key={p.id} role="columnheader" className={cn("flex flex-col justify-center rounded-lg px-2 py-2 text-center", p.month === "before" ? "bg-esn/10 text-esn" : "bg-[#F39A3C]/15 text-[#7A3E05]")}>
              <span className="block text-sm font-bold leading-tight">{p.name}</span>
              <span className="block text-xs">{p.when}</span>
            </div>
          ))}
        </div>
        {LANES.map((l) => (
          <Fragment key={l.id}>
            <div role="row" className="contents">
              <div role="rowheader" className={cn("flex flex-col items-start justify-center rounded-lg border-l-4 bg-white px-2.5 py-2", ACCENT[l.id])}>
                <span className="text-sm font-bold leading-tight text-gray-900">
                  <span aria-hidden="true">{l.emoji}</span> {l.name}
                </span>
                <span className="mt-0.5 text-xs leading-snug text-gray-600">{l.who}</span>
                {teamPage(l.id)}
              </div>
              {phases.map((p) => (
                <div role="cell" key={p.id} className="flex min-h-[4.25rem] flex-col justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 bg-white/40 p-1">
                  {stepsIn(l.id, p.id).map((s) => (
                    <StepCard key={s.id} step={s} selected={selected?.id === s.id} onSelect={toggle} />
                  ))}
                </div>
              ))}
            </div>
            {/* Right under the row it belongs to, so the step and what it says are seen together. */}
            {selected?.lane === l.id && (
              <div role="row" className="contents">
                <div role="cell" aria-live="polite" style={{ gridColumn: "1 / -1" }}>
                  {details}
                </div>
              </div>
            )}
          </Fragment>
        ))}
      </div>

      {/* Phone: the same steps by phase, each with its team. */}
      <ol className="space-y-5 lg:hidden" aria-label="One month of events, step by step">
        {phases.map((p, i) => (
          <li key={p.id}>
            <h2 className="flex items-baseline gap-2">
              <span className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", p.month === "before" ? "bg-esn" : "bg-[#B4610E]")}>{i + 1}</span>
              <span className="font-bold text-gray-900">{p.name}</span>
              <span className="text-xs text-gray-600">
                {p.when}
                {i === 0 && ", the month before"}
              </span>
            </h2>
            <ul className="ml-3 mt-2 space-y-2 border-l-2 border-gray-200 pl-4">
              {LANES.flatMap((l) => stepsIn(l.id, p.id)).map((s) => (
                <li key={s.id}>
                  <StepCard step={s} selected={selected?.id === s.id} onSelect={toggle} withTeam />
                  {selected?.id === s.id && (
                    <div className="mt-2">
                      {details}
                      {teamPage(s.lane)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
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
  const steps = LANES.flatMap((l) => stepsIn(l.id, PHASES[at].id));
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
      {/* Two rows at most: more would run into the footer. */}
      <ul className={cn("grid content-start gap-[1.2cqw]", steps.length > 4 ? "grid-cols-3" : "grid-cols-2")}>
        {steps.map((s) => {
          const l = lane(s.lane);
          const m = missionOf(s.learn?.mission);
          return (
            <li key={s.id} className={cn("rounded-[1cqw] border-l-[0.8cqw] bg-white px-[1.8cqw] py-[1.3cqw] text-gray-900", ACCENT[s.lane], (s.lane === "events" || s.lane === "comms") && "border-l-[#9DA2E8]")}>
              <p className="flex items-baseline justify-between gap-[1cqw] text-[1.5cqw] font-semibold text-gray-600">
                <span>
                  <span aria-hidden="true">{l.emoji}</span> {l.name}
                </span>
                {m && <span className="shrink-0 text-esn">Mission {m.number}</span>}
              </p>
              <p className={cn("mt-[0.3cqw] font-bold leading-tight", steps.length > 4 ? "text-[2.1cqw]" : "text-[2.5cqw]")}>{s.title}</p>
              <p className="mt-[0.4cqw] text-[1.5cqw] leading-snug text-gray-700">In MESA: {s.where}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
