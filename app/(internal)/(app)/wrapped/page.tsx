import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarHeart } from "lucide-react";
import { appreciationEnabled } from "@/lib/features";
import { createSessionClient } from "@/lib/supabase/session";
import { isSemesterId, previousSemester, semesterIdOf, semesterLabel } from "@/lib/appreciation/semester";
import { formatDate } from "@/lib/dates";
import { loadWrapped } from "@/lib/together/load";
import { WrappedCard } from "@/components/together/WrappedCard";

export const metadata: Metadata = { title: "Semester Wrapped" };

// /wrapped (members, appreciation M4): the member's own Semester Wrapped –
// open in the semester's last 2 weeks, earlier semesters as an archive
// (?semester=). Private: only the member sees it; it leaves only through
// Share as image.
export default async function WrappedPage({ searchParams }: { searchParams: Promise<{ semester?: string }> }) {
  if (!(await appreciationEnabled())) notFound();
  const sp = await searchParams;
  const current = semesterIdOf(new Date());
  const semester = sp.semester && isSemesterId(sp.semester) && sp.semester <= current ? sp.semester : current;
  const w = await loadWrapped(await createSessionClient(), semester);
  const prev = previousSemester(semester);
  return (
    <div className="flex flex-col items-center gap-6">
      {w.available && w.events_count === 0 && w.notes_received === 0 ? (
        <div className="flex w-full max-w-[390px] flex-col items-center gap-4 rounded-[28px] bg-[#16143A] px-6 py-12 text-center text-white" data-testid="wrapped-empty">
          <CalendarHeart className="size-12 text-[#9FE3FB]" aria-hidden />
          <h1 className="text-2xl font-bold">No patches in {w.semester.label}</h1>
          <p className="text-[#DCD9EA]">You were not on an OC or helper team that semester, and no sugar notes arrived. Your next Wrapped starts with the next event you help make.</p>
          <Link href="/volunteer" className="rounded-2xl bg-white px-5 py-3 font-semibold text-[#1D1B3A]">
            See where help is needed
          </Link>
        </div>
      ) : w.available ? (
        <WrappedCard w={w} />
      ) : (
        <div className="flex w-full max-w-[390px] flex-col items-center gap-4 rounded-[28px] bg-[#16143A] px-6 py-12 text-center text-white" data-testid="wrapped-closed">
          <CalendarHeart className="size-12 text-[#9FE3FB]" aria-hidden />
          <h1 className="text-2xl font-bold">Your Semester Wrapped opens on {formatDate(`${w.opens_on}T12:00:00Z`)}.</h1>
          <p className="text-[#DCD9EA]">Until then, every event you help make adds a patch to it. See the semester so far on the Quilt.</p>
          <Link href="/together" className="rounded-2xl bg-white px-5 py-3 font-semibold text-[#1D1B3A]">
            Open the Quilt
          </Link>
        </div>
      )}
      <nav aria-label="Archive" className="text-sm text-gray-600">
        <Link href={`/wrapped?semester=${prev}`} className="font-medium text-esn hover:underline">
          {semesterLabel(prev)} Wrapped
        </Link>
        {semester !== current && (
          <>
            {" · "}
            <Link href="/wrapped" className="font-medium text-esn hover:underline">
              This semester
            </Link>
          </>
        )}
      </nav>
    </div>
  );
}
