"use client";

// MESA Academy's interactive pieces: everything that reads or writes the
// progress in this browser (lib/academy/progress.ts).
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, ChevronDown, CircleCheck, CircleDashed, CircleDot, Printer, Sparkles, Trophy, X } from "lucide-react";
import { MISSIONS, XP, maxXp, missionSections } from "@/lib/academy/missions";
import { missionProgress, overall, useAcademyProgress } from "@/lib/academy/progress";
import type { Check as CheckT, Mission, MissionId, Task } from "@/lib/academy/types";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * The Academy's own navigation: what learners use, then – set apart – the
 * facilitators' workshop kit.
 */
export function AcademyNav() {
  const pathname = usePathname();
  const isMission = (p: string) => p === "/academy" || p === "/academy/complete" || MISSIONS.some((m) => p === `/academy/${m.id}`);
  const items = [
    { href: "/academy", label: "Missions", match: isMission },
    { href: "/academy/big-picture", label: "Big picture" },
    { href: "/academy/first-30-days", label: "First 30 days" },
    { href: "/academy/paths", label: "Choose your path" },
    { href: "/academy/glossary", label: "Glossary" },
    { href: "/academy/guide", label: "Quick reference" },
  ];
  const facilitator = ["/academy/workshop", "/academy/present", "/academy/cards"].some((h) => pathname.startsWith(h));
  const link = (active: boolean) =>
    cn(
      "block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "bg-esn text-white" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    );
  return (
    <nav aria-label="MESA Academy" className="relative -mx-3 mb-6 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" data-academy-nav>
      <ul className="flex w-max items-center gap-1 rounded-xl bg-white p-1 shadow-card ring-1 ring-gray-200 sm:w-auto sm:flex-wrap">
        <li className="mr-1 hidden items-center gap-1.5 pl-2 pr-1 text-sm font-bold text-esn 2xl:flex" aria-hidden="true">
          <Sparkles className="h-4 w-4 text-[#F39A3C]" />
          MESA Academy
        </li>
        {items.map((i) => {
          const active = i.match ? i.match(pathname) : pathname === i.href || pathname.startsWith(`${i.href}/`);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined} className={link(active)}>
                {i.label}
              </Link>
            </li>
          );
        })}
        <li className="ml-auto flex items-center gap-1 border-l border-gray-200 pl-1.5">
          <span className="sr-only">For facilitators:</span>
          <Link href="/academy/workshop" aria-current={facilitator ? "page" : undefined} className={cn(link(facilitator), !facilitator && "text-gray-500")} title="For facilitators of the Operation MESA workshop">
            Workshop kit
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** A progress bar with its value in words. */
export function ProgressBar({ value, label, className, light }: { value: number; label: string; className?: string; light?: boolean }) {
  return (
    <div className={className}>
      <div className={cn("h-2 overflow-hidden rounded-full", light ? "bg-white/20" : "bg-gray-200")} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", light ? "bg-[#F7B567]" : "bg-gradient-to-r from-esn to-esn-secondary")} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** Which section is being read: the last one whose top has passed a third of the window (the last one at the very bottom). */
function useCurrentSection(ids: string[]) {
  const key = ids.join(" ");
  const [cur, setCur] = useState(ids[0]);
  useEffect(() => {
    const list = key.split(" ");
    let raf = 0;
    const update = () => {
      raf = 0;
      let c = list[0];
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.34) c = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) c = list[list.length - 1];
      setCur(c);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);
  return cur;
}

type SectionState = ReturnType<typeof missionSections>[number] & { done: number; total: number };

function useSections(mission: Mission) {
  const { state } = useAcademyProgress();
  const done = new Set(state.done);
  const sections: SectionState[] = missionSections(mission).map((s) => ({ ...s, done: s.items.filter((i) => done.has(i)).length, total: s.items.length }));
  return { sections, progress: missionProgress(state, mission), overall: overall(state) };
}

function SectionIcon({ s, current, complete }: { s: SectionState; current: boolean; complete: boolean }) {
  const finished = s.total ? s.done === s.total : s.id === "accomplished" && complete;
  if (finished) return <CircleCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Done" />;
  if (s.done > 0) return <CircleDot className="h-4 w-4 shrink-0 text-[#D97A16]" aria-label="Started" />;
  if (current) return <span className="mx-[3px] h-2.5 w-2.5 shrink-0 rounded-full bg-esn" aria-hidden="true" />;
  return s.total ? <CircleDashed className="h-4 w-4 shrink-0 text-gray-400" aria-label="To do" /> : <span className="mx-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300" aria-hidden="true" />;
}

/** The mission's sections with where you are and what's done; links jump there (nothing is lost – every tick is saved at once). */
function SectionList({ sections, current, complete, onPick }: { sections: SectionState[]; current: string; complete: boolean; onPick?: () => void }) {
  return (
    <ol className="space-y-0.5">
      {sections.map((s) => {
        const here = s.id === current;
        return (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              onClick={onPick}
              aria-current={here ? "location" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                here ? "bg-esn/[0.07] font-semibold text-gray-900" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              )}
              data-testid={`section-link-${s.id}`}
            >
              <SectionIcon s={s} current={here} complete={complete} />
              <span className="min-w-0 flex-1 leading-snug">
                {s.short !== s.title && <span className="block text-[11px] font-bold uppercase tracking-wide text-gray-500">{s.short}</span>}
                <span className="block">{s.title}</span>
              </span>
              {s.total > 0 && (
                <span className="shrink-0 text-xs tabular-nums text-gray-500">
                  {s.done}/{s.total}
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The mission navigation. Desktop: a sticky sidebar – this mission's
 * sections (where you are, what's done, what's left, the check, the end),
 * then the other missions. Phones: the missions as chips; the sections follow
 * in MissionSectionBar, a one-line bar that stays on top while reading.
 */
export function MissionNav({ current }: { current: MissionId }) {
  const mission = MISSIONS.find((m) => m.id === current)!;
  const { sections, progress: p, overall: o } = useSections(mission);
  const here = useCurrentSection(sections.map((s) => s.id));
  return (
    <nav aria-label="Missions" data-no-print>
      {/* Phones and tablets: a row of numbered chips. */}
      <ol className="relative -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible lg:hidden [&::-webkit-scrollbar]:hidden">
        {o.per.map((q) => (
          <li key={q.mission.id} className="shrink-0">
            <Link
              href={`/academy/${q.mission.id}`}
              aria-current={q.mission.id === current ? "page" : undefined}
              className={cn("flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-1", q.mission.id === current ? "bg-esn text-white ring-esn" : "bg-white text-gray-700 ring-gray-200")}
            >
              {q.complete ? <Check className="h-4 w-4" aria-label="Completed:" /> : <span aria-hidden="true">{q.mission.number}</span>}
              <span className={q.mission.id === current ? "" : "sr-only"}>{q.mission.title}</span>
              {q.mission.id !== current && <span className="sr-only">Mission {q.mission.number}</span>}
            </Link>
          </li>
        ))}
      </ol>
      {/* Desktop: the sidebar. */}
      <div className="hidden lg:block" data-testid="mission-sections">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-gray-500">In this mission</p>
        <p className="mt-1 text-xs text-gray-600">
          {p.itemsDone} of {p.itemsTotal} steps{p.complete ? " · badge earned" : ""}
        </p>
        <ProgressBar value={Math.round((p.itemsDone / p.itemsTotal) * 100)} label={`Mission ${mission.number} progress`} className="mb-3 mt-1.5" />
        <SectionList sections={sections} current={here} complete={p.complete} />
        <p className="mt-2 flex gap-3 px-2.5 text-xs">
          <a href="#trouble" className="text-gray-500 hover:text-gray-900 hover:underline">
            Troubleshooting
          </a>
          <a href="#bonus" className="text-gray-500 hover:text-gray-900 hover:underline">
            Bonus
          </a>
        </p>
        <p className="mb-2 mt-6 text-xs font-bold uppercase tracking-[0.08em] text-gray-500">All missions</p>
        <ol className="flex gap-1.5">
          {o.per.map((q) => (
            <li key={q.mission.id}>
              <Link
                href={`/academy/${q.mission.id}`}
                aria-current={q.mission.id === current ? "page" : undefined}
                title={`Mission ${q.mission.number}: ${q.mission.title}`}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  q.mission.id === current ? "bg-esn text-white ring-esn" : q.complete ? "bg-success-soft text-emerald-800 ring-emerald-200" : "bg-white text-gray-600 ring-gray-200 hover:ring-gray-300"
                )}
              >
                {q.complete && q.mission.id !== current ? <Check className="h-4 w-4" aria-hidden="true" /> : <span aria-hidden="true">{q.mission.number}</span>}
                <span className="sr-only">
                  Mission {q.mission.number}: {q.mission.title}
                  {q.complete ? " (completed)" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <Link href="/academy" className="mt-3 inline-block text-sm text-gray-600 hover:text-gray-900 hover:underline">
          ← Academy home
        </Link>
      </div>
    </nav>
  );
}

/** Phones and tablets: where you are in the mission, in one line on top; tap it for every section. */
export function MissionSectionBar({ current }: { current: MissionId }) {
  const mission = MISSIONS.find((m) => m.id === current)!;
  const { sections, progress: p } = useSections(mission);
  const here = useCurrentSection(sections.map((s) => s.id));
  const [open, setOpen] = useState(false);
  const s = sections.find((x) => x.id === here) ?? sections[0];
  const listId = useId();
  return (
    <div className="sticky top-0 z-20 -mx-3 border-b border-gray-200 bg-[var(--background)]/95 px-3 py-1.5 backdrop-blur lg:hidden" data-no-print data-testid="mission-section-bar">
      <button
        type="button"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        aria-controls={listId}
        className="flex min-h-10 w-full items-center gap-2 rounded-lg text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="shrink-0 text-xs font-bold text-esn-secondary">{mission.number}</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-gray-900">
          {s.short !== s.title ? `${s.short}: ` : ""}
          {s.title}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-gray-500">
          {p.itemsDone}/{p.itemsTotal}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-500 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
        <span className="sr-only">{open ? "Hide" : "Show"} the mission’s sections</span>
      </button>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
        <div className="h-full bg-esn" style={{ width: `${Math.round((p.itemsDone / p.itemsTotal) * 100)}%` }} />
      </div>
      {open && (
        <div id={listId} className="absolute inset-x-3 top-full mt-1 max-h-[65vh] overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 shadow-xl">
          <SectionList sections={sections} current={here} complete={p.complete} onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/** A part's own progress, beside its title. */
export function PartStatus({ items }: { items: string[] }) {
  const { has } = useAcademyProgress();
  if (!items.length) return null;
  const done = items.filter(has).length;
  return done === items.length ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-emerald-800" data-testid="part-status">
      <Check className="h-3.5 w-3.5" aria-hidden="true" /> Done
    </span>
  ) : (
    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-gray-600" data-testid="part-status">
      {done} of {items.length} done
    </span>
  );
}

/** The mission's own progress line under its title; remembers it as the last one opened. */
export function MissionMeter({ mission }: { mission: Mission }) {
  const { state, visit } = useAcademyProgress();
  useEffect(() => visit(mission.id), [mission.id, visit]);
  const p = missionProgress(state, mission);
  const total = p.itemsTotal;
  const done = p.itemsDone;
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
  const begin = () =>
    start({
      mission: missionId,
      number,
      workflow: workflowId,
      part,
      intro,
      outro,
      tasks: tasks.map(({ id, text, href, ask, tell, spot, phone }) => ({ id, text, href, ask, tell, spot, phone })),
      safety,
      doneBefore: tasks.filter((t) => has(`${missionId}:${workflowId}:${t.id}`)).length,
    });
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
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", isPicked ? (c.correct ? "border-emerald-600 bg-emerald-700 text-white" : "border-red-500 bg-red-500 text-white") : "border-gray-300")} aria-hidden="true">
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

/**
 * The end of a mission: the badge and what it means once everything is done
 * (with the way to the MESA Ready page after the fifth); before that, what is
 * still open, section by section, each a link.
 */
export function MissionAccomplished({ mission, next }: { mission: Mission; next?: { id: string; number: string; title: string } }) {
  const { state } = useAcademyProgress();
  const p = missionProgress(state, mission);
  const o = overall(state);
  const done = new Set(state.done);
  const open = missionSections(mission)
    .map((s) => ({ ...s, left: s.items.filter((i) => !done.has(i)).length }))
    .filter((s) => s.left > 0);
  const nextOpen = o.per.find((q) => !q.complete && q.mission.id !== mission.id)?.mission;
  return (
    <section id="accomplished" aria-labelledby="accomplished-title" className={cn("scroll-mt-20 rounded-2xl border p-5 sm:p-6", p.complete ? "border-emerald-200 bg-gradient-to-br from-success-soft to-white" : "border-gray-200 bg-white")} data-testid="mission-accomplished">
      <div aria-live="polite">
        {p.complete ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span className="academy-earn flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-4xl shadow-card ring-1 ring-emerald-200" aria-hidden="true">
              {mission.badge.emoji}
            </span>
            <div className="min-w-0">
              <h2 id="accomplished-title" className="text-xl font-bold text-gray-900">
                Mission accomplished!
              </h2>
              <p className="mt-1 text-gray-700">{mission.accomplished}</p>
              <p className="mt-2 text-sm text-emerald-900">
                <strong>Badge earned: {mission.badge.name}.</strong> {mission.badge.meaning} <span className="whitespace-nowrap">· {p.xp} XP</span>
              </p>
              {!p.allDone && open.length > 0 && (
                <p className="mt-2 text-sm text-gray-700">
                  New since you earned it:{" "}
                  {open.map((s, i) => (
                    <span key={s.id}>
                      {i > 0 && ", "}
                      <a href={`#${s.id}`} className="font-medium text-esn hover:underline">
                        {s.title}
                      </a>
                    </span>
                  ))}{" "}
                  – optional, for XP.
                </p>
              )}
              {o.ready && (
                <p className="academy-rise mt-4 rounded-xl bg-[#F39A3C]/15 px-4 py-3 text-sm text-gray-900" data-testid="mission-ready">
                  <Trophy className="mr-1 inline h-4 w-4 text-[#B4610E]" aria-hidden="true" />
                  <strong>All five missions – you’re MESA Ready.</strong> You’re not just finished with onboarding: you’re part of MESA now.
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <h2 id="accomplished-title" className="text-lg font-bold text-gray-900">
              Almost there: {p.itemsTotal - p.itemsDone} {p.itemsTotal - p.itemsDone === 1 ? "step" : "steps"} to the {mission.badge.name} badge
            </h2>
            <ul className="mt-2 space-y-1 text-sm">
              {open.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-esn hover:underline">
                    {s.short !== s.title ? `${s.short}: ` : ""}
                    {s.title}
                  </a>
                  <span className="text-gray-500"> – {s.left} left</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {o.ready ? (
          <Link href="/academy/complete" className={buttonVariants()} data-testid="to-complete">
            <Trophy className="h-4 w-4" aria-hidden="true" /> See your MESA Ready page
          </Link>
        ) : p.complete && nextOpen ? (
          <Link href={`/academy/${nextOpen.id}`} className={cn(buttonVariants(), "h-auto min-h-9 whitespace-normal py-2 text-left")}>
            What’s next: Mission {nextOpen.number} – {nextOpen.title}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : next ? (
          <Link href={`/academy/${next.id}`} className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-9 whitespace-normal py-2 text-left")}>
            What’s next: Mission {next.number} – {next.title}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link href="/academy/paths" className={cn(buttonVariants({ variant: "outline" }), "h-auto min-h-9 whitespace-normal py-2 text-left")}>
            What’s next: choose your path
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
        <Link href="/academy" className={buttonVariants({ variant: "ghost" })}>
          Academy home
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
