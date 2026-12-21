import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, Lightbulb, ShieldCheck, Smartphone, Target, Wrench } from "lucide-react";
import { MISSIONS, XP, mission as findMission, missionSections, nextMission, previousMission } from "@/lib/academy/missions";
import { scenariosOf } from "@/lib/academy/scenarios";
import { rulesInForce } from "@/lib/academy/rules";
import type { Mission, StudioId, Workflow } from "@/lib/academy/types";
import { guided } from "@/lib/academy/guide";
import { BonusToggle, KnowledgeCheck, MissionAccomplished, MissionMeter, MissionNav, MissionSectionBar, PartStatus, TaskList } from "@/components/academy/client";
import { ScenarioCard } from "@/components/academy/Scenario";
import { DescriptionStudio, IdeaStudio, ReceiptStudio, SugarStudio } from "@/components/academy/studios";
import { AnnotatedShot, Kicker, ModeBadge, Rich } from "@/components/academy/ui";
import shots from "@/lib/academy/shots.json";

export async function generateMetadata({ params }: { params: Promise<{ mission: string }> }): Promise<Metadata> {
  const m = findMission((await params).mission);
  return { title: m ? `Mission ${m.number}: ${m.title} – MESA Academy` : "MESA Academy" };
}

async function Studio({ id }: { id: StudioId }) {
  if (id === "receipt") {
    const { rules, source } = await rulesInForce();
    return <ReceiptStudio rules={rules} source={source} />;
  }
  if (id === "description") return <DescriptionStudio />;
  if (id === "idea") return <IdeaStudio />;
  return <SugarStudio />;
}

/** A label inside a part: what this block is for. */
function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h3 className={`text-xs font-bold uppercase tracking-[0.08em] text-esn ${className ?? ""}`}>{children}</h3>;
}

