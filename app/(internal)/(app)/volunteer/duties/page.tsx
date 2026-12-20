import type { Metadata } from "next";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { berlinDate, nowMs } from "@/lib/dates";
import { semesterFor } from "@/lib/internal";
import { loadDutySlots, loadMyMembership } from "@/lib/dutiesLoad";
import { DutyBoard } from "@/components/duties/DutyBoard";
import { DutyGuide, dutyGuideUrl } from "@/components/duties/DutyGuide";

export const metadata: Metadata = { title: "Office hours & Stammtisch" };

// Volunteer → Office hours & Stammtisch (round 2026-12-20; before, the end of
// the Volunteer page): the coming weeks' duties, to take as OC or helper.
export default async function VolunteerDutiesPage() {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const semester = semesterFor(berlinDate(new Date(now).toISOString()));
  const [slots, membership, guide] = await Promise.all([loadDutySlots(supabase, now), loadMyMembership(supabase, semester.key), dutyGuideUrl(supabase)]);

  return (
    <section id="duties" aria-label="Office hours and Stammtisch" className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-xl font-bold text-gray-900">Office hours and Stammtisch</h2>
        <DutyGuide url={guide} compact />
      </div>
      <p className="text-sm text-gray-600">
        Put yourself down for the coming weeks – no form, no waiting for HR. {membership?.newbie ? "As a newbie you help; a member is the OC." : "The OC opens up and leads; helpers join."} Drop out up to 48 hours before.
      </p>
      <DutyBoard slots={slots} me={viewer.id} newbie={!!membership?.newbie} now={now} />
    </section>
  );
}
