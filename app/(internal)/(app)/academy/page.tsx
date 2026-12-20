import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Clock, FileText, Presentation, Route, Smartphone } from "lucide-react";
import { getViewer } from "@/lib/supabase/session";
import { MISSIONS } from "@/lib/academy/missions";
import { recommendedPaths } from "@/lib/academy/paths";
import { AcademyOverview } from "@/components/academy/client";
import { MODE, ModeBadge } from "@/components/academy/ui";
import type { PracticeMode } from "@/lib/academy/types";

export const metadata: Metadata = { title: "MESA Academy" };

const TOTAL = MISSIONS.reduce((n, m) => n + m.minutes, 0);

// The Academy's landing page: what it is, the self-guided welcome, progress
// and the five missions, bonus challenges, and what comes after.
export default async function AcademyPage() {
  const viewer = (await getViewer())!;
  const first = viewer.name.split(/\s+/)[0] || viewer.name;
  const paths = recommendedPaths(viewer.roles);
  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-esn via-esn to-esn-secondary px-5 py-8 text-white shadow-card sm:px-10 sm:py-12" aria-labelledby="academy-title">
        {/* The mission route: five stops, decoration only. */}
        <svg aria-hidden="true" className="pointer-events-none absolute -right-10 top-1/2 hidden h-[130%] -translate-y-1/2 opacity-90 md:block" viewBox="0 0 360 300" fill="none">
          <path d="M20 250 C 90 250, 80 170, 150 170 S 220 90, 290 90 S 340 30, 350 20" stroke="white" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
          {[
            [20, 250],
            [92, 205],
            [150, 170],
            [222, 120],
            [290, 90],
          ].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="16" fill="white" fillOpacity="0.12" />
              <circle cx={x} cy={y} r="7" fill={i === 4 ? "#F39A3C" : "white"} />
            </g>
          ))}
          <path d="M343 26 l7 -6 l2 9" stroke="#F39A3C" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="relative max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#F7B567]">Operation MESA</p>
          <h1 id="academy-title" className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
            MESA Academy
          </h1>
          <p className="mt-2 text-xl font-medium text-white/90 sm:text-2xl">Your mission. Your team. Your MESA.</p>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/85">
            Hi {first}! MESA is where ESN MESA runs its events, volunteers and money. In five short missions you’ll learn it by doing – in the real app – until you know where to go and how you can contribute.
          </p>
          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/85">
            <li className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              About {TOTAL} minutes, in as many sittings as you like
            </li>
            <li className="flex items-center gap-1.5">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              Phone or laptop
            </li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="self-title" className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="rounded-2xl border border-[#F39A3C]/40 bg-warning-soft/60 p-5 sm:p-6">
          <h2 id="self-title" className="text-lg font-bold text-gray-900">
            Couldn’t make it to the workshop? No problem.
          </h2>
          <p className="mt-1 text-[15px] text-gray-700">You can complete Operation MESA here at your own pace. Everything from the workshop is in these missions – explanations, screenshots, practice and checks with instant feedback. Your ticks are kept in this browser, so you can stop any time and continue later.</p>
          <h3 className="mt-4 font-semibold text-gray-900">You’ll learn to …</h3>
          <ul className="mt-1.5 grid gap-1.5 text-[15px] text-gray-700 sm:grid-cols-2">
            <li>✔ start from Home and never miss a deadline</li>
            <li>✔ find events and join their teams</li>
            <li>✔ work with your event team in Chat</li>
            <li>✔ get back every euro you spend for MESA</li>
            <li>✔ thank people and propose events</li>
            <li>✔ tell IT what would make MESA better</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
          <h2 className="text-lg font-bold text-gray-900">Three ways to practise</h2>
          <ul className="mt-3 space-y-3">
            {(Object.keys(MODE) as PracticeMode[]).map((m) => (
              <li key={m} className="flex flex-col items-start gap-1">
                <ModeBadge mode={m} />
                <span className="text-sm text-gray-700">{MODE[m].long}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Link
        href="/academy/big-picture"
        data-testid="big-picture-card"
        className="group flex flex-col gap-3 rounded-2xl border border-[#F39A3C]/50 bg-[#FEF3E6] p-5 transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
      >
        <span>
          <span className="block text-xs font-semibold uppercase tracking-wide text-[#9A4F06]">Start here · 5 minutes</span>
          <span className="mt-1 block text-lg font-bold text-gray-900">The big picture: one month of events</span>
          <span className="block text-sm text-gray-700">From an idea to the payout – which team does what, and when. Then the missions take you into the app.</span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-esn group-hover:underline">
          See how it works <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </span>
      </Link>

      <div>
        <AcademyOverview />
      </div>

      <section aria-labelledby="bonus-title">
        <h2 id="bonus-title" className="text-xl font-bold text-gray-900">
          Bonus challenges
        </h2>
        <p className="mt-1 text-sm text-gray-600">Optional, for extra XP – each lives at the end of its mission.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MISSIONS.map((m) => (
            <li key={m.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-card">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#B4610E]">
                Mission {m.number} bonus
              </p>
              <p className="mt-1 font-semibold text-gray-900">{m.bonus.title}</p>
              <p className="mt-1 text-sm text-gray-600">{m.bonus.text}</p>
              <Link href={`/academy/${m.id}#bonus`} className="mt-2 inline-block text-sm font-medium text-esn hover:underline">
                Go to the bonus →
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="after-title" className="grid gap-4 md:grid-cols-3">
        <h2 id="after-title" className="sr-only">
          More
        </h2>
        <Link href="/academy/paths" className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-card transition-shadow hover:shadow-card-hover">
          <Route className="h-6 w-6 text-esn" aria-hidden="true" />
          <p className="mt-2 font-bold text-gray-900">Choose your path</p>
          <p className="mt-1 text-sm text-gray-600">After the missions: {paths.map((p) => p.title).join(", ")}.</p>
        </Link>
        <Link href="/academy/guide" className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-card transition-shadow hover:shadow-card-hover">
          <FileText className="h-6 w-6 text-esn" aria-hidden="true" />
          <p className="mt-2 font-bold text-gray-900">Quick reference</p>
          <p className="mt-1 text-sm text-gray-600">The cheat sheet: three pages to keep, print or save as PDF.</p>
        </Link>
        <Link href="/academy/workshop" className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-card transition-shadow hover:shadow-card-hover">
          <Presentation className="h-6 w-6 text-esn" aria-hidden="true" />
          <p className="mt-2 font-bold text-gray-900">Running the workshop?</p>
          <p className="mt-1 text-sm text-gray-600">Facilitator script, mission cards, surprise challenges and scoring for the 40-minute Operation MESA.</p>
        </Link>
      </section>

      <p className="flex items-center gap-2 text-sm text-gray-500">
        <BookOpen className="h-4 w-4" aria-hidden="true" />
        Unfamiliar word? <Link href="/academy/glossary" className="font-medium text-esn hover:underline">The glossary</Link> explains MESA’s terms.
      </p>
    </div>
  );
}
