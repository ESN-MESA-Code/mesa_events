"use client";

// The MESA Ready page (/academy/complete): after the fifth mission, not a
// certificate but a welcome – the badges, what you can do now, one real next
// step in MESA, your paths, and the invitation to take part. Nothing is
// shared or published; it reads only the progress in this browser.
import Link from "next/link";
import { ArrowRight, CalendarCheck, Heart, Lightbulb, MessageSquareText, Users } from "lucide-react";
import { overall, useAcademyProgress } from "@/lib/academy/progress";
import { buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./client";

export interface PathLink {
  id: string;
  title: string;
  emoji: string;
  forWho: string;
}

const TAKE_PART = [
  { icon: Users, title: "Help at an event", text: "Home → Help wanted lists events, office hours and Stammtisch that still need someone.", href: "/", cta: "Open Home" },
  { icon: Lightbulb, title: "Bring an idea", text: "Next month’s events start as members’ ideas – you’d be its OC.", href: "/ideas", cta: "Open Ideas" },
  { icon: Heart, title: "Thank someone", text: "A specific sugar note to a member or a whole team.", href: "/sugar/new", cta: "Write a note" },
  { icon: MessageSquareText, title: "Make MESA better", text: "Something confusing in the app? The Feedback button goes straight to IT.", href: null, cta: null },
];

export function Completion({ first, paths }: { first: string; paths: PathLink[] }) {
  const { state } = useAcademyProgress();
  const o = overall(state);

  if (!o.ready)
    return (
      <div className="mx-auto max-w-2xl space-y-6" data-testid="complete-not-yet">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-esn-secondary">MESA Ready</p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Almost there, {first}</h1>
          <p className="mt-2 text-gray-700">This page opens up when all five missions are done. Here’s what’s left:</p>
        </header>
        <ProgressBar value={o.percent} label={`Academy progress: ${o.percent} %`} />
        <ul className="space-y-2">
          {o.per
            .filter((p) => !p.complete)
            .map((p) => (
              <li key={p.mission.id}>
                <Link href={`/academy/${p.mission.id}`} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 hover:border-esn/30">
                  <span aria-hidden="true">{p.mission.badge.emoji}</span>
                  <span className="min-w-0 flex-1 font-medium text-gray-900">
                    Mission {p.mission.number}: {p.mission.title}
                  </span>
                  <span className="text-sm text-gray-500">
                    {p.itemsDone} of {p.itemsTotal}
                  </span>
                  <ArrowRight className="h-4 w-4 text-esn" aria-hidden="true" />
                </Link>
              </li>
            ))}
        </ul>
      </div>
    );

  return (
    <div className="space-y-10" data-testid="complete-ready">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-esn to-esn-secondary px-5 py-9 text-white shadow-card sm:px-10 sm:py-12" aria-labelledby="ready-title">
        <p className="academy-rise text-sm font-semibold uppercase tracking-[0.14em] text-[#F7B567]">MESA Ready · {first}</p>
        <h1 id="ready-title" className="academy-rise mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          You’re not just finished with onboarding. You’re now part of MESA.
        </h1>
        <p className="academy-rise mt-4 max-w-2xl text-[15px] leading-relaxed text-white/90">
          Five missions, five badges, {o.xp} XP. You know where things are, how a month of events works, and how you can contribute. What happens next is up to you – and the people you’ll meet.
        </p>
        <ul className="mt-7 flex flex-wrap gap-3" aria-label="Your badges">
          {o.per.map((p, i) => (
            <li key={p.mission.id} className="academy-earn flex items-center gap-2 rounded-full bg-white/12 py-1.5 pl-1.5 pr-3.5 text-sm font-semibold ring-1 ring-white/20" style={{ animationDelay: `${150 + i * 90}ms` }}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg" aria-hidden="true">
                {p.mission.badge.emoji}
              </span>
              {p.mission.badge.name}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="learned-title" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
          <h2 id="learned-title" className="text-lg font-bold text-gray-900">
            What you can do now
          </h2>
          <ul className="mt-3 space-y-3">
            {o.per.map((p) => (
              <li key={p.mission.id} className="flex gap-3 text-[15px] text-gray-800">
                <span className="mt-0.5 text-lg" aria-hidden="true">
                  {p.mission.badge.emoji}
                </span>
                <span>
                  {p.mission.badge.meaning}{" "}
                  <Link href={`/academy/${p.mission.id}`} className="whitespace-nowrap text-sm text-esn hover:underline">
                    Mission {p.mission.number}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="next-title" className="flex flex-col rounded-2xl border border-esn/20 bg-esn/[0.03] p-5 sm:p-6">
          <h2 id="next-title" className="text-lg font-bold text-gray-900">
            Your next step in MESA
          </h2>
          <p className="mt-2 text-[15px] text-gray-800">Put your name down for one thing this month: an open slot in Help wanted, an office hour or Stammtisch, or the volunteer form when it’s open.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/" className={buttonVariants()} data-testid="complete-next">
              Open Help wanted on Home <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/volunteer" className={buttonVariants({ variant: "outline" })}>
              Volunteer
            </Link>
          </div>
          <Link href="/academy/first-30-days" className="mt-5 flex items-center gap-2 text-sm font-semibold text-esn hover:underline">
            <CalendarCheck className="h-4 w-4" aria-hidden="true" /> Your first 30 days: small steps, no deadlines
          </Link>
        </section>
      </div>

      {paths.length > 0 && (
        <section aria-labelledby="paths-title">
          <h2 id="paths-title" className="text-lg font-bold text-gray-900">
            Your path from here
          </h2>
          <p className="mt-0.5 text-sm text-gray-600">Picked for your roles in MESA. A path supplements your team’s own briefing.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {paths.map((p) => (
              <li key={p.id}>
                <Link href={`/academy/paths/${p.id}`} className="flex h-full gap-3 rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-card-hover">
                  <span className="text-2xl" aria-hidden="true">
                    {p.emoji}
                  </span>
                  <span>
                    <span className="block font-semibold text-gray-900">{p.title}</span>
                    <span className="block text-sm text-gray-600">{p.forWho}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="community-title">
        <h2 id="community-title" className="text-lg font-bold text-gray-900">
          Be part of the community
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TAKE_PART.map((t) => (
            <li key={t.title} className={cn("flex flex-col rounded-xl border border-gray-200 bg-white p-4")}>
              <t.icon className="h-5 w-5 text-esn" aria-hidden="true" />
              <p className="mt-2 font-semibold text-gray-900">{t.title}</p>
              <p className="mt-0.5 flex-1 text-sm text-gray-600">{t.text}</p>
              {t.href && (
                <Link href={t.href} className="mt-2 text-sm font-semibold text-esn hover:underline">
                  {t.cta} →
                </Link>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-gray-500">Your badges live in this browser only. Nothing is shared or published.</p>
      </section>
    </div>
  );
}
