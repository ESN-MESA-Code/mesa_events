import { ArrowDownToLine, Camera, FileImage, FileSpreadsheet, FileText, Folder, FolderOpen, Lock, RefreshCw, File as FileIcon, TriangleAlert } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { DriveProblemNote } from "@/components/DriveProblemNote";
import { PlanPicker } from "./PlanPicker";
import { CopyFiles } from "./CopyFiles";
import { remakeEventFile, syncWorkspace } from "@/app/actions/playbook";
import { formatDate, formatShortDate } from "@/lib/dates";
import { canRemake, DRIVE_PROBLEMS, FILE_PROBLEMS, folderUsable, type FileProblem } from "@/lib/driveProblems";
import { plural } from "@/lib/plural";
import type { EarlierWorkspace } from "@/lib/playbook";
import { DESCRIPTION_DOC, INFO_DOC, PHOTOS_LINK, PLAN_DOC, looksLikePlan, type WorkspaceFile } from "@/lib/workspace";
import { cn } from "@/lib/utils";

function kindOf(f: WorkspaceFile): "photos" | "folder" | "doc" | "sheet" | "image" | "file" {
  if (f.mime_type.endsWith(".shortcut")) return "photos";
  if (f.folder) return "folder";
  if (/document|pdf|text|word/.test(f.mime_type)) return "doc";
  if (/sheet|excel|csv/.test(f.mime_type)) return "sheet";
  if (f.mime_type.startsWith("image/")) return "image";
  return "file";
}

function KindIcon({ f, className }: { f: WorkspaceFile; className?: string }) {
  const k = kindOf(f);
  return k === "photos" ? <Camera className={className} aria-hidden="true" /> : k === "folder" ? <Folder className={className} aria-hidden="true" /> : k === "doc" ? <FileText className={className} aria-hidden="true" /> : k === "sheet" ? <FileSpreadsheet className={className} aria-hidden="true" /> : k === "image" ? <FileImage className={className} aria-hidden="true" /> : <FileIcon className={className} aria-hidden="true" />;
}

/** Links open in a new tab: Drive, or the fake Drive's preview locally. */
function FileRow({ f }: { f: WorkspaceFile }) {
  return (
    <li>
      <a href={f.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-11 items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
        <KindIcon f={f} className={cn("h-4 w-4 shrink-0", f.app ? "text-esn" : f.folder ? "text-amber-600" : "text-gray-400")} />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere] text-gray-900 group-hover:text-esn">{f.name}</span>
        {f.app && kindOf(f) === "photos" && <span className="text-xs text-gray-500">Photo shortcut</span>}
        {f.app && kindOf(f) !== "photos" && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-esn/[0.07] px-2 py-0.5 text-[11px] font-medium text-esn" title="Made by the app and read-only in Drive – change it here; it is exported again.">
            <Lock className="h-3 w-3" aria-hidden="true" /> from the app
          </span>
        )}
        {!f.app && f.modified_at && <span className="shrink-0 text-xs text-gray-500">{formatShortDate(f.modified_at)}</span>}
      </a>
    </li>
  );
}

const FILE_NAMES: Record<string, string> = { description: DESCRIPTION_DOC, info: INFO_DOC, photos_link: PHOTOS_LINK, plan: PLAN_DOC };

/**
 * The event's workspace in Drive (2026-12-21): the folder, the two Docs the
 * app exports into it (read-only there), the team's own material, and – for
 * a new run – the last run's material to copy in.
 */
