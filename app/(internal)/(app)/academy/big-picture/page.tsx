import type { Metadata } from "next";
import Link from "@/components/Link";
import { ArrowRight } from "lucide-react";
import { BigPicture } from "@/components/academy/BigPicture";
import { SeenBigPicture } from "@/components/academy/client";
import { LANES, SIDE_TRACKS, phases, type TeamPage } from "@/lib/academy/bigPicture";
import { ACADEMY_CONFIG } from "@/lib/academy/config";
import { MISSIONS } from "@/lib/academy/missions";
import { hasRole } from "@/lib/roles";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { loadTimelineDays } from "@/lib/timelineLoad";
import { buttonVariants } from "@/components/ui";

export const metadata: Metadata = { title: "The big picture – MESA Academy" };

// Everyone starts here, before the missions. The page is the matrix, the month
// team by team (lib/academy/bigPicture.ts); below it only what has no place in it.
export default async function BigPicturePage() {
  const viewer = (await getViewer())!;
  const days = await loadTimelineDays(await createSessionClient());
  const mine = (p?: TeamPage) => !!p?.roles.some((r) => hasRole(viewer.roles, r));
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <SeenBigPicture />
      <div className="space-y-5">
        <header className="max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">The big picture</h1>
          <p className="mt-2 text-gray-700">One month of events, from the idea to the last receipt, and what each team does. Pick a step to see more. The ones with a mission are yours to try.</p>
        </header>
        <BigPicture phases={phases(days)} pages={Object.fromEntries(LANES.filter((l) => mine(l.page)).map((l) => [l.id, l.page!.href]))} />
        <p className="text-sm text-gray-600">These are the usual days. A month can have its own: Home and Ideas show the ones that count.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/academy/${MISSIONS[0].id}`} className={buttonVariants({ size: "lg" })} data-testid="to-first-mission">
          Start Mission 01 <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/academy" className="text-sm font-semibold text-esn hover:underline">
          All missions
        </Link>
      </div>

      <section aria-labelledby="beside-title" data-testid="beside-the-month">
        <h2 id="beside-title" className="text-xl font-bold text-gray-900">
          Beside the month
        </h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-3">
          {SIDE_TRACKS.map((t) => (
            <li key={t.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <h3 className="font-bold text-gray-900">
                <span aria-hidden="true">{t.emoji}</span> {t.title}
              </h3>
              <p className="text-xs text-gray-600">{t.who}</p>
              <p className="mt-2 text-sm leading-relaxed text-gray-700">{t.text}</p>
              <p className="mt-2 text-sm text-gray-800">
                <span className="font-semibold">In MESA:</span> {t.where}
              </p>
              {mine(t.page) && (
                <Link href={t.page!.href} className="mt-1 inline-block text-xs font-semibold text-esn hover:underline">
                  Your team&apos;s page
                </Link>
              )}
            </li>
          ))}
        </ul>
        {ACADEMY_CONFIG.getInvolved && <p className="mt-3 text-sm text-gray-600">Want to join a team? {ACADEMY_CONFIG.getInvolved}</p>}
      </section>
    </div>
  );
}
