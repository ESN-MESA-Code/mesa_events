import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { CircleCheck, Lightbulb, Lock } from "lucide-react";
import { addMonths } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { loadPast, loadSorting } from "@/lib/sortingLoad";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { Panel } from "@/components/Panel";
import { DateTile } from "@/components/DateTile";
import { IdeaCards } from "../IdeaCards";
import { calendarEntries } from "../entries";
import { loadPlan } from "../plan";

export const metadata: Metadata = { title: "Ideas" };

const DECIDED: Record<string, { label: string; tone: "green" | "blue" | "red" }> = {
  accepted: { label: "Accepted", tone: "green" },
  merged: { label: "Merged", tone: "blue" },
  rejected: { label: "Not this time", tone: "red" },
};

// The month's ideas, a tab of its own (round 2026-11-03): always there,
// also once the schedule is locked – the open ideas (accept, merge, reject
// while the schedule can change) and the ones decided. Ideas of one format
// sit together and say when that format is planned already (round 2026-11-01).
export default async function CycleIdeasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const viewer = await requirePageRole(["events"], { boardMayRead: true, hide: true });
  const supabase = await createSessionClient();
  const { data: cycle } = await supabase.from("planning_cycles").select("id, month, status").eq("id", id).maybeSingle();
  if (!cycle) notFound();
  const editable = hasRole(viewer.roles, "events") && ["planning", "form_open"].includes(cycle.status);

  const [{ data: rows }, { events, ideas, others }, { categories, formats }, past] = await Promise.all([
    supabase
      .from("event_ideas")
      .select("id, title, proposed_date, status, decision_note, event_id, profiles:proposer_id(full_name)")
      .neq("status", "proposed")
      .gte("proposed_date", cycle.month)
      .lt("proposed_date", addMonths(cycle.month, 1))
      .order("proposed_date"),
    loadPlan(supabase, cycle),
    loadSorting(supabase),
    editable ? loadPast(supabase) : [],
  ]);
  const decided = rows ?? [];

  return (
    <div className="space-y-6">
      {!editable && ideas.length > 0 && (
        <Alert tone="info" className="flex items-start gap-2 rounded-xl px-4 py-3" data-testid="ideas-locked">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>The schedule is fixed now, so these ideas can no longer be added to this month. Members can propose them again for a later month.</span>
        </Alert>
      )}
      <Panel
        title="Open ideas"
        icon={Lightbulb}
        count={ideas.length}
        countTone={ideas.length ? "amber" : "gray"}
        description={editable ? "Accept, merge, move or reject. The Schedule tab shows them beside the calendar." : "Ideas dated in this month."}
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="idea-inbox">
          {!ideas.length && <EmptyState>No open ideas for this month.</EmptyState>}
          <IdeaCards ideas={ideas} canEdit={editable} cycleId={cycle.id} events={events} entries={calendarEntries(events, others)} categories={categories} formats={formats} past={past} />
        </div>
        <p className="mt-3 text-xs text-gray-500">Ideas dated in other months appear in those months&apos; Ideas tab.</p>
      </Panel>
      {decided.length > 0 && (
        <Panel title="Decided" icon={CircleCheck} count={decided.length}>
          <ul className="divide-y divide-gray-100 text-sm" data-testid="ideas-decided">
            {decided.map((i) => {
              const d = DECIDED[i.status] ?? { label: i.status, tone: "blue" as const };
              return (
                <li key={i.id} className="flex gap-3 py-3">
                  <DateTile iso={`${i.proposed_date}T12:00:00Z`} tone={i.status === "rejected" ? "muted" : "default"} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate text-xs font-medium text-gray-600">by {(i.profiles as { full_name: string } | null)?.full_name ?? "someone"}</p>
                      {i.event_id ? (
                        <Link href={`/events/${i.event_id}?from=cycle:${id}`} className="font-semibold text-gray-900 hover:text-esn">
                          {i.title}
                        </Link>
                      ) : (
                        <span className="font-semibold text-gray-900">{i.title}</span>
                      )}
                      {i.decision_note && <p className="mt-0.5 text-xs italic text-gray-500">“{i.decision_note}”</p>}
                    </div>
                    <Badge tone={d.tone}>{d.label}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
