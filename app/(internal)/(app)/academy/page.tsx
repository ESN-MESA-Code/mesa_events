import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, CalendarCheck, ChevronRight, FileText, Map, Presentation, Route } from "lucide-react";
import { getViewer } from "@/lib/supabase/session";
import { recommendedPaths } from "@/lib/academy/paths";
import { AcademyHero, BadgeShelf, MissionJourney, StartOver } from "@/components/academy/home";
import { MODE, ModeBadge } from "@/components/academy/ui";
import type { PracticeMode } from "@/lib/academy/types";

export const metadata: Metadata = { title: "MESA Academy" };

// The Academy's landing page (redesign 2026-12-21): one welcome with the one
// next step, the five missions in the middle, the badges beside them; then
// what comes after the missions, the reference pages, and – apart – the
// facilitators' material.
export default async function AcademyPage() {
  const viewer = (await getViewer())!;
  const first = viewer.name.split(/\s+/)[0] || viewer.name;
  const paths = recommendedPaths(viewer.roles);
  const resources = [
    { href: "/academy/big-picture", icon: Map, title: "The big picture", text: "How one event goes from idea to payout, and which team does what." },
    { href: "/academy/glossary", icon: BookOpen, title: "Glossary", text: "OC, roster, hand-in, Beleg – MESA’s words explained." },
    { href: "/academy/guide", icon: FileText, title: "Quick reference", text: "The cheat sheet: keep it on your phone or print it." },
  ];
  return (
    <div className="space-y-10">
      <AcademyHero first={first} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
        <MissionJourney />
        <div className="space-y-6">
          <BadgeShelf />
          <section aria-labelledby="after-title" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card">
            <h2 id="after-title" className="font-bold text-gray-900">
              After the missions
            </h2>
            <ul className="mt-3 divide-y divide-gray-100">
              <li>
                <Link href="/academy/first-30-days" className="group flex items-start gap-3 py-3 first:pt-0" data-testid="first-30-link">
                  <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900 group-hover:underline">Your first 30 days</span>
                    <span className="block text-sm text-gray-600">Optional: small steps from your first event to your first idea.</span>
                  </span>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link href="/academy/paths" className="group flex items-start gap-3 pt-3">
                  <Route className="mt-0.5 h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900 group-hover:underline">Choose your path</span>
                    <span className="block text-sm text-gray-600">For you: {paths.map((p) => p.title).join(", ")}.</span>
                  </span>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <section aria-labelledby="resources-title">
        <h2 id="resources-title" className="text-sm font-bold uppercase tracking-[0.08em] text-gray-500">
          Good to have at hand
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {resources.map((r) => (
            <li key={r.href}>
              <Link href={r.href} data-testid={r.href === "/academy/big-picture" ? "big-picture-card" : undefined} className="group flex h-full items-start gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 transition-colors hover:border-esn/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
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

      <details className="group rounded-2xl border border-gray-200 bg-white px-5 py-4">
        <summary className="cursor-pointer list-none font-semibold text-gray-900 marker:hidden">
          <span className="mr-2 inline-block text-esn transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
            ›
          </span>
          How the Academy works
        </summary>
        <div className="mt-3 grid gap-5 pl-5 md:grid-cols-2">
          <div className="space-y-2 text-sm text-gray-700">
            <p>Each mission explains one area of MESA with real screenshots, then you try it: in MESA itself, with a guide at the bottom of the page that asks and checks, or in short scenarios right here. Knowledge checks give instant feedback.</p>
            <p>Couldn’t make it to the workshop? No problem: everything from Operation MESA is in these missions.</p>
            <p>Your ticks and badges are kept in this browser only – nothing is sent to MESA. Another device starts empty.</p>
            <StartOver />
          </div>
          <ul className="space-y-3">
            {(Object.keys(MODE) as PracticeMode[]).map((m) => (
              <li key={m} className="flex flex-col items-start gap-1">
                <ModeBadge mode={m} />
                <span className="text-sm text-gray-700">{MODE[m].long}</span>
              </li>
            ))}
          </ul>
        </div>
      </details>

      <aside aria-labelledby="facilitators-title" className="flex flex-col gap-3 rounded-2xl border border-dashed border-gray-300 px-5 py-4 sm:flex-row sm:items-center" data-testid="facilitator-resources">
        <Presentation className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="facilitators-title" className="font-semibold text-gray-900">
            For facilitators: running Operation MESA
          </h2>
          <p className="text-sm text-gray-600">The 40-minute workshop: preparation and print-outs, the presenter view, the mission cards.</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
          <Link href="/academy/workshop" className="text-esn hover:underline">
            Workshop kit
          </Link>
          <Link href="/academy/present" className="text-esn hover:underline">
            Presenter view
          </Link>
          <Link href="/academy/cards" className="text-esn hover:underline">
            Mission cards
          </Link>
        </div>
      </aside>
    </div>
  );
}
