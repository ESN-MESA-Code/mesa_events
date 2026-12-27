import { hasRole } from "@/lib/roles";
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, Lightbulb } from "lucide-react";
import { loadEventForPage } from "@/lib/events";
import { berlinDate, formatDate, nowMs } from "@/lib/dates";
import { buttonVariants } from "@/components/ui";
import {
  coerceDebrief,
  coerceFiles,
  coercePlaybook,
  hasContent,
  hasFacts,
  listSource,
  loadEarlierRuns,
  loadEarlierWorkspace,
  loadFacts,
  materialSuggestions,
} from "@/lib/playbook";
import { folderUsable } from "@/lib/driveProblems";
import { WorkspaceLink } from "../WorkspaceLink";
import { WorkspacePanel } from "./WorkspacePanel";
import { Panel } from "@/components/Panel";
import { EmptyState } from "@/components/ui";
import { FactsStrip, RunCard, VerdictBadge } from "./PlaybookView";
import { PlaybookEditor } from "./PlaybookEditor";

export const metadata: Metadata = { title: "Playbook" };

export default async function PlaybookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ files?: string }> }) {
  const { id } = await params;
  const { files } = await searchParams;
  const { event, supabase, viewer, isStaff, isOc, isEvents } = await loadEventForPage(id);
  const isAdmin = hasRole(viewer.roles, "admin");
  const started = Date.parse(event.starts_at) <= nowMs();
  const over = started || event.status === "completed";
  const canEdit = (isStaff || isEvents) && !["dropped", "draft"].includes(event.status);

  const [{ data: row }, earlier, facts, { data: debriefRows }, { data: ws }, earlierWorkspace] = await Promise.all([
    supabase.from("event_playbooks").select("*").eq("event_id", id).maybeSingle(),
    loadEarlierRuns(supabase, event),
    started ? loadFacts(supabase, id) : Promise.resolve(null),
    // This run's debrief: written with the report on the Hand-in tab.
    started ? supabase.rpc("event_debriefs", { events: [id] }) : Promise.resolve({ data: [] }),
    // The event's Drive workspace (2026-12-21) and the last run's material to copy in.
    supabase
      .from("event_workspaces")
      .select(
        "folder_url, files, synced_at, sync_error, drive_problem, photos_error, file_problems, plan_found, series_id, folder_path, copied_from, copy_left_out, copy_unclear"
      )
      .eq("event_id", id)
      .maybeSingle(),
    loadEarlierWorkspace(supabase, event),
  ]);
  const { data: candidateUrl } =
    isAdmin && ws?.drive_problem ? await supabase.rpc("folder_candidate", { event: id, folder_kind: "workspace" }) : { data: null };
  const running = ["confirmed", "understaffed", "completed"].includes(event.status);
  const needsSeries = canEdit && event.status !== "cancelled" && !ws?.folder_path && !ws?.series_id && (isOc || isEvents || !over);
  const { data: heldUrl } =
    isAdmin && ws?.drive_problem === "conflict" ? await supabase.rpc("held_workspace_folder", { event: id }) : { data: null };
  const playbook = coercePlaybook(row as unknown as Record<string, unknown> | null);
  const debrief = coerceDebrief((debriefRows ?? [])[0] as unknown as Record<string, unknown> | undefined);
  const source = listSource(earlier);
  const today = berlinDate(new Date(nowMs()).toISOString());
  const last = earlier[0];
  const preview = !started && last?.debrief?.recommendations.trim();
  const history = preview ? earlier.slice(1) : earlier;
  const usable = ws?.folder_url && folderUsable(ws.drive_problem);
  const advice = preview && (
    <details className="group rounded-xl bg-esn/[0.045] px-4" data-testid="last-run">
      <summary className="cursor-pointer list-none py-3 text-sm">
        <span className="flex flex-wrap items-center gap-2 text-esn">
          <Lightbulb className="hidden size-4 sm:inline" aria-hidden="true" />
          <strong>Last time</strong>
          <span className="text-xs text-gray-600">{formatDate(last.startsAt)}</span>
          <span className="ml-auto text-xs group-open:hidden">More ↓</span>
          <span className="ml-auto hidden text-xs group-open:inline">Less ↑</span>
        </span>
        <span className="mt-1 line-clamp-2 group-open:hidden">{preview}</span>
      </summary>
      <div className="pb-4">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {last.title}
          {last.debrief?.verdict && <VerdictBadge verdict={last.debrief.verdict} />}
        </div>
        <RunCard run={last} bare eventHref={`/events/${last.eventId}/playbook`} />
      </div>
    </details>
  );

  // After the start: this run's debrief, from the hand-in – or where to write it.
  const ownDebrief = !started ? null : debrief ? (
    <RunCard
      run={{ eventId: id, title: event.title, startsAt: event.starts_at, playbook: { ...playbook, materials: [], prep: [] }, debrief, facts: null }}
      heading="Event debrief"
      testId="own-debrief"
    />
  ) : (
    <div
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-4 text-sm text-gray-600"
      data-testid="debrief-in-hand-in"
    >
      <p className="min-w-[14rem] flex-1">
        <span className="font-semibold text-gray-900">Event debrief</span>
        <br />
        The organiser writes the debrief in Hand-in.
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
      <RunCard
        run={{ eventId: id, title: event.title, startsAt: event.starts_at, playbook, debrief: null, facts: null }}
        heading={started ? "Checklist for the next team" : "Checklist"}
        testId="own-playbook"
        listsOpen
      />
    )
  ) : (
    <PlaybookEditor
      eventId={id}
      startsAt={event.starts_at}
      today={today}
      phase={started ? "after" : "before"}
      key={id}
      advice={advice}
      initial={playbook}
      suggestions={facts ? materialSuggestions(facts.purchases, playbook.materials) : []}
      source={
        source && !playbook.materials.length && !playbook.prep.length
          ? { eventId: source.eventId, label: `${source.title} (${formatDate(source.startsAt)})`, playbook: source.playbook }
          : null
      }
    />
  );

  // One card for Drive: the folder, and what is in it when opened (2026-12-27: it was a card at the top and another at the end).
  const drive = (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-1 shadow-card sm:px-6">
      {usable && ws && (
        <div className="border-b border-gray-100 py-2">
          <WorkspaceLink workspace={ws} />
        </div>
      )}
      <WorkspacePanel
        eventId={id}
        workspace={ws ? { ...ws, candidate_url: candidateUrl ?? null, held_url: heldUrl ?? null, files: coerceFiles(ws.files) } : null}
        earlier={earlierWorkspace}
        canEdit={canEdit}
        isAdmin={isAdmin}
        canRepair={running && (isAdmin || (isStaff && (!over || isOc)))}
        running={running}
        needsSeries={needsSeries}
        showFiles={files === "open"}
        over={over}
        organiser={isOc || isEvents}
      />
    </div>
  );

  if (!canEdit && !hasContent(playbook) && !debrief && !earlier.length && !ws?.folder_url && !ws?.drive_problem) {
    return (
      <Panel title="Playbook" icon={BookOpenCheck}>
        <EmptyState icon={BookOpenCheck} title="Nothing written yet">
          After the event its debrief shows here – what went well, what went wrong, what to do next time – with the materials and the prep work, so
          the next team knows.
        </EmptyState>
      </Panel>
    );
  }

  return (
    <div className="mx-auto max-w-[960px] space-y-6 [overflow-wrap:anywhere]" data-testid="playbook">
      {!started && drive}
      {needsSeries && !usable && (!ws?.drive_problem || ws.drive_problem === "series") && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-gray-200 bg-white px-5 py-2 text-sm">
          <span>Event workspace · Waiting for the event series</span>
          <Link className="inline-flex min-h-11 items-center font-medium text-esn hover:underline" href={`/events/${id}#series`}>Choose it on the Overview →</Link>
        </div>
      )}
      {ownDebrief}
      {started && facts && hasFacts(facts) && <FactsStrip facts={facts} startsAt={event.starts_at} title="Event numbers" />}
      {(canEdit || !started || editor) && (
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:p-6">
          <header className="flex flex-wrap items-center justify-between gap-2">
            {canEdit ? (
              <h2 className="text-xl font-semibold">{started ? "Checklist for the next team" : "Prepare for this event"}</h2>
            ) : (
              !started && <h2 className="text-xl font-semibold">Event preparation</h2>
            )}
          </header>
          {started && canEdit && <p className="text-sm text-gray-600">Update the tasks and supplies so future organisers know what to prepare.</p>}
          {!canEdit && advice}
          {editor}
          {!canEdit && !editor && !advice && <p className="text-sm text-gray-500">No checklist yet.</p>}
        </section>
      )}
      {started && drive}
      {history.length > 0 && (
        <details className="rounded-2xl border border-gray-200 bg-white px-5">
          <summary className="cursor-pointer py-4 font-semibold">
            {preview ? "Older events" : "Previous events"} ({history.length})
          </summary>
          {history.map((r) => (
            <details key={r.eventId} className="border-t border-gray-100">
              <summary className="cursor-pointer py-4 text-sm">
                <strong>{r.title}</strong> · {formatDate(r.startsAt)} {r.debrief?.verdict && <VerdictBadge verdict={r.debrief.verdict} />}
              </summary>
              <div className="pb-5">
                <RunCard run={r} bare eventHref={`/events/${r.eventId}/playbook`} />
              </div>
            </details>
          ))}
        </details>
      )}
    </div>
  );
}
