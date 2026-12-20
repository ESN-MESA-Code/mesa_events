import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Lightbulb, MessageSquareQuote, MonitorPlay, MousePointerClick, Users } from "lucide-react";
import { mission } from "@/lib/academy/missions";
import { BEFORE_THE_WORKSHOP, DEBRIEF, PRACTICE_SETUP, RUNNING_LATE, SCORING, SEGMENTS, SURPRISE_CHALLENGES, WORKSHOP_MINUTES } from "@/lib/academy/workshop";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles } from "@/components/academy/ui";
import { PageHeader, buttonVariants } from "@/components/ui";

export const metadata: Metadata = { title: "Workshop kit: Operation MESA – MESA Academy" };

function clock(min: number) {
  return `${Math.floor(min / 60) ? `${Math.floor(min / 60)}:` : ""}${String(min % 60).padStart(Math.floor(min / 60) ? 2 : 1, "0")}`;
}

export default function WorkshopPage() {
  const timed = SEGMENTS.map((s, i) => ({ ...s, start: SEGMENTS.slice(0, i).reduce((n, x) => n + x.minutes, 0) }));
  return (
    <div className="mx-auto max-w-4xl space-y-8 print:max-w-none">
      <PrintStyles />
      <PageHeader title="Workshop kit: Operation MESA" description={`A ${WORKSHOP_MINUTES}-minute facilitated workshop on the five missions, for small teams on phones and laptops. Everything a participant needs is also in the self-guided Academy.`}>
        <Link href="/academy/cards" className="rounded-lg px-3 py-2 text-sm font-semibold text-esn hover:bg-esn/[0.06]" data-no-print>
          Mission cards →
        </Link>
        <PrintButton label="Print the kit" />
      </PageHeader>

      <section aria-labelledby="practice-title" className="rounded-2xl border border-esn/20 bg-white p-5 shadow-card sm:p-6" data-testid="practice-setup">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="practice-title" className="text-lg font-bold text-gray-900">
              Recommended: run it on the practice site
            </h2>
            <p className="mt-1 text-[15px] text-gray-700">
              The room signs in to the staging site with their own accounts and does the real steps on demo data – the volunteer form, a receipt, a sugar note, an idea. You play the Events team and Finance there, and project the slides from presentation mode.
            </p>
          </div>
          <Link href="/academy/present" className={buttonVariants()} data-no-print>
            <MonitorPlay className="h-4 w-4" aria-hidden="true" /> Presenter view
          </Link>
        </div>
        <ul className="mt-3 space-y-1.5 text-[15px] text-gray-800">
          {PRACTICE_SETUP.map((b) => (
            <li key={b} className="flex gap-2">
              <span aria-hidden="true">☐</span>
              {b}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gray-600">No practice site at hand? The script below runs read-only on the live MESA, with the printed mission cards.</p>
      </section>

      <section aria-labelledby="schedule-title" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
        <h2 id="schedule-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Clock className="h-5 w-5 text-esn" aria-hidden="true" />
          Schedule – {WORKSHOP_MINUTES} minutes
        </h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              <th scope="col" className="py-2 pr-3 font-semibold">From</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Activity</th>
              <th scope="col" className="py-2 text-right font-semibold">Minutes</th>
            </tr>
          </thead>
          <tbody>
            {timed.map((s) => (
              <tr key={s.id} className="border-b border-gray-100">
                <td className="py-2 pr-3 tabular-nums text-gray-500">{clock(s.start)}</td>
                <td className="py-2 pr-3">
                  <a href={`#seg-${s.id}`} className="font-medium text-gray-900 hover:text-esn">
                    {s.title}
                  </a>
                </td>
                <td className="py-2 text-right tabular-nums">{s.minutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-gray-600">
          <strong>Running late?</strong> {RUNNING_LATE.join(" ")}
        </p>
      </section>

      <section aria-labelledby="before-title" className="rounded-2xl border border-[#F39A3C]/40 bg-warning-soft/50 p-5 sm:p-6">
        <h2 id="before-title" className="text-lg font-bold text-gray-900">
          Before the workshop
        </h2>
        <ul className="mt-2 space-y-1.5 text-[15px] text-gray-800">
          {BEFORE_THE_WORKSHOP.map((b) => (
            <li key={b} className="flex gap-2">
              <span aria-hidden="true">☐</span>
              {b}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gray-700">
          <strong>Safety rule:</strong> every task works read-only in the real MESA. Where a card says “open the dialog”, teams press <em>Cancel</em>. Real actions (sending sugar, proposing an idea) are each participant’s own choice.
        </p>
      </section>

      <section aria-labelledby="script-title" className="space-y-4">
        <h2 id="script-title" className="text-xl font-bold text-gray-900">
          Facilitator script
        </h2>
        {timed.map((s) => {
          const m = s.mission ? mission(s.mission) : undefined;
          return (
            <article key={s.id} id={`seg-${s.id}`} className="print-avoid scroll-mt-20 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="mr-auto text-lg font-bold text-gray-900">{s.title}</h3>
                <span className="text-sm tabular-nums text-gray-500">
                  {clock(s.start)}–{clock(s.start + s.minutes)} · {s.minutes} min
                </span>
              </header>
              {m && <p className="mt-1 text-sm text-gray-600">Objective: {m.objective}</p>}
              <div className="mt-3 grid gap-4 md:grid-cols-2 print:grid-cols-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-esn">
                    <MessageSquareQuote className="h-3.5 w-3.5" aria-hidden="true" />
                    Say
                  </p>
                  <ul className="mt-1.5 space-y-1.5 text-[15px] text-gray-800">
                    {s.say.map((l) => (
                      <li key={l}>“{l}”</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-3">
                  {s.doNow && (
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-esn">
                        <MousePointerClick className="h-3.5 w-3.5" aria-hidden="true" />
                        Teams do
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-gray-700">
                        {s.doNow.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {s.hints && (
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#9A4F06]">
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                        If a team is stuck
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-gray-700">
                        {s.hints.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
              {s.transition && <p className="mt-3 border-t border-gray-100 pt-3 text-sm italic text-gray-600">Transition: {s.transition}</p>}
              {m && (
                <p className="mt-2 text-sm" data-no-print>
                  <Link href={`/academy/${m.id}`} className="font-medium text-esn hover:underline">
                    Mission {m.number} in the Academy
                  </Link>
                  {" · "}
                  <Link href={`/academy/cards#card-${m.id}`} className="font-medium text-esn hover:underline">
                    its mission card
                  </Link>
                </p>
              )}
            </article>
          );
        })}
      </section>

      <section aria-labelledby="debrief-title" className="rounded-2xl bg-gradient-to-br from-esn to-esn-secondary p-5 text-white shadow-card sm:p-6">
        <h2 id="debrief-title" className="text-lg font-bold">
          Final debrief – one answer per team
        </h2>
        <ol className="mt-3 grid gap-3 sm:grid-cols-3 print:grid-cols-3">
          {DEBRIEF.map((q, i) => (
            <li key={q} className="rounded-xl bg-white/10 p-4 text-[17px] font-semibold">
              <span className="block text-sm font-bold text-[#F7B567]">{i + 1}</span>
              {q}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-white/85">Write the “still unclear” answers down and send them with the Feedback button – they’re the best input for the next version of MESA and of this Academy.</p>
      </section>

      <section aria-labelledby="surprise-title" className="print-break">
        <h2 id="surprise-title" className="text-xl font-bold text-gray-900">
          Surprise challenges
        </h2>
        <p className="mt-1 text-sm text-gray-600">Read one out between missions. Teams answer by showing where in MESA – the answer is folded away for you.</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2 print:grid-cols-2">
          {SURPRISE_CHALLENGES.map((c) => (
            <li key={c.title} className="print-avoid rounded-2xl border border-gray-200 bg-white p-4 shadow-card">
              <p className="font-bold text-gray-900">⚡ {c.title}</p>
              <p className="mt-1 text-[15px] text-gray-700">{c.scenario}</p>
              <details className="mt-2 text-sm print:hidden">
                <summary className="cursor-pointer font-medium text-esn">Answer</summary>
                <p className="mt-1 text-gray-700">{c.answer}</p>
              </details>
              {/* On paper the answer is always there (the kit is the facilitator's). */}
              <p className="mt-2 hidden text-sm text-gray-700 print:block">
                <strong>Answer:</strong> {c.answer}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="scoring-title" className="print-break rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
        <h2 id="scoring-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Users className="h-5 w-5 text-esn" aria-hidden="true" />
          Scoring – no points for speed
        </h2>
        <p className="mt-1 text-sm text-gray-600">Points reward finding, understanding and helping. A team that finishes last but helped two others can win.</p>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              <th scope="col" className="py-2 pr-3 font-semibold">For</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Points</th>
              <th scope="col" className="py-2 font-semibold">How</th>
            </tr>
          </thead>
          <tbody>
            {SCORING.map((s) => (
              <tr key={s.what} className="border-b border-gray-100 align-top">
                <td className="py-2 pr-3 font-medium text-gray-900">{s.what}</td>
                <td className="whitespace-nowrap py-2 pr-3">{s.points}</td>
                <td className="py-2 text-gray-700">{s.how}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mt-6 font-semibold text-gray-900">Score sheet</h3>
        <div tabIndex={0} role="region" aria-label="Score sheet" className="relative mt-2 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full min-w-[36rem] border-collapse text-center text-sm">
            <thead>
              <tr>
                <th scope="col" className="border border-gray-300 px-2 py-1.5 text-left">Team</th>
                {SCORING.map((s) => (
                  <th key={s.what} scope="col" className="border border-gray-300 px-2 py-1.5 font-semibold">
                    {s.what}
                  </th>
                ))}
                <th scope="col" className="border border-gray-300 px-2 py-1.5">Total</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  {Array.from({ length: SCORING.length + 2 }, (_, j) => (
                    <td key={j} className="h-9 border border-gray-300">
                      <span className="sr-only">empty</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
