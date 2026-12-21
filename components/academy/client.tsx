"use client";

// MESA Academy's interactive pieces: everything that reads or writes the
// progress in this browser (lib/academy/progress.ts).
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, CircleCheck, CircleDashed, CircleDot, Printer, RotateCcw, Sparkles, Trophy, X } from "lucide-react";
import { MISSIONS, XP, maxXp } from "@/lib/academy/missions";
import { missionProgress, overall, useAcademyProgress } from "@/lib/academy/progress";
import type { Check as CheckT, Mission, MissionId, Task } from "@/lib/academy/types";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

/** The Academy's own navigation (missions, paths, glossary, guide, workshop kit). */
export function AcademyNav() {
  const pathname = usePathname();
  const items = [
    { href: "/academy/big-picture", label: "Big picture" },
    { href: "/academy", label: "Missions", match: (p: string) => p === "/academy" || MISSIONS.some((m) => p === `/academy/${m.id}`) },
    { href: "/academy/paths", label: "Choose your path" },
    { href: "/academy/glossary", label: "Glossary" },
    { href: "/academy/guide", label: "Quick reference" },
    { href: "/academy/workshop", label: "Workshop kit" },
  ];
  return (
    <nav aria-label="MESA Academy" className="relative -mx-3 mb-6 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" data-academy-nav>
      <ul className="flex w-max items-center gap-1 rounded-xl bg-white p-1 shadow-card ring-1 ring-gray-200 sm:w-auto">
        <li className="mr-1 hidden items-center gap-1.5 pl-2 pr-1 text-sm font-bold text-esn md:flex" aria-hidden="true">
          <Sparkles className="h-4 w-4 text-[#F39A3C]" />
          MESA Academy
        </li>
        {items.map((i) => {
          const active = i.match ? i.match(pathname) : pathname === i.href || pathname.startsWith(`${i.href}/`);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "bg-esn text-white" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                )}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function StatusIcon({ complete, started, className }: { complete: boolean; started: boolean; className?: string }) {
  if (complete) return <CircleCheck className={cn("h-5 w-5 text-emerald-600", className)} aria-label="Completed" />;
  if (started) return <CircleDot className={cn("h-5 w-5 text-[#D97A16]", className)} aria-label="In progress" />;
  return <CircleDashed className={cn("h-5 w-5 text-gray-400", className)} aria-label="Not started" />;
}

/** A progress bar with its value in words. */
export function ProgressBar({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div className={className}>
      <div className="h-2 overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-gradient-to-r from-esn to-esn-secondary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** The landing page's live part: overall progress, Continue, the five mission cards, the badges. */
export function AcademyOverview() {
  const { state, reset } = useAcademyProgress();
  const o = overall(state);
  const firstOpen = o.per.find((p) => !p.complete)?.mission ?? MISSIONS[0];
  const cont = state.last && !o.per.find((p) => p.mission.id === state.last)?.complete ? MISSIONS.find((m) => m.id === state.last)! : firstOpen;
  const anyStarted = o.per.some((p) => p.started);
  return (
    <>
      <section aria-labelledby="progress-title" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="min-w-0 flex-1">
            <h2 id="progress-title" className="text-lg font-bold text-gray-900">
              {o.ready ? "You're MESA Ready 🎉" : anyStarted ? "Welcome back" : "Your progress"}
            </h2>
            <p className="mt-0.5 text-sm text-gray-600">
              {o.completed} of {MISSIONS.length} missions completed · {o.xp} XP
            </p>
            <ProgressBar value={o.percent} label={`Academy progress: ${o.percent} %`} className="mt-3 max-w-md" />
          </div>
          {!o.ready && (
            <Link href={`/academy/${cont.id}`} className={buttonVariants({ size: "lg" })} data-testid="academy-start">
              {anyStarted ? `Continue: Mission ${cont.number}` : "Start your mission"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {/* Five badges – earned ones in colour, with words for screen readers. */}
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Badges">
          {o.per.map((p) => (
            <li key={p.mission.id} className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1", p.complete ? "bg-esn text-white ring-esn" : "bg-gray-50 text-gray-500 ring-gray-200")}>
              <span aria-hidden="true" className={p.complete ? "" : "opacity-40 grayscale"}>
                {p.mission.badge.emoji}
              </span>
              {p.mission.badge.name}
              <span className="sr-only">{p.complete ? " – earned" : " – not earned yet"}</span>
            </li>
          ))}
          <li className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1", o.ready ? "bg-[#F39A3C] text-gray-950 ring-[#F39A3C]" : "bg-gray-50 text-gray-500 ring-gray-200")}>
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            MESA Ready
            <span className="sr-only">{o.ready ? " – earned" : " – earned with all five missions"}</span>
          </li>
        </ul>
        {o.ready && (
          <p className="mt-4 rounded-xl bg-success-soft px-4 py-3 text-sm text-emerald-900" data-testid="academy-ready">
            <strong>All five missions done.</strong> You understand MESA, you know where to go, and how you can contribute. Next: <Link href="/academy/paths" className="font-semibold underline">choose your path</Link>.
          </p>
        )}
      </section>

      <section aria-labelledby="missions-title" className="mt-8">
        <h2 id="missions-title" className="text-xl font-bold text-gray-900">
          The five missions
        </h2>
        <p className="mt-1 text-sm text-gray-600">In any order – each takes about 10 minutes. Your progress stays in this browser.</p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {o.per.map((p) => (
            <li key={p.mission.id}>
              <Link
                href={`/academy/${p.mission.id}`}
                className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-card transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                data-testid={`mission-card-${p.mission.id}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">Mission {p.mission.number}</span>
                  <StatusIcon complete={p.complete} started={p.started} />
                </div>
                <span className="mt-2 flex items-center gap-2 text-lg font-bold leading-snug text-gray-900">
                  <span aria-hidden="true">{p.mission.badge.emoji}</span>
                  {p.mission.title}
                </span>
                <span className="mt-1 text-sm text-gray-600">{p.mission.tagline}</span>
                <span className="mt-auto flex items-center gap-3 pt-4 text-xs text-gray-500">
                  <span>≈ {p.mission.minutes} min</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {p.xp} / {maxXp(p.mission)} XP
                  </span>
                  <ArrowRight className="ml-auto h-4 w-4 text-esn transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/academy/paths" className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-esn/30 bg-esn/[0.03] p-5 text-esn transition-colors hover:bg-esn/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="text-xs font-bold uppercase tracking-[0.08em]">After the missions</span>
              <span className="mt-2 text-lg font-bold">Choose your path →</span>
              <span className="mt-1 text-sm text-gray-600">Helper, OC, and the team roles.</span>
            </Link>
          </li>
        </ol>
      </section>

      {anyStarted && <StartOver onReset={reset} />}
    </>
  );
}

function StartOver({ onReset }: { onReset: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-2 text-xs text-gray-500" data-no-print>
      {asking ? (
        <>
          <span>Clear your ticks and badges in this browser?</span>
          <Button size="sm" variant="destructive" onClick={() => (onReset(), setAsking(false))}>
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

/** The mission list beside a mission (desktop) or above it (phones). */
export function MissionNav({ current }: { current: MissionId }) {
  const { state } = useAcademyProgress();
  const o = overall(state);
  return (
    <nav aria-label="Missions" data-no-print>
      {/* Phones and tablets: a row of numbered chips. */}
      <ol className="relative -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
        {o.per.map((p) => (
          <li key={p.mission.id} className="shrink-0">
            <Link
              href={`/academy/${p.mission.id}`}
              aria-current={p.mission.id === current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-1",
                p.mission.id === current ? "bg-esn text-white ring-esn" : "bg-white text-gray-700 ring-gray-200"
              )}
            >
              {p.complete ? <Check className="h-4 w-4" aria-label="Completed:" /> : <span aria-hidden="true">{p.mission.number}</span>}
              <span className={p.mission.id === current ? "" : "sr-only"}>{p.mission.title}</span>
              {p.mission.id !== current && <span className="sr-only">Mission {p.mission.number}</span>}
            </Link>
          </li>
        ))}
      </ol>
      {/* Desktop: the sidebar. */}
      <div className="hidden lg:block">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.08em] text-gray-500">Missions</p>
        <ol className="space-y-1">
          {o.per.map((p) => (
            <li key={p.mission.id}>
              <Link
                href={`/academy/${p.mission.id}`}
                aria-current={p.mission.id === current ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  p.mission.id === current ? "bg-white font-semibold text-gray-900 shadow-card ring-1 ring-gray-200" : "text-gray-600 hover:bg-white/70 hover:text-gray-900"
                )}
              >
                <StatusIcon complete={p.complete} started={p.started} className="h-4.5 w-4.5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-wide text-gray-500">Mission {p.mission.number}</span>
                  <span className="block leading-snug">{p.mission.title}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="mt-5 rounded-xl bg-white p-3.5 shadow-card ring-1 ring-gray-200">
          <p className="text-xs font-semibold text-gray-700">
            {o.completed} of {MISSIONS.length} missions · {o.xp} XP
          </p>
          <ProgressBar value={o.percent} label={`Academy progress: ${o.percent} %`} className="mt-2" />
        </div>
        <ul className="mt-5 space-y-1 text-sm">
          <li>
            <Link href="/academy/paths" className="block rounded-lg px-3 py-1.5 text-gray-600 hover:bg-white/70 hover:text-gray-900">
              Choose your path
            </Link>
          </li>
          <li>
            <Link href="/academy/glossary" className="block rounded-lg px-3 py-1.5 text-gray-600 hover:bg-white/70 hover:text-gray-900">
              Glossary
            </Link>
          </li>
          <li>
            <Link href="/academy/guide" className="block rounded-lg px-3 py-1.5 text-gray-600 hover:bg-white/70 hover:text-gray-900">
              Quick reference
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}

/** The mission's own progress line under its title; remembers it as the last one opened. */
export function MissionMeter({ mission }: { mission: Mission }) {
  const { state, visit } = useAcademyProgress();
  useEffect(() => visit(mission.id), [mission.id, visit]);
  const p = missionProgress(state, mission);
  const total = p.tasksTotal + p.checksTotal;
  const done = p.tasksDone + p.checksDone;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-600" data-testid="mission-meter">
      <span>
        {done} of {total} steps · {p.xp} / {maxXp(mission)} XP
      </span>
      <ProgressBar value={Math.round((done / total) * 100)} label={`Mission ${mission.number} progress`} className="w-40" />
      {p.complete && (
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
          <CircleCheck className="h-4 w-4" aria-hidden="true" /> Completed
        </span>
      )}
    </div>
  );
}

/**
 * A practice task list: tick what you've done – here, or in MESA itself:
 * "Do these in MESA" (or a task's Open) starts the mission bar
 * (components/academy/MissionBar.tsx) and opens MESA in this tab.
 */
export function TaskList({ missionId, number, workflowId, part, intro, outro, tasks, safety }: { missionId: MissionId; number: string; workflowId: string; part: string; intro?: string; outro?: string; tasks: Task[]; safety?: string }) {
  const { has, set, start } = useAcademyProgress();
  const begin = () => start({ mission: missionId, number, workflow: workflowId, part, intro, outro, tasks: tasks.map(({ id, text, href, ask, tell, spot }) => ({ id, text, href, ask, tell, spot })), safety });
  const open = tasks.filter((t) => !has(`${missionId}:${workflowId}:${t.id}`));
  return (
    <>
      <ul className="space-y-2">
        {tasks.map((t) => {
          const id = `${missionId}:${workflowId}:${t.id}`;
          const done = has(id);
          return (
            <li key={t.id} className="flex items-start gap-3">
              <input
                id={id}
                type="checkbox"
                checked={done}
                onChange={(e) => set(id, e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-gray-300 accent-esn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              <label htmlFor={id} className={cn("min-w-0 cursor-pointer text-[15px] leading-snug", done ? "text-gray-500 line-through decoration-gray-400" : "text-gray-800")}>
                {t.text}
              </label>
              {t.href && (
                <Link href={t.href} onClick={begin} className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium text-esn hover:bg-esn/[0.06]" aria-label={`Open in MESA: ${t.text}`}>
                  Open
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {open.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={open.find((t) => t.href)?.href ?? "/"} onClick={begin} className={buttonVariants({ size: "sm" })} data-testid={`do-in-mesa-${workflowId}`}>
            Do these in MESA
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <span className="text-sm text-gray-600">A guide comes with you: it asks, checks and shows you where.</span>
        </div>
      )}
    </>
  );
}

/** A knowledge check: one question, instant feedback; a right answer counts for the mission. */
export function KnowledgeCheck({ missionId, check, index }: { missionId: MissionId; check: CheckT; index?: number }) {
  const { has, set } = useAcademyProgress();
  const id = `${missionId}:${check.id}`;
  const solved = has(id);
  const [picked, setPicked] = useState<number | null>(null);
  const group = useId();
  const correctIndex = check.choices.findIndex((c) => c.correct);
  const shown = picked ?? (solved ? correctIndex : null);
  const choice = shown === null ? null : check.choices[shown];
  return (
    <fieldset className="rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:p-5" data-testid={`check-${check.id}`}>
      <legend className="sr-only">{check.question}</legend>
      <p className="flex gap-2 font-semibold text-gray-900" aria-hidden="true">
        {index !== undefined && <span className="text-esn-secondary">Q{index + 1}.</span>}
        {check.question}
      </p>
      <div className="mt-3 grid gap-2">
        {check.choices.map((c, i) => {
          const isPicked = shown === i;
          return (
            <label
              key={i}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                isPicked && c.correct && "border-emerald-300 bg-success-soft text-emerald-950",
                isPicked && !c.correct && "border-red-200 bg-red-50 text-red-950",
                !isPicked && "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
              )}
            >
              <input
                type="radio"
                name={group}
                className="sr-only"
                checked={isPicked}
                onChange={() => {
                  setPicked(i);
                  if (c.correct) set(id, true);
                }}
              />
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", isPicked ? (c.correct ? "border-emerald-600 bg-emerald-600 text-white" : "border-red-500 bg-red-500 text-white") : "border-gray-300")} aria-hidden="true">
                {isPicked && (c.correct ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />)}
              </span>
              {c.text}
            </label>
          );
        })}
      </div>
      <div aria-live="polite">
        {choice && (
          <p className={cn("mt-3 rounded-xl px-3.5 py-2.5 text-sm", choice.correct ? "bg-success-soft text-emerald-900" : "bg-warning-soft text-[#7A3E05]")} data-testid="check-feedback">
            <strong>{choice.correct ? `Correct! +${XP.check} XP. ` : "Not quite. "}</strong>
            {choice.feedback}
            {!choice.correct && " Try another answer."}
          </p>
        )}
      </div>
    </fieldset>
  );
}

/** The optional bonus challenge, ticked by the member. */
export function BonusToggle({ missionId }: { missionId: MissionId }) {
  const { has, set } = useAcademyProgress();
  const id = `${missionId}:bonus`;
  return (
    <label className="mt-3 inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-gray-800">
      <input type="checkbox" checked={has(id)} onChange={(e) => set(id, e.target.checked)} className="h-5 w-5 rounded accent-[#D97A16]" />
      Bonus done (+{XP.bonus} XP)
    </label>
  );
}

/** "Mission accomplished": shown once everything is done, else what is left. */
export function MissionAccomplished({ mission, next }: { mission: Mission; next?: { id: string; number: string; title: string } }) {
  const { state } = useAcademyProgress();
  const p = missionProgress(state, mission);
  const o = overall(state);
  const left = p.tasksTotal - p.tasksDone + (p.checksTotal - p.checksDone);
  return (
    <section aria-labelledby="accomplished-title" className={cn("rounded-2xl border p-5 sm:p-6", p.complete ? "border-emerald-200 bg-gradient-to-br from-success-soft to-white" : "border-gray-200 bg-white")} data-testid="mission-accomplished">
      <div aria-live="polite">
        {p.complete ? (
          <>
            <p className="text-4xl" aria-hidden="true">
              {mission.badge.emoji}
            </p>
            <h2 id="accomplished-title" className="mt-2 text-xl font-bold text-gray-900">
              Mission accomplished!
            </h2>
            <p className="mt-1 text-gray-700">{mission.accomplished}</p>
            <p className="mt-2 text-sm font-semibold text-emerald-800">
              Badge earned: {mission.badge.name} · {p.xp} XP
            </p>
            {o.ready && (
              <p className="mt-3 rounded-xl bg-[#F39A3C]/15 px-3.5 py-2.5 text-sm text-gray-900">
                <Trophy className="mr-1 inline h-4 w-4 text-[#B4610E]" aria-hidden="true" />
                <strong>All five missions – you’re MESA Ready!</strong>
              </p>
            )}
          </>
        ) : (
          <>
            <h2 id="accomplished-title" className="text-lg font-bold text-gray-900">
              Almost there
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              {left} {left === 1 ? "step" : "steps"} to go: tick the practice tasks you’ve done and answer the knowledge checks. Then the {mission.badge.name} badge is yours.
            </p>
          </>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {next ? (
          <Link href={`/academy/${next.id}`} className={cn(buttonVariants({ variant: p.complete ? "default" : "outline" }), "h-auto min-h-9 whitespace-normal py-2 text-left")}>
            What’s next: Mission {next.number} – {next.title}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link href="/academy/paths" className={cn(buttonVariants({ variant: p.complete ? "default" : "outline" }), "h-auto min-h-9 whitespace-normal py-2 text-left")}>
            What’s next: choose your path
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
        <Link href="/academy" className={buttonVariants({ variant: "ghost" })}>
          All missions
        </Link>
      </div>
    </section>
  );
}

/** Marks a learning path as opened (for the landing page). */
export function PathVisit({ id }: { id: string }) {
  const { visitPath } = useAcademyProgress();
  useEffect(() => visitPath(id), [id, visitPath]);
  return null;
}

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button variant="outline" onClick={() => window.print()} data-no-print>
      <Printer className="h-4 w-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
