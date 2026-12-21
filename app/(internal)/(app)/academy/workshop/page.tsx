import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Clock, FileText, Lightbulb, MonitorPlay, Projector, UserCog, Users } from "lucide-react";
import { STAGES, missionNumber, type Stage } from "@/lib/academy/presentation";
import { AFTERWARDS, BEFORE_THE_WORKSHOP, EQUIPMENT, FALLBACK, ONE_SCREEN, ON_THE_DAY, RUNNING_LATE, SCORING, SURPRISE_CHALLENGES, WORKSHOP_MINUTES } from "@/lib/academy/workshop";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles } from "@/components/academy/ui";
import { PageHeader, buttonVariants } from "@/components/ui";

export const metadata: Metadata = { title: "Workshop kit: Operation MESA – MESA Academy" };

// The facilitator's preparation and print page. During the workshop they work
// from the presenter view (/academy/present); the script printed here is the
// same one (lib/academy/presentation.ts), as a paper backup.

function clock(min: number) {
  return `${Math.floor(min / 60) ? `${Math.floor(min / 60)}:` : ""}${String(min % 60).padStart(Math.floor(min / 60) ? 2 : 1, "0")}`;
}

const timed = STAGES.map((s, i) => ({ ...s, start: STAGES.slice(0, i).reduce((n, x) => n + x.minutes, 0) }));

function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="mt-2 space-y-1.5 text-[15px] text-gray-800">
      {items.map((b) => (
        <li key={b} className="flex gap-2">
          <span aria-hidden="true">☐</span>
          {b}
        </li>
      ))}
    </ul>
  );
}

