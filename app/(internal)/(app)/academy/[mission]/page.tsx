import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Lightbulb } from "lucide-react";
import { MISSIONS, mission as findMission } from "@/lib/academy/missions";
import { rulesInForce } from "@/lib/academy/rules";
import type { MissionId, Part } from "@/lib/academy/types";
import { BigPictureFirst, KnowledgeCheck, MissionEnd, MissionMeter, PartFold, TaskList } from "@/components/academy/client";
import { ReceiptStudio } from "@/components/academy/Calculator";
import { AnnotatedShot, Kicker, Questions, Rich } from "@/components/academy/ui";

export async function generateMetadata({ params }: { params: Promise<{ mission: string }> }): Promise<Metadata> {
  const m = findMission((await params).mission);
  return { title: m ? `Mission ${m.number}: ${m.title} – MESA Academy` : "MESA Academy" };
}

function Label({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-3 text-sm font-bold text-esn">{children}</h3>;
}

/** What a part says: why, how, a picture, something to look at in MESA, one question. */
async function PartBody({ missionId, part }: { missionId: MissionId; part: Part }) {
  const rules = part.calculator ? await rulesInForce() : null;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[15px] leading-relaxed text-gray-800">{part.purpose}</p>
        <ul className="mt-4 space-y-2.5">
          {part.steps.map((s) => (
            <li key={s} className="flex gap-3 text-[15px] leading-relaxed text-gray-700">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-esn" aria-hidden="true" />
              <Rich text={s} />
            </li>
          ))}
        </ul>
      </div>

      {part.shot && <AnnotatedShot shot={part.shot} />}

      {(part.tasks.length > 0 || part.forReal || part.note) && (
        <div>
          {part.tasks.length > 0 && (
            <>
              <Label>Have a look</Label>
              <TaskList missionId={missionId} part={{ id: part.id, title: part.title, tasks: part.tasks }} />
            </>
          )}
          {part.note && (
            <p className="mt-3 flex gap-2 text-sm text-gray-600">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#B4610E]" aria-hidden="true" />
              {part.note}
            </p>
          )}
          {part.forReal && (
            <p className="mt-3 text-sm text-gray-600">
              <strong className="font-semibold text-gray-900">Optional: </strong>
              {part.forReal.text}{" "}
              <Link href={part.forReal.href} className="whitespace-nowrap font-medium text-esn underline underline-offset-2">
                Open it
              </Link>
            </p>
          )}
        </div>
      )}

      {rules && <ReceiptStudio rules={rules.rules} source={rules.source} />}

      <div>
        <Label>One question</Label>
        <KnowledgeCheck missionId={missionId} check={part.check} />
      </div>
    </div>
  );
}

export default async function MissionPage({ params }: { params: Promise<{ mission: string }> }) {
  const m = findMission((await params).mission);
  if (!m) notFound();
  return (
    <article className="mx-auto max-w-3xl space-y-4" aria-labelledby="mission-title">
      <header className="pb-2">
        <Kicker>
          Mission {m.number} of {MISSIONS.length} · about {m.minutes} minutes
        </Kicker>
        <h1 id="mission-title" className="mt-1 flex items-center gap-3 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
          <span aria-hidden="true">{m.badge.emoji}</span>
          {m.title}
        </h1>
        <p className="mt-2 text-lg text-gray-600">{m.objective}</p>
        <MissionMeter missionId={m.id} />
        <BigPictureFirst />
        {m.note && (
          <p className="mt-4 rounded-xl bg-esn/[0.05] px-4 py-3 text-[15px] text-gray-800" data-testid="mission-note">
            {m.note.text}{" "}
            <Link href={m.note.href} className="inline-flex items-center gap-1 font-semibold text-esn underline underline-offset-2">
              {m.note.link}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </p>
        )}
      </header>

      {m.parts.map((p, i) => (
        <PartFold key={p.id} missionId={m.id} part={{ id: p.id, title: p.title }} index={i}>
          <PartBody missionId={m.id} part={p} />
        </PartFold>
      ))}

      <MissionEnd missionId={m.id} />

      <section aria-labelledby="trouble-title" className="pt-4">
        <h2 id="trouble-title" className="font-bold text-gray-900">
          Something not as described?
        </h2>
        <Questions items={m.troubleshooting} />
      </section>
    </article>
  );
}
