import { RefreshCw } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { DriveProblemNote } from "@/components/DriveProblemNote";
import { PlanPicker } from "./PlanPicker";
import { remakeEventFile, syncWorkspace } from "@/app/actions/playbook";
import { canRemake, FILE_PROBLEMS, folderUsable, type FileProblem } from "@/lib/driveProblems";
import { DESCRIPTION_DOC, INFO_DOC, PHOTOS_LINK, PLAN_DOC } from "@/lib/workspace";

const FILE_NAMES: Record<string, string> = { description: DESCRIPTION_DOC, info: INFO_DOC, photos_link: PHOTOS_LINK, plan: PLAN_DOC };

/**
 * Only while a person has to put something right in the event's Drive folder (2026-12-29): why the app stopped, and
 * the way on. The folder itself opens from the event's header; there is no list of its files here any more.
 */
export function DriveTrouble({
  eventId,
  workspace,
  canEdit,
  isAdmin,
  canRepair,
  running,
}: {
  eventId: string;
  workspace: { folder_url: string | null; drive_problem: string | null; candidate_url: string | null; held_url: string | null; file_problems: unknown; plan_found: unknown } | null;
  canEdit: boolean;
  isAdmin: boolean;
  canRepair: boolean;
  /** Confirmed, under-staffed or done: the app looks after the folder of these. */
  running: boolean;
}) {
  if (!workspace) return null;
  const problem = workspace.drive_problem;
  const files = workspace.folder_url && folderUsable(problem) ? Object.entries((workspace.file_problems ?? {}) as Record<string, FileProblem>) : [];
  if (!problem && !files.length) return null;
  const mayLook = running && (canEdit || (isAdmin && !!(workspace.folder_url || workspace.held_url)));
  return (
    <section id="workspace" className="scroll-mt-4 rounded-2xl border border-amber-200 bg-white p-4 shadow-card sm:px-6 [&_button]:min-h-11" data-testid="workspace">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="font-semibold">The Drive folder needs attention</h2>
        {mayLook && (
          <ActionButton action={syncWorkspace} input={{ event_id: eventId }} variant="ghost" done="Looking in Drive – this updates in a moment.">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Look again
          </ActionButton>
        )}
      </header>
      {problem && <DriveProblemNote eventId={eventId} kind="workspace" problem={problem} candidateUrl={workspace.candidate_url} heldUrl={workspace.held_url} canEdit={canRepair} isAdmin={isAdmin} />}
      {files.length > 0 && (
        <ul className="space-y-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="file-problems">
          {files.map(([kind, why]) => (
            <li key={kind} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <b>{FILE_NAMES[kind] ?? kind}</b> {FILE_PROBLEMS[why] ?? "needs a look in Drive."}
                {canRemake(why, kind) && canEdit && running && why !== "choose" && " Look in the folder first: is it really not there?"}
              </span>
              {canRemake(why, kind) && canEdit && running && (
                <ActionButton action={remakeEventFile} input={{ event_id: eventId, file: kind }} variant="outline" done="It is made again in a moment.">
                  {why === "choose" ? "Make a new one" : "Make it again"}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {files.some(([kind]) => kind === "plan") && canEdit && running && <PlanPicker eventId={eventId} found={(workspace.plan_found ?? []) as Array<{ id: string; name: string }>} />}
    </section>
  );
}