function WorkflowSection({ m, w, index, items }: { m: Mission; w: Workflow; index: number; items: string[] }) {
  return (
    <section id={w.id} aria-labelledby={`${w.id}-title`} className="scroll-mt-20 rounded-3xl border border-gray-200 bg-white p-5 shadow-card sm:p-7" data-testid={`workflow-${w.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Kicker className="mr-auto">
          Part {index + 1} of {m.workflows.length}
        </Kicker>
        <PartStatus items={items} />
      </div>
      <h2 id={`${w.id}-title`} className="mt-1 text-xl font-bold text-gray-900 sm:text-2xl">
        {w.title}
      </h2>

      <div className="mt-4 rounded-xl bg-esn/[0.04] px-4 py-3">
        <Label>Why it matters</Label>
        <p className="mt-1 text-[15px] text-gray-800">{w.purpose}</p>
      </div>

      <div className={w.shot ? "mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "mt-6"}>
        <div>
          <Label>How it works</Label>
          <ol className="mt-3 space-y-3">
            {w.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-esn/[0.08] text-xs font-bold text-esn" aria-hidden="true">
                  {i + 1}
                </span>
                <Rich text={s} />
              </li>
            ))}
          </ol>
          {w.phone && (
            <p className="mt-4 flex gap-2 rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-700" data-testid="phone-note">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-esn" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-gray-900">On a phone: </strong>
                <Rich text={w.phone} />
              </span>
            </p>
          )}
          {w.tip && (
            <p className="mt-4 flex gap-2 rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm text-gray-700">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#D97A16]" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-gray-900">Tip: </strong>
                <Rich text={w.tip} />
              </span>
            </p>
          )}
        </div>
        {w.shot && (
          <div className="space-y-6">
            <AnnotatedShot shot={w.shot} caption={w.title} />
            {w.shotAlt && <AnnotatedShot shot={w.shotAlt} caption={w.shotAltCaption ?? "The same on a phone"} />}
          </div>
        )}
      </div>

      <div className="mt-7 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Label className="mr-auto">Try it yourself</Label>
          <ModeBadge mode={w.practice.mode} />
        </div>
        <p className="mt-2 font-medium text-gray-900">
          <span className="text-gray-500">Scenario: </span>
          {w.practice.scenario}
        </p>
        <div className="mt-3">
          <TaskList missionId={m.id} number={m.number} workflowId={w.id} part={w.title} intro={w.purpose} outro={w.result} tasks={w.practice.tasks.map((t) => guided(m.id, w.id, t))} safety={w.practice.safety} />
        </div>
        {w.practice.safety && (
          <p className="mt-3 flex gap-2 rounded-lg bg-white px-3 py-2 text-sm text-gray-700 ring-1 ring-gray-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-esn" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Safe practice: </strong>
              <Rich text={w.practice.safety} />
            </span>
          </p>
        )}
        {w.practice.studio && (
          <div className="mt-4">
            <Studio id={w.practice.studio} />
          </div>
        )}
      </div>

      <div className={w.check ? "mt-5 grid gap-4 lg:grid-cols-2" : "mt-5"}>
        <div className="rounded-xl border border-emerald-200 bg-success-soft/60 px-4 py-3">
          <Label className="text-emerald-800">What happens next</Label>
          <p className="mt-1 text-[15px] text-gray-800">
            <Rich text={w.result} />
          </p>
        </div>
        {w.check && (
          <div>
            <Label className="mb-2">Quick check</Label>
            <KnowledgeCheck missionId={m.id} check={w.check} />
          </div>
        )}
      </div>
    </section>
  );
}

export default async function MissionPage({ params }: { params: Promise<{ mission: string }> }) {
  const m = findMission((await params).mission);
  if (!m) notFound();
  const next = nextMission(m.id);
  const prev = previousMission(m.id);
  const sections = missionSections(m);
  const scenarios = scenariosOf(m.id);
  const partTitle = (id: string) => {
    const i = m.workflows.findIndex((w) => w.id === id);
    return `Part ${i + 1} – ${m.workflows[i].title}`;
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-10">
      <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <MissionNav current={m.id} />
      </aside>

      <article className="min-w-0 space-y-8" aria-labelledby="mission-title">
        <MissionSectionBar current={m.id} />
        <header>
          <Kicker>
            Mission {m.number} of {MISSIONS.length}
          </Kicker>
          <h1 id="mission-title" className="mt-1 flex items-center gap-3 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            <span aria-hidden="true">{m.badge.emoji}</span>
            {m.title}
          </h1>
          <p className="mt-2 text-lg text-gray-600">{m.tagline}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-4 w-4" aria-hidden="true" />≈ {m.minutes} minutes
            </span>
            <span>
              Badge: <span aria-hidden="true">{m.badge.emoji}</span> {m.badge.name}
            </span>
          </p>
          <MissionMeter mission={m} />
        </header>

        <section id="briefing" aria-labelledby="briefing-title" className="scroll-mt-20 grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="rounded-2xl bg-gradient-to-br from-esn to-esn-secondary p-5 text-white shadow-card sm:p-6">
            <h2 id="briefing-title" className="text-xs font-bold uppercase tracking-[0.12em] text-[#F7B567]">
              Mission briefing
            </h2>
            <p className="mt-2 text-[17px] leading-relaxed text-white/95">
              <Rich text={m.briefing} className="[&_strong]:text-white" />
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-esn">
              <Target className="h-4 w-4" aria-hidden="true" />
              Your objective
            </h2>
            <p className="mt-2 font-semibold text-gray-900">{m.objective}</p>
            <ul className="mt-2 space-y-1 text-sm text-gray-700">
              {m.goals.map((g) => (
                <li key={g} className="flex gap-2">
                  <span className="text-esn" aria-hidden="true">
                    →
                  </span>
                  {g}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="concepts-title">
          <h2 id="concepts-title" className="text-lg font-bold text-gray-900">
            How it works: words you’ll meet
          </h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {m.concepts.map((c) => (
              <div key={c.term} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                <dt className="font-semibold text-gray-900">{c.term}</dt>
                <dd className="mt-0.5 text-sm text-gray-600">{c.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        {m.workflows.map((w, i) => (
          <WorkflowSection key={w.id} m={m} w={w} index={i} items={sections.find((x) => x.id === w.id)!.items} />
        ))}

        {scenarios.length > 0 && (
          <section id="scenarios" aria-labelledby="scenarios-title" className="scroll-mt-20">
            <h2 id="scenarios-title" className="text-xl font-bold text-gray-900">
              Scenarios: what would you do?
            </h2>
            <p className="mt-1 text-sm text-gray-600">Situations you’ll meet as a member. Practice only – nothing in MESA changes. Each one solved: +{XP.scenario} XP.</p>
            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              {scenarios.map((sc) => (
                <ScenarioCard
                  key={sc.id}
                  scenario={sc}
                  shot={sc.kind === "hotspot" ? shots[sc.shot] : undefined}
                  learn={{ href: `#${sc.learn}`, title: partTitle(sc.learn) }}
                />
              ))}
            </div>
          </section>
        )}

        <section id="checks" aria-labelledby="checks-title" className="scroll-mt-20">
          <h2 id="checks-title" className="text-xl font-bold text-gray-900">
            Knowledge check
          </h2>
          <p className="mt-1 text-sm text-gray-600">Pick an answer – you see at once why it’s right or not. Each right answer: +{XP.check} XP.</p>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            {m.checks.map((c, i) => (
              <KnowledgeCheck key={c.id} missionId={m.id} check={c} index={i} />
            ))}
          </div>
        </section>

        <section id="trouble" aria-labelledby="trouble-title" className="scroll-mt-20">
          <h2 id="trouble-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <Wrench className="h-5 w-5 text-gray-500" aria-hidden="true" />
            Stuck? Troubleshooting
          </h2>
          <div className="mt-3 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
            {m.troubleshooting.map((t) => (
              <details key={t.q} className="group px-4 py-3">
                <summary className="cursor-pointer list-none font-medium text-gray-900 marker:hidden">
                  <span className="mr-2 inline-block text-esn transition-transform group-open:rotate-90" aria-hidden="true">
                    ›
                  </span>
                  {t.q}
                </summary>
                <p className="mt-1.5 pl-5 text-sm text-gray-700">{t.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="bonus" aria-labelledby="bonus-title" className="scroll-mt-20 rounded-2xl border border-[#F39A3C]/40 bg-warning-soft/50 p-5">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#9A4F06]">Bonus challenge · optional</p>
          <h2 id="bonus-title" className="mt-1 text-lg font-bold text-gray-900">
            {m.bonus.title}
          </h2>
          <p className="mt-1 text-[15px] text-gray-700">{m.bonus.text}</p>
          {m.bonus.href && (
            <Link href={m.bonus.href} target="_blank" className="mt-1 inline-block text-sm font-medium text-esn hover:underline">
              Open in MESA (new tab) ↗
            </Link>
          )}
          <div>
            <BonusToggle missionId={m.id} />
          </div>
        </section>

        <MissionAccomplished mission={m} next={next && { id: next.id, number: next.number, title: next.title }} />

        <nav aria-label="Previous and next mission" className="flex flex-wrap justify-between gap-3 border-t border-gray-200 pt-5 text-sm" data-no-print>
          {prev ? (
            <Link href={`/academy/${prev.id}`} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Mission {prev.number}: {prev.title}
            </Link>
          ) : (
            <Link href="/academy" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Academy overview
            </Link>
          )}
          {next ? (
            <Link href={`/academy/${next.id}`} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn hover:underline">
              Mission {next.number}: {next.title}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link href="/academy/paths" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-esn hover:underline">
              Choose your path
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </nav>
      </article>
    </div>
  );
}
