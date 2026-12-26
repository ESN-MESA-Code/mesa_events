"use client";

// The Academy's landing page, its live parts (app/(internal)/(app)/academy/page.tsx):
// the welcome with the one next step, the five missions as a route, the
// badges with what they mean. Everything reads the progress in this browser
// (lib/academy/progress.ts); the server renders the "new member" state.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, RotateCcw, Trophy } from "lucide-react";
import { MISSIONS } from "@/lib/academy/missions";
import { nextSection, overall, useAcademyProgress } from "@/lib/academy/progress";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./client";

const TOTAL = MISSIONS.reduce((n, m) => n + m.minutes, 0);

/** The welcome: who you are here, how far you got, and the one thing to do next. */
export function AcademyHero({ first }: { first: string }) {
  const { state } = useAcademyProgress();
  const o = overall(state);
  const cur = o.current?.mission;
  const next = cur && o.anyStarted ? nextSection(state, cur) : undefined;
  const title = o.ready ? `${first}, you’re part of MESA` : o.anyStarted ? `Welcome back, ${first}` : `Welcome to MESA, ${first}`;

  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-esn to-esn-secondary text-white shadow-card" aria-labelledby="academy-title">
      <div className="grid gap-6 px-5 py-7 sm:px-8 sm:py-9 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center lg:gap-10">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#F7B567]">MESA Academy</p>
          <h1 id="academy-title" className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl" data-testid="academy-welcome">
            {title}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/90">
            {o.ready
              ? "All five missions done. You know where things are in MESA and how you can contribute – now it’s about taking part."
              : o.anyStarted
                ? "Pick up where you left off – your ticks are saved in this browser."
                : "MESA is where ESN MESA runs its events, volunteers and money. Five short missions teach it by doing – in the real app, at your own pace."}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            {o.ready ? (
              <Link href="/academy/complete" className={cn(buttonVariants({ size: "lg" }), "bg-white text-esn hover:bg-white/90")} data-testid="academy-start">
                <Trophy className="h-4 w-4" aria-hidden="true" /> Your MESA Ready page
              </Link>
            ) : (
              cur && (
                <Link href={next ? `/academy/${cur.id}#${next.id}` : `/academy/${cur.id}`} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 whitespace-normal bg-white py-2.5 text-left text-esn hover:bg-white/90")} data-testid="academy-start">
                  {o.anyStarted ? "Continue" : "Start"} Mission {cur.number}: {cur.title}
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              )
            )}
            {!o.anyStarted && (
              <Link href="/academy/big-picture" className="text-sm font-semibold text-white underline-offset-4 hover:underline">
                Or first: the big picture (5 min)
              </Link>
            )}
          </div>
          {next && (
            <p className="mt-3 text-sm text-white/80" data-testid="academy-next">
              Next up: {next.short === next.title ? next.title : `${next.short} – ${next.title}`}
            </p>
          )}
          {!o.anyStarted && <p className="mt-4 text-sm text-white/75">Missed the Operation MESA workshop? No problem – everything from it is here.</p>}
        </div>

        {/* Your journey at a glance. */}
        <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 sm:p-5" data-testid="academy-journey-summary">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">
              {o.completed} of {MISSIONS.length} missions
            </p>
            <p className="flex items-center gap-1 text-sm text-white/80">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {o.ready ? "All done" : o.anyStarted ? `≈ ${o.minutesLeft} min left` : `≈ ${TOTAL} min in all`}
            </p>
          </div>
          <ProgressBar value={o.percent} label={`Academy progress: ${o.percent} %`} className="mt-2.5" light />
          <ul className="mt-4 grid grid-cols-5 gap-2" aria-label="Badges">
            {o.per.map((p) => (
              <li key={p.mission.id} className="flex flex-col items-center gap-1 text-center" title={`${p.mission.badge.name}${p.complete ? "" : " – not earned yet"}`}>
                <span className={cn("flex h-10 w-10 items-center justify-center rounded-full text-xl", p.complete ? "bg-white shadow" : "bg-white/10 opacity-60 grayscale")} aria-hidden="true">
                  {p.mission.badge.emoji}
                </span>
                <span className="sr-only">
                  {p.mission.badge.name}: {p.complete ? "earned" : "not earned yet"}
                </span>
                <span className="text-[11px] leading-tight text-white/75" aria-hidden="true">
                  {p.mission.number}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/70">{o.anyStarted ? `${o.xp} XP · ` : ""}Phone or laptop, in as many sittings as you like.</p>
        </div>
      </div>
    </section>
  );
}

function Status({ complete, started, current, number }: { complete: boolean; started: boolean; current: boolean; number: string }) {
  return (
    <span
      className={cn(
        "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-4 ring-[var(--background)]",
        complete ? "bg-emerald-700 text-white" : current ? "bg-esn text-white" : started ? "bg-[#FEF3E6] text-[#9A4F06] ring-offset-0" : "bg-white text-gray-500 shadow-sm ring-gray-100"
      )}
      aria-label={complete ? "Completed" : started ? "In progress" : "Not started"}
      role="img"
    >
      {complete ? <Check className="h-5 w-5" aria-hidden="true" /> : <span aria-hidden="true">{number}</span>}
    </span>
  );
}

/** The five missions as one route: where you are, what's done, what's next. */
export function MissionJourney() {
  const { state } = useAcademyProgress();
  const o = overall(state);
  return (
    <section aria-labelledby="missions-title">
      <h2 id="missions-title" className="text-xl font-bold text-gray-900">
        Your five missions
      </h2>
      <p className="mt-1 text-sm text-gray-600">In order is best – each builds on the one before. Each ends with a badge.</p>
      <ol className="relative mt-5 space-y-3 before:absolute before:bottom-6 before:left-5 before:top-6 before:w-0.5 before:-translate-x-1/2 before:bg-gray-200">
        {o.per.map((p) => {
          const current = o.current?.mission.id === p.mission.id;
          const newSince = p.complete && !p.allDone;
          return (
            <li key={p.mission.id} className="relative flex items-start gap-4" data-testid={`mission-card-${p.mission.id}`}>
              <span className="mt-4">
                <Status complete={p.complete} started={p.started} current={current} number={p.mission.number} />
              </span>
              <Link
                href={`/academy/${p.mission.id}`}
                className={cn(
                  "group min-w-0 flex-1 rounded-2xl border bg-white p-4 transition-shadow hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5",
                  current ? "border-esn/30 shadow-card ring-1 ring-esn/20" : "border-gray-200"
                )}
                aria-current={current ? "step" : undefined}
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">Mission {p.mission.number}</span>
                  {current && <span className="rounded-full bg-esn px-2 py-0.5 text-[11px] font-semibold text-white">{p.started ? "Continue here" : "Start here"}</span>}
                  {newSince && <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#9A4F06]">New: scenarios to try</span>}
                </span>
                <span className="mt-1 flex items-center gap-2 text-lg font-bold leading-snug text-gray-900">
                  <span aria-hidden="true">{p.mission.badge.emoji}</span>
                  {p.mission.title}
                </span>
                <span className="mt-0.5 block text-sm text-gray-600">{p.mission.tagline}</span>
                <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span>{p.complete && p.allDone ? "Done" : p.started ? `≈ ${p.minutesLeft} min left` : `≈ ${p.mission.minutes} min`}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {p.itemsDone} of {p.itemsTotal} steps
                  </span>
                  {p.complete && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <span aria-hidden="true">·</span> Badge: {p.mission.badge.name}
                    </span>
                  )}
                  <ArrowRight className="ml-auto h-4 w-4 text-esn transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                </span>
                {p.started && !p.allDone && <ProgressBar value={Math.round((p.itemsDone / p.itemsTotal) * 100)} label={`Mission ${p.mission.number} progress`} className="mt-2" />}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The badges, what each one says about you, and MESA Ready on top. */
export function BadgeShelf() {
  const { state } = useAcademyProgress();
  const o = overall(state);
  return (
    <section id="badges" aria-labelledby="badges-title" className="scroll-mt-20 rounded-2xl border border-gray-200 bg-white p-5 shadow-card">
      <h2 id="badges-title" className="font-bold text-gray-900">
        Your badges
      </h2>
      <p className="mt-0.5 text-sm text-gray-600">Earned by doing and understanding – never by speed. Nobody else sees them.</p>
      <ul className="mt-4 space-y-3">
        {o.per.map((p) => (
          <li key={p.mission.id} className="flex items-start gap-3" data-testid={`badge-${p.mission.id}`}>
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg", p.complete ? "bg-esn/[0.08]" : "bg-gray-100 opacity-50 grayscale")} aria-hidden="true">
              {p.mission.badge.emoji}
            </span>
            <span className="min-w-0 text-sm">
              <span className={cn("block font-semibold", p.complete ? "text-gray-900" : "text-gray-500")}>
                {p.mission.badge.name}
                <span className="sr-only">{p.complete ? " – earned" : " – not earned yet"}</span>
              </span>
              <span className="block text-gray-600">{p.complete ? p.mission.badge.meaning : `Earned in Mission ${p.mission.number}.`}</span>
            </span>
          </li>
        ))}
        <li className="flex items-start gap-3 border-t border-gray-100 pt-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", o.ready ? "bg-[#F39A3C] text-gray-950" : "bg-gray-100 text-gray-400")} aria-hidden="true">
            <Trophy className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 text-sm">
            <span className={cn("block font-semibold", o.ready ? "text-gray-900" : "text-gray-500")}>
              MESA Ready<span className="sr-only">{o.ready ? " – earned" : " – earned with all five missions"}</span>
            </span>
            {o.ready ? (
              <Link href="/academy/complete" className="font-medium text-esn hover:underline" data-testid="academy-ready">
                All five missions done – see your MESA Ready page →
              </Link>
            ) : (
              <span className="block text-gray-600">All five badges. Then: you’re part of MESA.</span>
            )}
          </span>
        </li>
      </ul>
    </section>
  );
}

export function StartOver() {
  const { state, reset } = useAcademyProgress();
  const [asking, setAsking] = useState(false);
  if (!state.done.length) return <p className="text-xs text-gray-500">Nothing ticked yet in this browser.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500" data-no-print>
      {asking ? (
        <>
          <span>Clear your ticks and badges in this browser?</span>
          <Button size="sm" variant="destructive" onClick={() => (reset(), setAsking(false))}>
            Yes, start over
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            Keep them
          </Button>
        </>
      ) : (
        <button type="button" className="inline-flex items-center gap-1 underline-offset-2 hover:text-gray-800 hover:underline" onClick={() => setAsking(true)}>
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Start over
        </button>
      )}
    </div>
  );
}
