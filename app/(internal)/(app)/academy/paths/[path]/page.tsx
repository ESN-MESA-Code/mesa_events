import type { Metadata } from "next";
import Link from "next/link";
import { MISSIONS } from "@/lib/academy/missions";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, MessageCircleQuestion } from "lucide-react";
import { PATHS } from "@/lib/academy/paths";
import { rulesInForce } from "@/lib/academy/rules";
import type { StudioId } from "@/lib/academy/types";
import { PathVisit } from "@/components/academy/client";
import { DescriptionStudio, IdeaStudio, ReceiptStudio, SugarStudio } from "@/components/academy/studios";
import { AnnotatedShot, Kicker, ModeBadge, Rich } from "@/components/academy/ui";

export async function generateMetadata({ params }: { params: Promise<{ path: string }> }): Promise<Metadata> {
  const { path } = await params;
  const p = PATHS.find((x) => x.id === path);
  return { title: p ? `${p.title} path – MESA Academy` : "MESA Academy" };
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

export default async function PathPage({ params }: { params: Promise<{ path: string }> }) {
  const { path } = await params;
  const p = PATHS.find((x) => x.id === path);
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-4xl space-y-6" aria-labelledby="path-title">
      <PathVisit id={p.id} />
      <Link href="/academy/paths" className="inline-flex items-center gap-1 text-sm font-medium text-esn hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All paths
      </Link>
      <header>
        <Kicker>Choose your path</Kicker>
        <h1 id="path-title" className="mt-1 flex items-center gap-3 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
          <span aria-hidden="true">{p.emoji}</span>
          {p.title}
        </h1>
        <p className="mt-2 text-lg text-gray-600">{p.intro}</p>
        {p.start && (
          <Link href={p.start.href} target="_blank" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-esn hover:underline">
            Where it starts in MESA: {p.start.label}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </header>
      {p.shot && <AnnotatedShot shot={p.shot} caption={p.title} />}
      {p.topics.map((t, i) => (
        <section key={t.title} aria-labelledby={`topic-${i}`} className="rounded-3xl border border-gray-200 bg-white p-5 shadow-card sm:p-7">
          <h2 id={`topic-${i}`} className="text-xl font-bold text-gray-900">
            {t.title}
          </h2>
          <ol className="mt-3 space-y-3">
            {t.steps.map((s, j) => (
              <li key={j} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-esn/[0.08] text-xs font-bold text-esn" aria-hidden="true">
                  {j + 1}
                </span>
                <Rich text={s} />
              </li>
            ))}
          </ol>
          {t.recap && (
            <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl bg-esn/[0.04] px-3.5 py-2.5 text-sm text-gray-700" data-testid="path-recap">
              <span className="font-semibold text-gray-900">The basics are in the missions:</span>
              {t.recap.map((r) => {
                const m = MISSIONS.find((x) => x.id === r.mission)!;
                const i = m.workflows.findIndex((w) => w.id === r.part);
                return (
                  <Link key={`${r.mission}-${r.part}`} href={`/academy/${m.id}#${r.part}`} className="font-medium text-esn hover:underline">
                    Mission {m.number}, Part {i + 1} – {m.workflows[i].title}
                  </Link>
                );
              })}
            </p>
          )}
          {t.practice && (
            <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="mr-auto text-xs font-bold uppercase tracking-[0.08em] text-esn">Try it yourself</p>
                <ModeBadge mode={t.practice.mode} />
              </div>
              <p className="mt-2 text-[15px] text-gray-800">
                {t.practice.text}
                {t.practice.href && (
                  <>
                    {" "}
                    <Link href={t.practice.href} target="_blank" className="font-medium text-esn hover:underline">
                      Open in MESA ↗
                    </Link>
                  </>
                )}
              </p>
              {t.practice.studio && (
                <div className="mt-4">
                  <Studio id={t.practice.studio} />
                </div>
              )}
            </div>
          )}
        </section>
      ))}
      <p className="flex gap-2 rounded-2xl border border-[#F39A3C]/40 bg-warning-soft/60 p-4 text-sm text-gray-800">
        <MessageCircleQuestion className="mt-0.5 h-5 w-5 shrink-0 text-[#B4610E]" aria-hidden="true" />
        <span>
          <strong>Not covered here:</strong> {p.briefing}
        </span>
      </p>
    </article>
  );
}
