import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { cycleLabel, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { type BoardEvent, type BoardPerson } from "@/lib/rosterBoard";
import { AllocationControls, AllocationSummaryProvider } from "../CycleControls";
import { RosterBoard } from "./RosterBoard";

export const metadata: Metadata = { title: "Roster" };

export default async function RosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const viewer = await requirePageRole(["events"], { boardMayRead: true, hide: true });
  const supabase = await createSessionClient();
  const { data: cycle } = await supabase.from("planning_cycles").select("*").eq("id", id).maybeSingle();
  if (!cycle) notFound();

  const editable = hasRole(viewer.roles, "events") && ["allocated", "confirmed"].includes(cycle.status);
  const [{ data: events }, { data: signups }, { data: blacklist }, { data: profiles }, { data: fixed }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, type, starts_at, ends_at, helpers_needed, ocs_needed, status, non_crucial, assignments(id, created_at, profile_id, role, source, status, profiles(full_name, email))")
      .eq("cycle_id", id)
      .neq("status", "draft")
      .order("starts_at"),
    supabase.rpc("cycle_signups", { cycle: id }),
    // The blacklist (2026-11-07): marked on the board, never placed automatically.
    supabase.from("volunteer_blacklist").select("profile_id, reason").is("removed_at", null),
    // Everyone else: the Events team can place members who did not answer the form (2026-12-26).
    editable ? supabase.from("profiles").select("id, full_name, email").order("full_name") : Promise.resolve({ data: [] }),
    supabase.rpc("event_fixed_people", { cycle: id }),
  ]);
  const blacklisted = new Map((blacklist ?? []).map((b) => [b.profile_id, b.reason]));

  // Volunteers: everyone who answered the form, with their wishes per event.
  const people = new Map<string, BoardPerson>();
  for (const s of signups ?? []) {
    const p = people.get(s.profile_id) ?? { id: s.profile_id, name: s.full_name || s.email, wishes: {}, maxEvents: s.max_events, maxOc: s.max_oc, blacklisted: blacklisted.get(s.profile_id) ?? null };
    p.wishes[s.event_id] = { oc: s.oc_rank, helper: s.helper_rank };
    people.set(s.profile_id, p);
  }
  const now = nowMs();
  // Who brought the idea, from the idea itself: the mark stays when someone is taken off and put back by hand.
  const brought = new Set((fixed ?? []).map((f) => `${f.event_id}:${f.profile_id}`));
  const boardEvents: BoardEvent[] = (events ?? []).map((e) => {
    const active = (e.assignments ?? []).filter((a) => a.status === "active").sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const a of active) {
      const prof = a.profiles as { full_name: string; email: string } | null;
      if (!people.has(a.profile_id)) people.set(a.profile_id, { id: a.profile_id, name: prof?.full_name || prof?.email || "?", wishes: {}, blacklisted: blacklisted.get(a.profile_id) ?? null });
    }
    return {
      id: e.id,
      title: e.title,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      helpersNeeded: e.helpers_needed,
      ocsNeeded: e.ocs_needed,
      status: e.status,
      past: Date.parse(e.ends_at ?? e.starts_at) <= now,
      nonCrucial: e.non_crucial,
      assignments: active.map((a) => ({ id: a.id, profileId: a.profile_id, role: a.role as "oc" | "helper", source: a.source, idea: a.source === "proposer" || brought.has(`${e.id}:${a.profile_id}`) })),
    };
  });
  const others: BoardPerson[] = (profiles ?? [])
    .filter((p) => !people.has(p.id))
    .map((p) => ({ id: p.id, name: p.full_name || p.email, wishes: {}, blacklisted: blacklisted.get(p.id) ?? null }));

  const canEdit = hasRole(viewer.roles, "events");
  const waiting = ["planning", "form_open", "form_closed"].includes(cycle.status);
  return (
    <AllocationSummaryProvider>
      {waiting ? (
        <section aria-label="Roster" className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mr-auto min-w-0">
            <h2 className="text-base font-bold text-gray-900">Roster</h2>
            <p className="text-sm text-gray-600">
              {cycle.status === "form_closed" ? (
                "The volunteer form is closed: the allocation can run."
              ) : (
                <>
                  The allocation runs once the volunteer form is closed.{" "}
                  <Link href={`/team/events/cycles/${id}/form`} className="font-semibold text-esn underline">
                    Go to the volunteer form
                  </Link>
                </>
              )}
            </p>
          </div>
          {canEdit && <AllocationControls cycleId={id} month={cycleLabel(cycle.month)} status={cycle.status} />}
        </section>
      ) : (
        <RosterBoard
          cycleId={id}
          events={boardEvents}
          people={[...people.values()].sort((a, b) => a.name.localeCompare(b.name))}
          others={others}
          editable={editable}
          month={cycleLabel(cycle.month)}
          status={cycle.status}
          canEdit={canEdit}
        />
      )}
    </AllocationSummaryProvider>
  );
}
