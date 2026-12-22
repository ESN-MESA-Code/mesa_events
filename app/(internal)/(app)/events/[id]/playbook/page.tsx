import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, History } from "lucide-react";
import { loadEventForPage } from "@/lib/events";
import { berlinDate, formatDate, nowMs } from "@/lib/dates";
import { buttonVariants } from "@/components/ui";
import { coerceDebrief, coerceFiles, coercePlaybook, hasContent, hasFacts, listSource, loadEarlierRuns, loadEarlierWorkspace, loadFacts, materialSuggestions } from "@/lib/playbook";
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
 * the start: what the app knows about this run, its debrief – written in the
 * hand-in's last step, "Report & debrief" (2026-12-21, later) – and the lists
 * to fix for next time. Lists by the OC, helpers and Events team; read by
 * everyone who sees the event.
 */
export default async function PlaybookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, supabase, isStaff, isEvents } = await loadEventForPage(id);
  const started = Date.parse(event.starts_at) <= nowMs();
  const canEdit = (isStaff || isEvents) && !["dropped", "draft"].includes(event.status);

  const [{ data: row }, earlier, facts, { data: debriefRows }, { data: ws }, earlierWorkspace] = await Promise.all([
    supabase.from("event_playbooks").select("*").eq("event_id", id).maybeSingle(),
    loadEarlierRuns(supabase, event),
    started ? loadFacts(supabase, id) : Promise.resolve(null),
    // This run's debrief: written with the report on the Hand-in tab.
    started ? supabase.rpc("event_debriefs", { events: [id] }) : Promise.resolve({ data: [] }),
    // The event's Drive workspace (2026-12-21) and the last run's material to copy in.
    supabase.from("event_workspaces").select("folder_url, files, synced_at, sync_error, copied_from").eq("event_id", id).maybeSingle(),
    loadEarlierWorkspace(supabase, event),
  ]);
  const playbook = coercePlaybook(row as unknown as Record<string, unknown> | null);
  const debrief = coerceDebrief((debriefRows ?? [])[0] as unknown as Record<string, unknown> | undefined);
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

  // After the start: this run's debrief, from the hand-in – or where to write it.
  const ownDebrief = !started ? null : debrief ? (
    <RunCard run={{ eventId: id, title: event.title, startsAt: event.starts_at, playbook: { ...playbook, materials: [], prep: [] }, debrief, facts: null }} heading="This run's debrief" testId="own-debrief" />
  ) : (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-4 text-sm text-gray-600" data-testid="debrief-in-hand-in">
      <p className="min-w-[14rem] flex-1">
        <span className="font-semibold text-gray-900">No debrief yet.</span> The OC writes it with the event report – the last step of the hand-in: would you run it again, what went well and wrong, what to do next time.
      </p>
      {(isStaff || isEvents) && (
        <Link href={`/events/${id}/hand-in#event-report`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Report &amp; debrief →
        </Link>
      )}
    </div>
  );

  // Readers see this run's lists like an earlier run's; its team edits them.
  const editor = !canEdit ? (
    hasContent(playbook) && (
      <RunCard run={{ eventId: id, title: event.title, startsAt: event.starts_at, playbook, debrief: null, facts: null }} heading="This run's lists" testId="own-playbook" listsOpen />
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
      suggestions={facts ? materialSuggestions(facts.purchases, playbook.materials) : []}
      source={source && !playbook.materials.length && !playbook.prep.length ? { eventId: source.eventId, label: `${source.title} (${formatDate(source.startsAt)})`, materials: source.playbook.materials, prep: source.playbook.prep } : null}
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

  if (!canEdit && !hasContent(playbook) && !debrief && !earlier.length && !ws?.folder_url) {
    return (
      <Panel title="Playbook" icon={BookOpenCheck}>
        <EmptyState icon={BookOpenCheck} title="Nothing written yet">
          After the event its debrief shows here – what went well, what went wrong, what to do next time – with the materials and the prep work, so the next team knows.
        </EmptyState>
      </Panel>
    );
  }

  return (
    // Two columns on wide screens (2026-12-21): what the team reads and works through on the left – the
    // lessons or the debrief, then the checklist; what supports it on the right – the run's numbers, the
    // Drive workspace, earlier runs. One column on phones, the main column first.
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]" data-testid="playbook">
      <div className="min-w-0 space-y-6">
        {started ? (
          <>
            {ownDebrief}
            {editor}
            {lastRun}
          </>
        ) : (
          <>
            {lastRun}
            {editor}
          </>
        )}
      </div>
      <aside className="min-w-0 space-y-6" aria-label="About this event's runs">
        {started && facts && hasFacts(facts) && <FactsStrip facts={facts} startsAt={event.starts_at} title="This run in numbers" />}
        {workspacePanel}
        {olderRuns}
      </aside>
    </div>
  );
}
