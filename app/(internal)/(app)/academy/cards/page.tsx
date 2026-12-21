import type { Metadata } from "next";
import Link from "next/link";
import { MISSIONS } from "@/lib/academy/missions";
import { STAGES } from "@/lib/academy/presentation";
import { PrintButton } from "@/components/academy/client";
import { PrintStyles } from "@/components/academy/ui";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Mission cards – MESA Academy" };

// Operation MESA's five mission cards: readable on a phone, printable (two to
// an A4 page). The boxes are for ticking with a pen or a finger – they are
// not the Academy's saved progress.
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
                {m.badge.emoji}
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#F7B567]">Mission {m.number}</p>
                <h2 className="text-xl font-extrabold leading-tight">{m.title}</h2>
              </div>
              <span className="ml-auto text-sm text-white/80">{STAGES.filter((s) => s.mission === m.id).reduce((n, s) => n + s.minutes, 0)} min</span>
            </div>
            <div className="p-5">
              <p className="text-[15px] font-semibold text-gray-900">🎯 {m.objective}</p>
              <ol className="mt-3 space-y-2">
                {m.card.actions.map((a, j) => (
                  <li key={a} className="flex items-start gap-3 text-[15px] text-gray-800">
                    <input type="checkbox" aria-label={`Done: ${a}`} className="mt-0.5 h-5 w-5 shrink-0 accent-esn" />
                    <span>
                      <span className="font-semibold text-esn">{j + 1}.</span> {a}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-gray-800">
                <strong>⭐ Bonus:</strong> {m.card.bonus}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-gray-300 pt-3 text-sm text-gray-600">
                <span>Team: ____________________</span>
                <span className="flex items-center gap-2">
                  Mission complete
                  <span className="inline-block h-6 w-6 rounded-md border-2 border-esn" aria-hidden="true" />
                  <span className="text-xs">(facilitator)</span>
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-500" data-no-print>
                Stuck? The full mission with screenshots:{" "}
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
