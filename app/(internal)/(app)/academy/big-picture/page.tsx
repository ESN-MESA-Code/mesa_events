import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BellRing, CalendarClock, Workflow } from "lucide-react";
import { BigPicture, Lifecycle } from "@/components/academy/BigPicture";
import { Kicker } from "@/components/academy/ui";
import { MISSIONS } from "@/lib/academy/missions";
import { buttonVariants } from "@/components/ui";

export const metadata: Metadata = { title: "The big picture – MESA Academy" };

// Before the missions: how a month of events works at our section, every team
// in it – then how MESA carries it (lib/academy/bigPicture.ts).
const HOW_MESA_HELPS = [
  { icon: Workflow, title: "Every step has a place", text: "Each box above is a page or a button in MESA – the missions show you where." },
  { icon: BellRing, title: "MESA tells you when it's your turn", text: "Home → Your priorities lists what is waiting for you; the event team talks in its Chat space." },
  { icon: CalendarClock, title: "Handoffs happen by themselves", text: "The form opens on its date, the approved description is posted once the price is approved, OCs are reminded before deadlines." },
];

export default function BigPicturePage() {
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="max-w-3xl">
        <Kicker>Start here · 5 minutes</Kicker>
        <h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">The big picture: how an event happens</h1>
        <p className="mt-2 text-gray-700">
          Every ESN event at our section goes the same way: an idea, a schedule, a team, the preparation, the day – and what comes after. Six teams take part. First the life of one event; then who does what across a month. Each stage links to the mission that shows you how MESA does it.
        </p>
      </header>

      <section aria-labelledby="life-title">
        <h2 id="life-title" className="text-lg font-bold text-gray-900">
          The life of one event
        </h2>
        <p className="mb-3 mt-0.5 text-sm text-gray-600">Pick a stage.</p>
        <Lifecycle />
      </section>

      <section aria-labelledby="month-title">
        <h2 id="month-title" className="text-lg font-bold text-gray-900">
          Who does what, across a month
        </h2>
        <p className="mb-3 mt-0.5 text-sm text-gray-600">Teams as rows, the month’s phases as columns – with the default dates.</p>
        <BigPicture />
      </section>

      <section aria-labelledby="mesa-helps" className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <h2 id="mesa-helps" className="text-lg font-bold text-gray-900">
          How MESA carries it
        </h2>
        <ul className="mt-3 grid gap-4 md:grid-cols-3">
          {HOW_MESA_HELPS.map((h) => (
            <li key={h.title} className="flex gap-3">
              <h.icon className="mt-0.5 h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
              <div>
                <p className="font-semibold text-gray-900">{h.title}</p>
                <p className="text-sm text-gray-700">{h.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-gray-600">The four dates are MESA’s defaults; IT can change them, and Home and Ideas always show the current ones.</p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/academy/${MISSIONS[0].id}`} className={buttonVariants({ size: "lg" })}>
          Now into the app: Mission 01 <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/academy" className="text-sm font-semibold text-esn hover:underline">
          All missions
        </Link>
      </div>
    </div>
  );
}
