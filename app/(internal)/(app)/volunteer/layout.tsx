import { getViewer, createSessionClient } from "@/lib/supabase/session";
import { berlinDate, nowMs } from "@/lib/dates";
import { semesterFor } from "@/lib/internal";
import { volunteerForms } from "@/lib/eventStatus";
import { loadDutySlots, loadMyMembership } from "@/lib/dutiesLoad";
import { dutyActions } from "@/lib/duties";
import { PageFrame } from "@/components/PageFrame";
import { PageHeader } from "@/components/ui";
import { MembershipCheck } from "@/components/duties/MembershipCheck";
import { VolunteerTabs } from "./VolunteerTabs";
import { answerable, loadCallsForMe } from "@/lib/bigEvents";

// Volunteer in two tabs (round 2026-12-20): the month's form for ESN events
// (/volunteer) and the office hours and Stammtisch to put yourself down for
// (/volunteer/duties). They were one long page, with the duties easy to miss
// below the form. A newbie's way to membership counts both, so it is above
// the tabs.
export default async function VolunteerLayout({ children }: { children: React.ReactNode }) {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const semester = semesterFor(berlinDate(new Date(now).toISOString()));
  const [forms, slots, membership, calls] = await Promise.all([
    volunteerForms(viewer.id),
    loadDutySlots(supabase, now),
    loadMyMembership(supabase, semester.key),
    loadCallsForMe(supabase, viewer.id, now),
  ]);
  const newbie = !!membership?.newbie;
  const takeable = slots.filter((s) => {
    const a = dutyActions(s, viewer.id, newbie, now);
    return a.takeOc || a.takeHelper;
  }).length;

  return (
    <>
      <PageHeader title="Volunteer" description="Help with the month's ESN events – as OC (the organiser) or helper – and put yourself down for office hours and Stammtisch." />
      {membership && (
        <div className="mb-6">
          <MembershipCheck m={membership} semester={semester.name} />
        </div>
      )}
      <VolunteerTabs formOpen={forms.some((f) => !f.submittedAt)} dutiesOpen={takeable} callsOpen={answerable(calls, now).length} />
      <PageFrame within="/volunteer">{children}</PageFrame>
    </>
  );
}
