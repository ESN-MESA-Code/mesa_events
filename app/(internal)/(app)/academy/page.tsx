import type { Metadata } from "next";
import Link from "@/components/Link";
import { BookOpen, FileText } from "lucide-react";
import { getViewer } from "@/lib/supabase/session";
import { AcademyHero, MissionJourney, StartOver } from "@/components/academy/home";

export const metadata: Metadata = { title: "MESA Academy" };

const MORE = [
  { href: "/academy/guide", icon: FileText, title: "Quick reference", text: "Where to find what, a checklist for your event, and what you get back." },
  { href: "/academy/glossary", icon: BookOpen, title: "Glossary", text: "OC, hand-in, Beleg: MESA's words explained." },
];

// The Academy's landing page: one next step, the big picture and the five
// missions, and what to look up later.
export default async function AcademyPage() {
  const viewer = (await getViewer())!;
  return (
    <div className="space-y-8">
      <AcademyHero first={viewer.name.split(/\s+/)[0] || viewer.name} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
        <MissionJourney />
        <section aria-labelledby="more-title">
          <h2 id="more-title" className="text-xl font-bold text-gray-900">
            To look things up
          </h2>
          <ul className="mt-4 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white px-5 py-1.5">
            {MORE.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="group flex items-start gap-3 py-3">
                  <r.icon className="mt-0.5 h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
                  <span>
                    <span className="block font-semibold text-gray-900 group-hover:underline">{r.title}</span>
                    <span className="block text-sm text-gray-600">{r.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <StartOver />
    </div>
  );
}
