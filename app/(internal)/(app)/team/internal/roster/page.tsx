import type { Metadata } from "next";
import { isStaffed } from "@/lib/internal";
import { PlannerTop } from "../PlannerTop";
import { loadPlanner, type PlannerParams } from "../planner";
import { RosterBoard } from "./RosterBoard";
import { DutyGuide } from "@/components/duties/DutyGuide";
import { DutyGuideForm } from "@/components/duties/DutyGuideForm";
import Link from "@/components/Link";

export const metadata: Metadata = { title: "Duty roster" };

// Who is OC and helper at the coming Stammtisch and office hours (its own tab
// since 2026-11-11): the same period as the Calendar tab; ?only=open shows the
// dates still missing someone.
export default async function DutyRosterPage({ searchParams }: { searchParams: Promise<PlannerParams & { only?: string }> }) {
  const sp = await searchParams;
  const data = await loadPlanner(sp, "Duty roster");
  return (
    <>
      <PlannerTop data={data} tab="roster" path="/team/internal/roster" />
      {/* Members put themselves down on the Volunteer page; the how-to is linked there and on each date (round 2026-12-19). */}
      <div className="mb-4 space-y-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm" data-testid="duty-self-service">
        <p className="text-sm text-gray-700">
          Members take OC and helper duties themselves on the{" "}
          <Link href="/volunteer/duties" className="font-medium text-esn hover:underline">
            Volunteer page
          </Link>{" "}
          (newbies only as helpers). Fill in here what stays open.
        </p>
        {data.canEdit ? <DutyGuideForm url={data.guideUrl} /> : <DutyGuide url={data.guideUrl} compact />}
      </div>
      <RosterBoard
        events={data.events.filter((e) => isStaffed(e.kind) && !e.cancelled && !e.past)}
        members={data.members}
        canEdit={data.canEdit}
        period={data.period.label}
        openOnly={sp.only === "open"}
        calendarHref={data.href("/team/internal")}
      />
    </>
  );
}
