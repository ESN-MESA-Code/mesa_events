import type { Metadata } from "next";
import Link from "@/components/Link";
import { MISSIONS } from "@/lib/academy/missions";
import { STAGES } from "@/lib/academy/presentation";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles } from "@/components/academy/ui";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mission cards – MESA Academy" };

// Operation MESA's five mission cards: readable on a phone, printable (two to
// an A4 page). A card is its mission's tasks and questions
// (lib/academy/missions.ts), so there is nothing of its own to keep up to date.
export default function CardsPage() {
  return (
    <div className="mx-auto max-w-3xl print:max-w-none">
      <PrintStyles />
      <PageHeader title="Mission cards" description="One card per mission, read-only – for Operation MESA without the practice site, or to check yourself. Open on a phone, or print one set per team.">
        <PrintButton label="Print the cards" />
      </PageHeader>
      <ol className="grid gap-5 print:block">
        {MISSIONS.map((m, i) => (
          <li key={m.id} id={`card-${m.id}`} className={`print-avoid scroll-mt-20 overflow-hidden rounded-3xl border-2 border-esn bg-white shadow-card print:mb-6 print:shadow-none ${i % 2 === 0 && i > 0 ? "print-break" : ""}`} data-testid={`mission-card-print-${m.id}`}>
            <div className="flex items-center gap-3 bg-esn px-5 py-3 text-white">
              <span className="text-3xl" aria-hidden="true">
                {m.emoji}
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#F7B567]">Mission {m.number}</p>
                <h2 className="text-xl font-extrabold leading-tight">{m.title}</h2>
              </div>
              <span className="ml-auto text-sm text-white/80">{STAGES.filter((s) => s.mission === m.id).reduce((n, s) => n + s.minutes, 0)} min</span>
            </div>
            <div className="p-5">
              <p className="text-[15px] font-semibold text-gray-900">🎯 {m.objective}</p>
              {m.parts.some((p) => p.tasks.length > 0) && (
                <>
                  <h3 className="mt-3 text-sm font-bold text-esn">Have a look in MESA</h3>
                  <ul className="mt-2 list-disc space-y-2 pl-5 text-[15px] text-gray-800">
                    {m.parts.flatMap((p) => p.tasks).map((t) => (
                      <li key={t.id}>
                        {t.text} {t.ask?.question}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <h3 className="mt-4 text-sm font-bold text-esn">Answer together</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] text-gray-800">
                {m.parts.map((p) => (
                  <li key={p.id}>{p.check.question}</li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-gray-500" data-no-print>
                The answers are in the mission:{" "}
                <Link href={`/academy/${m.id}`} className="text-esn underline">
                  Mission {m.number} in the Academy
                </Link>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
