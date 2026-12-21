import { ArrowDownToLine, Camera, ExternalLink, FileImage, FileSpreadsheet, FileText, Folder, FolderOpen, Lock, RefreshCw, File as FileIcon, TriangleAlert } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { copyWorkspaceMaterial, syncWorkspace } from "@/app/actions/playbook";
import { formatDate, formatShortDate } from "@/lib/dates";
import { plural } from "@/lib/plural";
import type { EarlierWorkspace } from "@/lib/playbook";
import type { WorkspaceFile } from "@/lib/workspace";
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
      <a href={f.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
        <KindIcon f={f} className={cn("h-4 w-4 shrink-0", f.app ? "text-esn" : f.folder ? "text-amber-600" : "text-gray-400")} />
        <span className="min-w-0 flex-1 truncate text-gray-900 group-hover:text-esn">{f.name}</span>
        {f.app && kindOf(f) === "photos" && <span className="shrink-0 text-xs text-gray-500">shortcut to the photo drive</span>}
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
  running,
}: {
  eventId: string;
  workspace: { folder_url: string | null; files: WorkspaceFile[]; synced_at: string | null; sync_error: string | null; copied_from: string | null } | null;
  earlier: EarlierWorkspace | null;
  canEdit: boolean;
  /** Confirmed, under-staffed or done: the workspace is made for these. */
  running: boolean;
}) {
  const own = workspace?.files.filter((f) => !f.app) ?? [];
  const appDocs = workspace?.files.filter((f) => f.app) ?? [];
  const copied = !!earlier && workspace?.copied_from === earlier.eventId;
  return (
    <section aria-label="Workspace in Drive" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="workspace">
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <FolderOpen className="h-4 w-4 text-esn" aria-hidden="true" />
          Workspace in Drive
        </h2>
        {workspace?.folder_url && (
          <a href={workspace.folder_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-esn hover:underline" data-testid="workspace-folder">
            Open the folder <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
        {canEdit && running && (
          <ActionButton action={syncWorkspace} input={{ event_id: eventId }} variant="ghost" className="ml-auto" done={workspace?.folder_url ? "Exporting again – the list updates in a moment." : "The workspace is being made – it shows here in a moment."}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {workspace?.folder_url ? "Refresh" : "Create it now"}
          </ActionButton>
        )}
        <p className="basis-full text-xs text-gray-500">
          One folder per event on the shared drive. The app keeps the description and an info Doc (details, team, playbook) in it, read-only. Put everything you make next to them – routes, maps, riddles, sign-up sheets – so the next team can reuse it.
        </p>
      </header>

      {workspace?.sync_error && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Drive could not be reached – it is tried again by itself.
        </p>
      )}

      {!workspace?.folder_url ? (
        <p className="py-3 text-sm text-gray-500">{running ? "Made by itself in a moment – the event is confirmed." : "Made when the event is confirmed."}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">From the app</p>
            <ul data-testid="workspace-app-docs">{appDocs.map((f) => <FileRow key={f.id} f={f} />)}</ul>
            {!appDocs.length && <p className="px-2 py-1.5 text-sm text-gray-500">Exported in a moment.</p>}
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">The team&apos;s material</p>
            {own.length ? <ul data-testid="workspace-files">{own.map((f) => <FileRow key={f.id} f={f} />)}</ul> : <p className="px-2 py-1.5 text-sm text-gray-500">Nothing yet – drop files into the folder.</p>}
          </div>
          {workspace.synced_at && <p className="text-xs text-gray-500 md:col-span-2">Last looked at {formatShortDate(workspace.synced_at)} – files added in Drive show after the next refresh.</p>}
        </div>
      )}

      {earlier && (
        <div className="mt-4 rounded-xl border border-esn/20 bg-esn/[0.03] p-3.5" data-testid="earlier-material">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <ArrowDownToLine className="h-4 w-4 text-esn" aria-hidden="true" />
            <span className="font-semibold text-gray-900">Material from the last run</span>
            <span className="text-gray-600">
              {earlier.title}, {formatDate(earlier.startsAt)} · {plural(earlier.files.length, "item")}
            </span>
            <a href={earlier.folderUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-esn hover:underline">
              Open its folder ↗
            </a>
          </p>
          <ul className="mt-2 grid gap-x-4 sm:grid-cols-2">{earlier.files.map((f) => <FileRow key={f.id} f={f} />)}</ul>
          {canEdit && running && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ActionButton action={copyWorkspaceMaterial} input={{ event_id: eventId, from_event_id: earlier.eventId }} variant={copied ? "outline" : "default"} done="Copying – the files show in your workspace in a moment.">
                {copied ? "Copy again (only what is missing)" : "Copy into this event's workspace"}
              </ActionButton>
              <span className="text-xs text-gray-500">{copied ? "Copied already – into the subfolder “From the run on …”." : "Copies go into a subfolder “From the run on …” – the originals stay as they are."}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
