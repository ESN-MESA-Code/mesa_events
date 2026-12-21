import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, History } from "lucide-react";
import { loadEventForPage } from "@/lib/events";
import { berlinDate, formatDate, nowMs } from "@/lib/dates";
import { loadFeedbackSummary } from "@/lib/feedback/load";
import { isBoard } from "@/lib/roles";
import { coerceFiles, coercePlaybook, hasContent, listSource, loadEarlierRuns, loadEarlierWorkspace, loadFacts, materialSuggestions } from "@/lib/playbook";
import { WorkspacePanel } from "./WorkspacePanel";
import { Panel } from "@/components/Panel";
import { EmptyState } from "@/components/ui";
import { FactsStrip, RunCard } from "./PlaybookView";
import { PlaybookEditor } from "./PlaybookEditor";

export const metadata: Metadata = { title: "Playbook" };

/**
 * The event's playbook (2026-12-21): what the next organisers should know.
 * Before the event: the lessons of its last run on top, and this run's prep
 * list and materials (taken over from the last run with one click). After
 * the start: what the app knows about this run and the debrief – what went
 * well and wrong, what to do next time – filled in from the hand-in report
 * and the receipts where it can. Written by the OC, helpers and Events team;
 * read by everyone who sees the event.
 */
export default async function PlaybookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, supabase, viewer, isStaff, isEvents, isOc } = await loadEventForPage(id);
  const started = Date.parse(event.starts_at) <= nowMs();
  const canEdit = (isStaff || isEvents) && !["dropped", "draft"].includes(event.status);

  const [{ data: row }, earlier, facts, feedback, { data: ws }, earlierWorkspace] = await Promise.all([
    supabase.from("event_playbooks").select("*").eq("event_id", id).maybeSingle(),
    loadEarlierRuns(supabase, event),
    started ? loadFacts(supabase, id) : Promise.resolve(null),
    // The participants' own comments: only for the OC and the Board (as on the Feedback tab).
    started && (isOc || isBoard(viewer.roles)) ? loadFeedbackSummary(supabase, id) : Promise.resolve(null),
    // The event's Drive workspace (2026-12-21) and the last run's material to copy in.
    supabase.from("event_workspaces").select("folder_url, files, synced_at, sync_error, copied_from").eq("event_id", id).maybeSingle(),
    loadEarlierWorkspace(supabase, event),
  ]);
  const playbook = coercePlaybook(row as unknown as Record<string, unknown> | null);
  const source = listSource(earlier);
  const [last, ...older] = earlier;
  const today = berlinDate(new Date(nowMs()).toISOString());

  const lastRun = last && (
    <RunCard run={last} heading={`Lessons from the last run · ${formatDate(last.startsAt)}`} highlight testId="last-run" eventHref={`/events/${last.eventId}/playbook`} />
  );
  const olderRuns = older.length > 0 && (
    <Panel title="Earlier runs" icon={History} count={older.length}>
      <div className="space-y-3">
        {older.map((r) => (
          <details key={r.eventId} className="group rounded-xl border border-gray-200">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
              {r.title} <span className="font-normal text-gray-500">· {formatDate(r.startsAt)}</span>
            </summary>
            <div className="border-t border-gray-100 p-4">
              <RunCard run={r} bare eventHref={`/events/${r.eventId}/playbook`} />
            </div>
          </details>
        ))}
      </div>
    </Panel>
  );

  // Readers see this run's playbook like an earlier run's; its team edits it.
  const editor = !canEdit ? (
    hasContent(playbook) && (
      <RunCard run={{ eventId: id, title: event.title, startsAt: event.starts_at, playbook, facts: null }} heading="This run's playbook" testId="own-playbook" />
    )
  ) : (
    <PlaybookEditor
      eventId={id}
      startsAt={event.starts_at}
      today={today}
      phase={started ? "after" : "before"}
      canEdit={canEdit}
      initial={playbook}
      exists={!!row}
      lastEditedBy={row?.updated_by ?? null}
      report={facts?.report ?? null}
      comments={(feedback?.comments ?? []).map((c) => c.text)}
      suggestions={facts ? materialSuggestions(facts.purchases, playbook.materials) : []}
      source={source && !playbook.materials.length && !playbook.prep.length ? { eventId: source.eventId, label: `${source.title} (${formatDate(source.startsAt)})`, materials: source.playbook.materials, prep: source.playbook.prep } : null}
      helpersNeeded={event.helpers_needed}
    />
  );

  const workspacePanel = (
    <WorkspacePanel
      eventId={id}
      workspace={ws ? { ...ws, files: coerceFiles(ws.files) } : null}
      earlier={earlierWorkspace}
      canEdit={canEdit}
      running={["confirmed", "understaffed", "completed"].includes(event.status)}
    />
  );

  if (!canEdit && !hasContent(playbook) && !earlier.length && !ws?.folder_url) {
    return (
      <Panel title="Playbook" icon={BookOpenCheck}>
        <EmptyState icon={BookOpenCheck} title="Nothing written yet">
          After the event its OC and helpers note here what went well, what went wrong, the materials and the prep work – so the next team knows.
        </EmptyState>
      </Panel>
    );
  }

  return (
    <div className="space-y-6" data-testid="playbook">
      {started ? (
        <>
          {facts && <FactsStrip facts={facts} startsAt={event.starts_at} title="This run in numbers" />}
          {editor}
          {workspacePanel}
          {lastRun}
          {olderRuns}
        </>
      ) : (
        <>
          {lastRun ?? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-4 text-sm text-gray-600" data-testid="first-run">
              <p className="font-semibold text-gray-900">No notes from an earlier run.</p>
              <p className="mt-0.5">
                {event.format_id ? "Earlier runs of this format left no playbook" : "No earlier event with this name left a playbook"} – start your own prep list and materials here. After the event, note what the next team should know.
                {isEvents && !event.format_id && (
                  <>
                    {" "}
                    If this event ran before under another name, give it its format on the{" "}
                    <Link href={`/events/${id}/description?stage=basics`} className="font-medium text-esn hover:underline">
                      Description tab
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>
          )}
          {editor}
          {workspacePanel}
          {olderRuns}
        </>
      )}
    </div>
  );
}