export function WorkspacePanel({
  eventId,
  workspace,
  earlier,
  canEdit,
  isAdmin,
  canRepair,
  running,
  needsSeries,
  showFiles,
  over,
  organiser,
}: {
  eventId: string;
  workspace: { folder_url: string | null; files: WorkspaceFile[]; synced_at: string | null; sync_error: string | null; drive_problem: string | null; candidate_url: string | null; held_url: string | null; photos_error: string | null; file_problems: unknown; plan_found: unknown; copied_from: string | null; copy_left_out: number; copy_unclear: number } | null;
  earlier: EarlierWorkspace | null;
  canEdit: boolean;
  isAdmin: boolean;
  canRepair: boolean;
  /** Confirmed, under-staffed or done: the workspace is made for these. */
  running: boolean;
  /** For the event's team while it runs. */
  needsSeries: boolean;
  showFiles: boolean;
  /** It has started: a folder is made only when somebody asks for it. */
  over: boolean;
  /** The OC or the Events team: they ask for it then. */
  organiser: boolean;
}) {
  const mayMake = !over || organiser;
  const fileProblems = Object.entries((workspace?.file_problems ?? {}) as Record<string, FileProblem>);
  const usable = !!workspace?.folder_url && folderUsable(workspace.drive_problem);
  const own = workspace?.files.filter((f) => !f.app) ?? [];
  const appDocs = workspace?.files.filter((f) => f.app) ?? [];
  const copied = !!earlier && workspace?.copied_from === earlier.eventId;
  const canRetry = isAdmin && !!workspace?.drive_problem && !!(workspace.folder_url || workspace.held_url);
  const problem = !!(workspace?.drive_problem || workspace?.sync_error || workspace?.photos_error || fileProblems.length || workspace?.copy_unclear || workspace?.copy_left_out);
  return (
    <details id="workspace" open={problem || showFiles} className="@container scroll-mt-4 rounded-2xl border border-gray-200 bg-white px-5 open:pb-5 [&_button]:min-h-11" data-testid="workspace">
      <summary className="cursor-pointer py-4 font-semibold">
        <FolderOpen className="mr-2 inline size-5 text-esn" aria-hidden="true"/>
        Event files in Drive
        {problem ? <span className="block pl-11 text-sm sm:ml-2 sm:inline sm:pl-0 text-amber-800">Needs attention</span> :
          earlier && !copied && <span className="block pl-11 text-sm sm:ml-2 sm:inline sm:pl-0 font-normal text-gray-600">Previous files available</span>}
      </summary>
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {running && (canRetry || (canEdit && (workspace?.folder_url || (mayMake && !needsSeries)))) && (
          <ActionButton action={syncWorkspace} input={{ event_id: eventId }} variant="ghost" className="ml-auto" done={workspace?.drive_problem ? "Looking in Drive – this updates in a moment." : workspace?.folder_url ? "Exporting again – the list updates in a moment." : "The workspace is being made – it shows here in a moment."}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {workspace?.drive_problem ? "Look again" : workspace?.folder_url ? "Refresh" : "Create it now"}
          </ActionButton>
        )}
        {usable && <p className="basis-full text-sm text-gray-600">Add your files in Drive. Write your notes in “Event plan and handover”.</p>}
      </header>

      {workspace?.sync_error && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          The workspace could not be updated in Drive. It is tried again by itself, and IT is told if that does not help.
        </p>
      )}

      {workspace?.drive_problem && (
        <DriveProblemNote eventId={eventId} kind="workspace" problem={workspace.drive_problem} candidateUrl={workspace.candidate_url} heldUrl={workspace.held_url} canEdit={canRepair} isAdmin={isAdmin} />
      )}
      {usable && workspace?.photos_error && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="photos-link-error">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>The link to the photo folder is missing: {Object.values(DRIVE_PROBLEMS).includes(workspace.photos_error) ? workspace.photos_error : "it could not be made in Drive. It is tried again by itself."}</span>
        </p>
      )}

      {usable && fileProblems.length > 0 && (
        <ul className="mb-3 space-y-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="file-problems">
          {fileProblems.map(([kind, problem]) => (
            <li key={kind} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <b>{FILE_NAMES[kind] ?? kind}</b> {FILE_PROBLEMS[problem] ?? "needs a look in Drive."}
                {canRemake(problem, kind) && canEdit && running && problem !== "choose" && " Look in the folder first: is it really not there?"}
              </span>
              {canRemake(problem, kind) && canEdit && running && (
                <ActionButton action={remakeEventFile} input={{ event_id: eventId, file: kind }} variant="outline" done="It is made again – the list updates in a moment.">
                  {problem === "choose" ? "Make a new one" : "Make it again"}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}

      {!usable || !workspace ? (
        workspace?.drive_problem ? null : <p className="py-3 text-sm text-gray-500">
          {needsSeries ? "Files will appear here once the workspace is ready." :
            over && running ? (organiser ? "Create a workspace if you still need one." : "The organiser can create a workspace.") :
            running ? "The workspace is being prepared." : "The workspace is created when the event is confirmed."}
        </p>
      ) : (
        <div className="grid gap-4 @xl:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Team files</p>
            {own.length ? <ul data-testid="workspace-files">{own.map((f) => <FileRow key={f.id} f={f} />)}</ul> : <p className="px-2 py-1.5 text-sm text-gray-500">Nothing yet – drop files into the folder.</p>}
            {canEdit && running && <PlanPicker eventId={eventId} found={(workspace.plan_found ?? []) as Array<{ id: string; name: string }>} />}
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">From the app</p>
            <ul data-testid="workspace-app-docs">{appDocs.map((f) => <FileRow key={f.id} f={f} />)}</ul>
            {!appDocs.length && <p className="px-2 py-1.5 text-sm text-gray-500">Exported in a moment.</p>}
          </div>
          {workspace.synced_at && <p className="text-xs text-gray-500 @xl:col-span-2">Last looked at {formatShortDate(workspace.synced_at)} – files added in Drive show after the next refresh.</p>}
        </div>
      )}

      {earlier && (
        <div className="mt-4 rounded-xl border border-esn/20 bg-esn/[0.03] p-3.5" data-testid="earlier-material">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <ArrowDownToLine className="h-4 w-4 text-esn" aria-hidden="true" />
            <span className="font-semibold text-gray-900">Files from a previous event</span>
            <span className="text-gray-600">
              {earlier.title}, {formatDate(earlier.startsAt)} · {plural(earlier.files.length, "item")}
            </span>
            <a href={earlier.folderUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-esn hover:underline">
              Open its folder ↗
            </a>
          </p>
          <ul className="mt-2 grid gap-x-4 @xl:grid-cols-2">{earlier.files.map((f) => <FileRow key={f.id} f={f} />)}</ul>
          {canEdit && running && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <CopyFiles key={earlier.eventId} eventId={eventId} from={earlier.eventId} copied={copied} hasPlan={earlier.files.some((f) => looksLikePlan(f.name))} />
              <span className="text-xs text-gray-500">{copied ? (workspace?.copy_unclear ? "" : "Copied already – into the subfolder “From the run on …”.") : "Copies go into a subfolder “From the run on …” – the originals stay as they are."}</span>
            </div>
          )}
          {copied && !!workspace?.copy_left_out && (
            <p className="mt-2 text-xs text-gray-600" data-testid="copy-left-out">
              {plural(workspace.copy_left_out, "item")} not copied: fewer people may open the original, its owner does not let others copy it, or it lies more than two folders deep. If you need it, copy it in Drive.
            </p>
          )}
          {copied && !!workspace?.copy_unclear && (
            <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="copy-unclear">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {plural(workspace.copy_unclear, "earlier copy", "earlier copies")} cannot be found in this workspace any more, or changed. The app does not copy again, so that nothing is there twice. Move them back into this folder or put them in the bin, then copy again.
              </span>
            </p>
          )}
        </div>
      )}
    </details>
  );
}
