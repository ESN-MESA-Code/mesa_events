import type { Metadata } from "next";
import { requirePageRole } from "@/lib/access";
import { hasRole, isInternalPlanner } from "@/lib/roles";
import { TrackEventPage } from "@/components/track/TrackEventPage";

export const metadata: Metadata = { title: "Internal event · Internal planning" };

// One internal event for HR and the Board (round 2026-12-21): the same
// planning page as a big event's – stage, deadline, team, call, answers –
// and "Run it again". The Events team may plan here too; IT reads.
export default async function InternalEventPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePageRole(["hr", "board", "events"], { boardMayRead: true, page: "Internal planning" });
  const { id } = await params;
  return <TrackEventPage id={id} which="internal" canEdit={isInternalPlanner(viewer.roles) || hasRole(viewer.roles, "events")} />;
}
