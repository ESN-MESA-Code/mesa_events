import { ExternalLink, FolderOpen } from "lucide-react";
import { folderUsable } from "@/lib/driveProblems";

export function WorkspaceLink({ workspace }: { workspace: { folder_url: string | null; folder_path: string | null; drive_problem: string | null } }) {
  if (!workspace.folder_url || !folderUsable(workspace.drive_problem)) return null;
  return (
    <a
      href={workspace.folder_url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="workspace-folder"
      className="grid min-h-11 grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-0.5 rounded-xl text-sm text-esn hover:underline"
    >
      <FolderOpen className="size-5 shrink-0" aria-hidden="true" />
      <strong>Event workspace</strong>
      {workspace.folder_path && (
        <span className="col-span-2 col-start-2 row-start-2 text-xs leading-5 text-gray-600 [overflow-wrap:anywhere]">
          {workspace.folder_path.split("/").filter(Boolean).join(" / ")}
        </span>
      )}
      <span className="col-start-3 row-start-1 inline-flex items-center gap-1 font-semibold">
        Open in Drive <ExternalLink className="size-4" aria-hidden="true" />
      </span>
    </a>
  );
}
