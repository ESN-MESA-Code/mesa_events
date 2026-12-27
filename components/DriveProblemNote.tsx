import { ExternalLink, FolderPlus, TriangleAlert } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { chooseSeriesFolder, resolveEventFolder } from "@/app/actions/playbook";
import { canMakeNew, problemText } from "@/lib/driveProblems";

/** Why the app stopped at the event's folder in Drive, and the way on (2026-12-27). */
export function DriveProblemNote({
  eventId,
  kind,
  problem,
  candidateUrl,
  canEdit,
  isAdmin,
  fixUrl = null,
  heldUrl = null,
}: {
  eventId: string;
  kind: "workspace" | "photos";
  problem: string;
  candidateUrl: string | null;
  /** The event staff or IT, while the event runs. */
  canEdit: boolean;
  isAdmin: boolean;
  /** The folder itself, for whoever may undo its sharing. */
  fixUrl?: string | null;
  /** The event's own folder that is another event's too, for IT: to look at, not to take over. */
  heldUrl?: string | null;
}) {
  const soon = "Done – the folder shows here in a moment.";
  return (
    <div role="status" className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900" data-testid={`drive-problem-${kind}`}>
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {problemText(problem)}
          {problem === "namesake" && !isAdmin && canEdit && " Is it yours? Ask IT to verify the folder."}
          {fixUrl && (
            <>
              {" "}
              <a href={fixUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline" data-testid="fix-sharing">
                Open it to undo the sharing <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>{" "}
              – please do not upload yet.
            </>
          )}
          {(candidateUrl || heldUrl) && (
            <>
              {" "}
              <a href={(candidateUrl || heldUrl)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium underline">
                Look at it <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </>
          )}
        </span>
      </p>
      {canEdit && problem === "series_folder" && isAdmin && candidateUrl && (
        <div className="mt-2">
          <ActionButton action={chooseSeriesFolder} input={{ event_id: eventId }} done={soon}>
            Use this folder for the series
          </ActionButton>
        </div>
      )}
      {canEdit && canMakeNew(problem) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {(problem === "namesake" || problem === "conflict") && candidateUrl && isAdmin && (
            <ActionButton action={resolveEventFolder} input={{ event_id: eventId, kind, choice: "use" as const }} done={soon}>
              Use this folder
            </ActionButton>
          )}
          <ActionButton action={resolveEventFolder} input={{ event_id: eventId, kind, choice: "new" as const }} variant="outline" done={soon}>
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" /> Make a new folder
          </ActionButton>
          <span className="text-xs">{problem === "trashed" ? "Drive empties its bin after 30 days – take out what you need first." : "Files in the old folder stay where they are."}</span>
        </div>
      )}
    </div>
  );
}
