import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BigPicture, Lifecycle } from "@/components/academy/BigPicture";
import { SeenBigPicture } from "@/components/academy/client";
import { ACADEMY_CONFIG } from "@/lib/academy/config";
import { MISSIONS } from "@/lib/academy/missions";
import { TEAMS } from "@/lib/academy/teams";
import { hasRole } from "@/lib/roles";
import { getViewer } from "@/lib/supabase/session";
import { buttonVariants } from "@/components/ui";

export const metadata: Metadata = { title: "The big picture – MESA Academy" };

// Everyone starts here, before the missions: how an event goes through MESA (lib/academy/bigPicture.ts): its life in nine
// stages, who does what (lib/academy/teams.ts), and – folded – the whole month.
export default async function BigPicturePage() {
  const viewer = (await getViewer())!;
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <SeenBigPicture />
      <header className="max-w-3xl">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">The big picture</h1>
        <p className="mt-2 text-gray-700">Every ESN event goes the same way, from an idea to the last receipt. Pick a stage to see what happens and who takes part.</p>
      </header>

      <Lifecycle />

      <section aria-labelledby="teams-title" data-testid="who-does-what">
        <h2 id="teams-title" className="text-xl font-bold text-gray-900">
          Who does what
        </h2>
        <ul className="mt-3 grid gap-x-8 gap-y-5 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
          {TEAMS.map((t) => (
            <li key={t.id} data-testid={`team-${t.id}`}>
              <h3 className="font-bold text-gray-900">
                <span aria-hidden="true">{t.emoji}</span> {t.title}
              </h3>
              <p className="mt-1 text-[15px] leading-relaxed text-gray-700">{t.does}</p>
              {t.page?.roles.some((r) => hasRole(viewer.roles, r)) && (
                <Link href={t.page.href} className="mt-1 inline-block text-sm font-semibold text-esn hover:underline">
                  {t.page.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
        {ACADEMY_CONFIG.getInvolved && <p className="mt-3 text-sm text-gray-600">Want to join a team? {ACADEMY_CONFIG.getInvolved}</p>}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/academy/${MISSIONS[0].id}`} className={buttonVariants({ size: "lg" })} data-testid="to-first-mission">
          Start Mission 01 <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/academy" className="text-sm font-semibold text-esn hover:underline">
          All missions
        </Link>
      </div>

      <details className="group rounded-2xl border border-gray-200 bg-white p-5" data-testid="month-grid">
        <summary className="cursor-pointer font-bold text-gray-900">The whole month, team by team</summary>
        <p className="mb-4 mt-2 text-sm text-gray-600">These are MESA’s default dates. IT can change them; Home and Ideas always show the current ones.</p>
        <BigPicture />
      </details>
    </div>
  );
}
