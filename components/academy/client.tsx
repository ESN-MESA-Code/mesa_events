"use client";

// MESA Academy's interactive pieces: everything that reads or writes the
// progress in this browser (lib/academy/progress.ts).
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Printer } from "lucide-react";
import { MISSIONS, partItems } from "@/lib/academy/missions";
import { BIG_PICTURE, missionProgress, nextPart, overall, useAcademyProgress } from "@/lib/academy/progress";
import { read, type Step } from "@/lib/academy/store";
import type { Mission, MissionId, Part } from "@/lib/academy/types";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

/** The Academy's own navigation: what learners use, then – set apart – the facilitators' workshop kit. */
export function AcademyNav() {
  const pathname = usePathname();
  const items = [
    { href: "/academy", label: "Start", match: (p: string) => p === "/academy" || MISSIONS.some((m) => p === `/academy/${m.id}`) },
    { href: "/academy/big-picture", label: "Big picture" },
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
    <nav aria-label="MESA Academy" className="mb-6" data-no-print data-academy-nav>
      {/* Phones swipe; from 640 px it wraps (a hidden scrollbar on a laptop is the same as missing). */}
      <ul className="relative -mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:rounded-xl sm:border sm:border-gray-200 sm:bg-white sm:p-1.5 [&::-webkit-scrollbar]:hidden">
        {items.map((i) => {
          const active = i.match ? i.match(pathname) : pathname.startsWith(i.href);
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

/** How far this mission is, under its title; remembers it as the last one opened. */
export function MissionMeter({ missionId }: { missionId: MissionId }) {
  const { state, visit } = useAcademyProgress();
  useEffect(() => visit(missionId), [missionId, visit]);
  const m = MISSIONS.find((x) => x.id === missionId)!;
  const p = missionProgress(state, m);
  return (
    <div className="mt-4 flex items-center gap-3 text-sm text-gray-600" data-testid="mission-meter">
      <ProgressBar value={Math.round((p.itemsDone / p.itemsTotal) * 100)} label={`Mission ${m.number} progress`} className="w-40" />
      <span>
        {p.itemsDone} of {p.itemsTotal} steps
      </span>
    </div>
  );
}

/** On the big picture: remembers that this browser has seen it, so the Academy goes on to the missions. */
export function SeenBigPicture() {
  const { set } = useAcademyProgress();
  useEffect(() => set(BIG_PICTURE, true), [set]);
  return null;
}

/** On a mission, for whoever skipped the big picture and hasn't started: it comes first. */
export function BigPictureFirst() {
  const { state } = useAcademyProgress();
  if (!overall(state).bigPictureFirst) return null;
  return (
    <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-[15px] text-gray-900" data-testid="big-picture-first">
      New here? The missions make more sense once you&apos;ve seen how an event works.{" "}
      <Link href="/academy/big-picture" className="font-semibold text-esn underline underline-offset-2">
        Start with the big picture
      </Link>
    </p>
  );
}

/**
 * One part of a mission, folded to its title. The first unfinished part is
 * open when the page loads, and a link to a part (#hand-in) opens it. Members
 * fold and unfold the others as they like.
 */
export function PartFold({ missionId, part, index, children }: { missionId: MissionId; part: Pick<Part, "id" | "title">; index: number; children: React.ReactNode }) {
  const { has } = useAcademyProgress();
  const mission = MISSIONS.find((m) => m.id === missionId)!;
  // Before the browser's progress is known (and without JavaScript) the first part is open.
  const [open, setOpen] = useState(index === 0);
  useEffect(() => {
    const target = () => window.location.hash.slice(1);
    const show = () => document.getElementById(part.id)?.scrollIntoView();
    // Only on arrival, from the stored progress: a part must not fold itself while someone is doing it.
    const arrival = requestAnimationFrame(() => {
      const linked = mission.parts.find((p) => p.id === target());
      setOpen((linked ?? nextPart(read(), mission) ?? mission.parts[0]).id === part.id);
      if (linked?.id === part.id) requestAnimationFrame(show);
    });
    const onHash = () => {
      if (target() !== part.id) return;
      setOpen(true);
      // Once it has unfolded: the browser scrolled while it was still closed.
      requestAnimationFrame(show);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      cancelAnimationFrame(arrival);
      window.removeEventListener("hashchange", onHash);
    };
  }, [mission, part.id]);
  const items = partItems(mission, part.id);
  const left = items.filter((i) => !has(i)).length;
  const next = mission.parts[index + 1];
  return (
    <section id={part.id} aria-labelledby={`${part.id}-title`} className="scroll-mt-4 rounded-2xl border border-gray-200 bg-white shadow-card" data-testid={`part-${part.id}`}>
      <h2 id={`${part.id}-title`}>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={`${part.id}-body`}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6"
          data-testid={`part-toggle-${part.id}`}
        >
          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold", left ? "bg-esn/[0.08] text-esn" : "bg-emerald-700 text-white")} aria-hidden="true">
            {left ? index + 1 : <Check className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1 text-lg font-bold leading-snug text-gray-900">
            {part.title}
            {!left && <span className="sr-only"> (done)</span>}
          </span>
          <ChevronDown className={cn("h-5 w-5 shrink-0 text-gray-500 transition-transform motion-reduce:transition-none", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h2>
      <div id={`${part.id}-body`} hidden={!open} className="px-4 pb-5 sm:px-6 sm:pb-6">
        {children}
        {!left && (
          <a href={next ? `#${next.id}` : "#end"} className={cn(buttonVariants({ size: "sm" }), "mt-5 h-auto min-h-9 whitespace-normal py-2 text-left")} data-testid="next-part">
            {next ? `Next: ${next.title}` : "To the end of the mission"}
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}

/** Starts the part in the guide, which takes over from here: its task in MESA, then its question. */
export function StartPart({ missionId, part }: { missionId: MissionId; part: Pick<Part, "id" | "title" | "tasks" | "check"> }) {
  const { has, start } = useAcademyProgress();
  const mission = MISSIONS.find((m) => m.id === missionId)!;
  const steps: Step[] = [
    ...part.tasks.flatMap(({ id, text, href, spot, ask }) => (ask ? [{ id: `${missionId}:${part.id}:${id}`, text, href, spot, ask }] : [])),
    { id: `${missionId}:${part.check.id}`, ask: { kind: "choice", question: part.check.question, choices: part.check.choices } },
  ];
  const open = steps.findIndex((s) => !has(s.id));
  const done = open < 0;
  const at = done ? 0 : open;
  const following = mission.parts[mission.parts.findIndex((p) => p.id === part.id) + 1];
  const begin = () => start({ v: 2, mission: missionId, number: mission.number, part: part.id, title: part.title, steps, at, next: following && { id: following.id, title: following.title } });
  const href = steps[at].href;
  const className = buttonVariants(done ? { size: "sm", variant: "ghost" } : {});
  const label = done ? "Do it again" : at > 0 ? "Continue" : steps.length === 1 ? "Answer the question" : href ? "Try it in MESA" : "Try it";
  const testId = `start-${part.id}`;
  if (href)
    return (
      <Link href={href} onClick={begin} className={className} data-testid={testId}>
        {label}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    );
  return (
    <button
      type="button"
      onClick={() => {
        begin();
        // It opens on this page: the keyboard and screen readers go on in it.
        requestAnimationFrame(() => document.querySelector<HTMLElement>("section[data-mission-bar]")?.focus({ preventScroll: true }));
      }}
      className={className}
      data-testid={testId}
    >
      {label}
    </button>
  );
}

/** The end of a mission: done, or which parts are still open; then the way on. */
export function MissionEnd({ missionId }: { missionId: MissionId }) {
  const { state } = useAcademyProgress();
  const mission: Mission = MISSIONS.find((m) => m.id === missionId)!;
  const p = missionProgress(state, mission);
  const o = overall(state);
  const done = new Set(state.done);
  const open = mission.parts.filter((x) => partItems(mission, x.id).some((i) => !done.has(i)));
  const next = o.per.find((q) => !q.complete && q.mission.id !== missionId)?.mission;
  // Before anything is done there is nothing to say yet.
  if (!p.started && !p.complete) return null;
  return (
    <section id="end" aria-labelledby="end-title" className={cn("scroll-mt-4 rounded-2xl border p-5 sm:p-6", p.complete ? "border-emerald-200 bg-success-soft" : "border-gray-200 bg-white")} data-testid="mission-end">
      <h2 id="end-title" className="text-lg font-bold text-gray-900" aria-live="polite">
        {p.complete ? `Mission ${mission.number} done` : "Still open in this mission"}
      </h2>
      {!p.complete && (
        <ul className="mt-2 space-y-1 text-[15px]">
          {open.map((x) => (
            <li key={x.id}>
              <a href={`#${x.id}`} className="text-esn underline underline-offset-2">
                {x.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {p.complete && (
        <div className="mt-4 flex flex-wrap gap-2">
          {next && (
            <Link href={`/academy/${next.id}`} className={cn(buttonVariants(), "h-auto min-h-9 whitespace-normal py-2 text-left")} data-testid="next-mission">
              Mission {next.number}: {next.title}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          )}
          <Link href="/academy" className={buttonVariants({ variant: next ? "ghost" : "default" })}>
            {o.ready ? "All five done. Back to the Academy" : "All missions"}
          </Link>
        </div>
      )}
    </section>
  );
}

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button variant="outline" onClick={() => window.print()} data-no-print>
      <Printer className="h-4 w-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
