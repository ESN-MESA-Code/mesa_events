import type { Metadata } from "next";
import { GLOSSARY } from "@/lib/academy/glossary";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Glossary – MESA Academy" };

export default function GlossaryPage() {
  const letters = [...new Set(GLOSSARY.map((g) => g.term[0].toUpperCase()))];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Glossary" description="MESA's words, as the app uses them – and where you meet them." />
      <nav aria-label="Letters" className="mb-6 flex flex-wrap gap-1.5">
        {letters.map((l) => (
          <a key={l} href={`#letter-${l}`} className="flex h-9 min-w-9 items-center justify-center rounded-lg bg-white px-2 text-sm font-semibold text-esn ring-1 ring-gray-200 hover:bg-esn/[0.06]">
            {l}
          </a>
        ))}
      </nav>
      <dl className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {GLOSSARY.map((g, i) => {
          const first = i === 0 || GLOSSARY[i - 1].term[0].toUpperCase() !== g.term[0].toUpperCase();
          return (
            <div key={g.term} id={first ? `letter-${g.term[0].toUpperCase()}` : undefined} className="scroll-mt-20 px-4 py-3.5 sm:grid sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4 sm:px-5">
              <dt className="font-semibold text-gray-900">{g.term}</dt>
              <dd className="mt-0.5 text-[15px] text-gray-700 sm:mt-0">
                {g.text}
                {g.where && <span className="mt-0.5 block text-sm text-gray-500">In MESA: {g.where}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
