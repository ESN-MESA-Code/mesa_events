import type { Metadata } from "next";
import { requirePageRole } from "@/lib/access";
import { hasRole } from "@/lib/roles";
import { TrackEventPage } from "@/components/track/TrackEventPage";

export const metadata: Metadata = { title: "Big event · Events team" };

// One big event for the Events team (round 2026-12-20): its stage, the
// description deadline, the team it has against what it needs, the call
// (open to everyone or to the people invited) and the answers to pick from.
export default async function BigEventPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePageRole(["events"], { boardMayRead: true, page: "Events team" });
  const { id } = await params;
  return <TrackEventPage id={id} which="big" canEdit={hasRole(viewer.roles, "events")} />;
}
