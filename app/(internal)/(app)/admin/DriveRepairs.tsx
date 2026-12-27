import Link from "next/link";
import { ExternalLink, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { formatShortDate } from "@/lib/dates";
import { problemText } from "@/lib/driveProblems";
import { plural } from "@/lib/plural";
import type { Database } from "@/types/database";

type Repair = Database["public"]["Functions"]["drive_repairs"]["Returns"][number];

const Drive = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-esn hover:underline">
    {children} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
  </a>
);

/**
 * Folders in Drive only a person can put right (2026-12-27, drive_repairs()): a members' event whose album others
 * can open, a folder two events (or somebody else) have a claim to, or a workspace the app stopped at while an old
 * link to the photo folder may still be in it. And whether the weekly look at members' albums keeps up. The app
 * deletes nothing in Drive; an event leaves the list by itself after the next look.
 */
export function DriveRepairs({ events, albums }: { events: Repair[]; albums: { albums: number; overdue: number } }) {
  return (
    <Card id="drive-repairs" data-testid="drive-repairs">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TriangleAlert className="h-5 w-5 text-amber-600" aria-hidden="true" />
          Folders to put right in Drive
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-gray-100">
          {events.map((e) => (
            <li key={e.event_id} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
              <p>
                <Link href={`/events/${e.event_id}/${e.photos_problem ? "hand-in#photos" : "playbook?files=open#workspace"}`} className="font-medium text-gray-900 hover:underline">
                  {e.title}
                </Link>{" "}
                <span className="text-xs text-gray-500">· {formatShortDate(e.starts_at)}</span>
              </p>
              {e.photos_problem && (
                <p className="text-gray-600">
                  Photos: {problemText(e.photos_problem)} {e.photos_url && <Drive href={e.photos_url}>Photo folder</Drive>}
                </p>
              )}
              {e.workspace_problem && e.workspace_problem !== "access" && (
                <p className="text-gray-600">
                  Workspace: {problemText(e.workspace_problem)}{" "}
                  {e.workspace_url && !["conflict", "series_folder"].includes(e.workspace_problem) ? (
                    <>
                      “Event info” and “Photos” in it may still lead to an old photo folder. <Drive href={e.workspace_url}>Workspace</Drive>
                    </>
                  ) : (
                    <>
                      {e.workspace_url && <Drive href={e.workspace_url}>Workspace</Drive>}{" "}
                      <Link href={`/events/${e.event_id}/playbook?files=open#workspace`} className="font-medium text-esn hover:underline">
                        Decide on the Playbook tab
                      </Link>
                    </>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
        {!!events.length && <p className="mt-3 text-xs text-gray-500">Put it right in Drive, then press “Check again” in the event&apos;s hand-in, or “Look again” on its Playbook tab.</p>}
        {!!albums.overdue && (
          <p className="mt-3 text-sm text-gray-600" data-testid="album-checks">
            {albums.overdue} of {plural(albums.albums, "photo folder")} of members&apos; events: not checked in the last week whether others can open them. The app does this by itself. If checks remain overdue, review the photo jobs below.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
