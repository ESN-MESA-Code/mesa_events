"use client";

// The Academy's landing page, its live parts (app/(internal)/(app)/academy/page.tsx):
// the welcome with the one next step, and the five missions with their badges.
// Everything reads the progress in this browser (lib/academy/progress.ts); the
// server renders the "new member" state.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { MISSIONS } from "@/lib/academy/missions";
import { overall, useAcademyProgress } from "@/lib/academy/progress";
import { Button, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./client";

/** Reading the big picture. */
const BIG_PICTURE_MINUTES = 3;
const TOTAL = BIG_PICTURE_MINUTES + MISSIONS.reduce((n, m) => n + m.minutes, 0);

/** The welcome: how far you got, and the one thing to do next. */
export function AcademyHero({ first }: { first: string }) {
  const { state } = useAcademyProgress();
  const o = overall(state);
  return (
    <section className="rounded-3xl bg-gradient-to-br from-esn to-esn-secondary px-5 py-7 text-white shadow-card sm:px-8 sm:py-9" aria-labelledby="academy-title">
      <h1 id="academy-title" className="text-3xl font-extrabold tracking-tight sm:text-4xl" data-testid="academy-welcome">
        {o.ready ? `You're MESA Ready, ${first}` : o.anyStarted ? `Welcome back, ${first}` : `Welcome to MESA, ${first}`}
      </h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/90">
        {o.ready
          ? "All five missions are done. The best next step is a real one: put your name down for something this month."
          : `First see how an event works, then try MESA yourself in five short missions. It takes about ${TOTAL} minutes in all. You don't need an event of your own, and you can stop and continue whenever you like.`}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        {o.ready ? (
          <Link href="/volunteer" className={cn(buttonVariants({ size: "lg" }), "bg-white text-esn hover:bg-white/90")} data-testid="academy-start">
            Open Volunteer <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        ) : o.bigPictureFirst ? (
          <Link href="/academy/big-picture" className={cn(buttonVariants({ size: "lg" }), "bg-white text-esn hover:bg-white/90")} data-testid="academy-start">
            Start with the big picture <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        ) : (
          o.current && (
            <Link href={`/academy/${o.current.id}`} className={cn(buttonVariants({ size: "lg" }), "h-auto min-h-11 whitespace-normal bg-white py-2.5 text-left text-esn hover:bg-white/90")} data-testid="academy-start">
              {o.anyStarted ? "Continue with" : "Start"} Mission {o.current.number}: {o.current.title}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          )
        )}
        {o.anyStarted && !o.ready && (
          <div className="flex items-center gap-3 text-sm text-white/90">
            <ProgressBar value={(o.completed / MISSIONS.length) * 100} label={`${o.completed} of ${MISSIONS.length} missions done`} className="w-32" light />
            {o.completed} of {MISSIONS.length} missions
          </div>
        )}
      </div>
    </section>
  );
}

function Card({ href, emoji, title, text, current, done, status }: { href: string; emoji: string; title: string; text: string; current: boolean; done?: string; status: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-center gap-4 rounded-2xl border bg-white p-4 transition-shadow hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5",
        current ? "border-esn/40 shadow-card" : "border-gray-200"
      )}
      aria-current={current ? "step" : undefined}
    >
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl", done ? "bg-success-soft" : "bg-gray-100")} aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-snug text-gray-900">{title}</span>
        <span className="block text-sm text-gray-600">{text}</span>
        <span className="mt-1.5 block text-sm">
          {done ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <Check className="h-4 w-4" aria-hidden="true" /> {done}
            </span>
          ) : (
            <span className="text-gray-500">{status}</span>
          )}
        </span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-esn transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
    </Link>
  );
}

/** The big picture, then the five missions: what's done, where you are, what each is about. */
export function MissionJourney() {
  const { state } = useAcademyProgress();
  const o = overall(state);
  return (
    <section aria-labelledby="missions-title">
      <h2 id="missions-title" className="text-xl font-bold text-gray-900">
        Your way through MESA
      </h2>
      <ol className="mt-4 space-y-3">
        <li data-testid="big-picture-card">
          <Card
            href="/academy/big-picture"
            emoji="🗺️"
            title="First: the big picture"
            text="See how an event goes from idea to payout, and who does what."
            current={o.bigPictureFirst}
            done={o.bigPictureSeen ? "Seen" : undefined}
            status={`About ${BIG_PICTURE_MINUTES} minutes`}
          />
        </li>
        {o.per.map((p) => {
          const { mission: m } = p;
          return (
            <li key={m.id} data-testid={`mission-card-${m.id}`}>
              <Card
                href={`/academy/${m.id}`}
                emoji={m.badge.emoji}
                title={`${m.number} ${m.title}`}
                text={m.objective}
                current={!o.bigPictureFirst && o.current?.id === m.id}
                done={p.complete ? `Badge earned: ${m.badge.name}` : undefined}
                status={p.started ? `${p.itemsDone} of ${p.itemsTotal} steps done` : `About ${m.minutes} minutes`}
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Where the progress is kept, and how to clear it. */
export function StartOver() {
  const { state, reset } = useAcademyProgress();
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600" data-no-print>
      <span>Your progress is kept in this browser only. Nobody else sees it.</span>
      {state.done.length > 0 &&
        (asking ? (
          <>
            <Button size="sm" variant="destructive" onClick={() => (reset(), setAsking(false))}>
              Yes, clear it
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
              Keep it
            </Button>
          </>
        ) : (
          <button type="button" className="underline underline-offset-2 hover:text-gray-900" onClick={() => setAsking(true)}>
            Start over
          </button>
        ))}
    </div>
  );
}