function Section({ id, title, icon: Icon, children, className = "" }: { id: string; title: string; icon?: typeof Clock; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={`${id}-title`} className={`rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6 ${className}`} data-testid={id}>
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-bold text-gray-900">
        {Icon && <Icon className="h-5 w-5 text-esn" aria-hidden="true" />}
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One stage of the script, as on paper: what the room does, what you say, what you click. */
function ScriptStage({ s }: { s: Stage & { start: number } }) {
  const n = missionNumber(s.mission);
  return (
    <article className="print-avoid border-t border-gray-200 pt-4 first:border-t-0 first:pt-0">
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="mr-auto font-bold text-gray-900">
          {s.part && n && <span className="font-semibold text-esn">Mission {n} · {s.part} – </span>}
          {s.title}
        </h3>
        <span className="text-sm tabular-nums text-gray-500">{s.minutes ? `${clock(s.start)}–${clock(s.start + s.minutes)} · ${s.minutes} min` : "before / after"}</span>
      </header>
      <div className="mt-2 grid gap-3 text-sm text-gray-800 md:grid-cols-2 print:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-esn">Say</p>
          <ul className="list-disc space-y-1 pl-5">
            {s.say.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {s.tasks.length > 0 && (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-esn">The room does (on the slide)</p>
              <ol className="list-decimal space-y-1 pl-5">
                {s.tasks.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ol>
            </>
          )}
        </div>
        <div className="space-y-2">
          {s.play && (
            <>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-esn">
                <UserCog className="h-3.5 w-3.5" aria-hidden="true" /> You play the {s.play.as} – projector on the app
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                {s.play.steps.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ol>
            </>
          )}
          {s.hints && (
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#9A4F06]">
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> If a team is stuck
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {s.hints.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Script() {
  return (
    <div className="mt-4 space-y-4">
      {timed.map((s) => (
        <ScriptStage key={s.key} s={s} />
      ))}
    </div>
  );
}

function Challenges() {
  return (
    <ul className="mt-4 grid gap-3 md:grid-cols-2 print:grid-cols-2">
      {SURPRISE_CHALLENGES.map((c) => (
        <li key={c.title} className="print-avoid rounded-xl border border-gray-200 p-4">
          <p className="font-bold text-gray-900">⚡ {c.title}</p>
          <p className="mt-1 text-[15px] text-gray-700">{c.scenario}</p>
          <p className="mt-2 text-sm text-gray-700">
            <strong>Answer:</strong> {c.answer}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function WorkshopPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 print:max-w-none">
      <PrintStyles />
      <PageHeader
        title="Workshop kit: Operation MESA"
        description={`Prepare and print the ${WORKSHOP_MINUTES}-minute workshop here. During the workshop you work from the presenter view – the same script, with the clock and Next.`}
      >
        <PrintButton label="Print the kit" />
        <Link href="/academy/present" className={buttonVariants()} data-no-print data-testid="start-presenter">
          <MonitorPlay className="h-4 w-4" aria-hidden="true" /> Presenter view
        </Link>
      </PageHeader>

      <Section id="equipment" title="What you need: a laptop and one projector" icon={Projector}>
        <dl className="mt-3 space-y-3 text-[15px]">
          {EQUIPMENT.map((e) => (
            <div key={e.what}>
              <dt className="font-semibold text-gray-900">{e.what}</dt>
              <dd className="text-gray-700">{e.how}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">{ONE_SCREEN}</p>
      </Section>

      <Section id="practice-setup" title="Checklist" icon={CalendarCheck}>
        <h3 className="mt-3 font-semibold text-gray-900">The week before</h3>
        <Checklist items={BEFORE_THE_WORKSHOP} />
        <h3 className="mt-4 font-semibold text-gray-900">On the day</h3>
        <Checklist items={ON_THE_DAY} />
        <h3 className="mt-4 font-semibold text-gray-900">Afterwards</h3>
        <Checklist items={AFTERWARDS} />
      </Section>

      <Section id="schedule" title={`Schedule – ${WORKSHOP_MINUTES} minutes`} icon={Clock}>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-gray-500">
              <th scope="col" className="py-2 pr-3 font-semibold">From</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Stage</th>
              <th scope="col" className="py-2 pr-3 font-semibold">You play</th>
              <th scope="col" className="py-2 text-right font-semibold">Minutes</th>
            </tr>
          </thead>
          <tbody>
            {timed
              .filter((s) => s.minutes > 0)
              .map((s) => (
                <tr key={s.key} className="border-b border-gray-100">
                  <td className="py-2 pr-3 tabular-nums text-gray-500">{clock(s.start)}</td>
                  <td className="py-2 pr-3 font-medium text-gray-900">{s.title}</td>
                  <td className="py-2 pr-3 text-gray-600">{s.play?.as ?? "–"}</td>
                  <td className="py-2 text-right tabular-nums">{s.minutes}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-gray-600">
          <strong>Running late?</strong> {RUNNING_LATE.join(" ")}
        </p>
      </Section>

      <Section id="script" title="The script on paper" icon={FileText} className="print-break">
        <p className="mt-1 text-sm text-gray-600">The presenter view shows this stage by stage. Print it as a backup – or to read through before.</p>
        <details className="mt-3 print:hidden">
          <summary className="cursor-pointer font-medium text-esn">Show the whole script</summary>
          <Script />
        </details>
        <div className="hidden print:block">
          <Script />
        </div>
      </Section>

      <Section id="surprise" title="Surprise challenges" className="print-break">
        <p className="mt-1 text-sm text-gray-600">In the presenter view you show one on the slides between missions, and its answer afterwards.</p>
        <details className="mt-3 print:hidden">
          <summary className="cursor-pointer font-medium text-esn">Show the challenges and answers</summary>
          <Challenges />
        </details>
        <div className="hidden print:block">
          <Challenges />
        </div>
      </Section>

      <Section id="scoring" title="Scoring – no points for speed" icon={Users} className="print-break">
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
      </Section>

      <Section id="fallback" title="Without the practice site">
        <p className="mt-2 text-[15px] text-gray-700">{FALLBACK}</p>
        <p className="mt-2 text-sm" data-no-print>
          <Link href="/academy/cards" className="font-medium text-esn hover:underline">
            The read-only mission cards →
          </Link>
        </p>
      </Section>
    </div>
  );
}
