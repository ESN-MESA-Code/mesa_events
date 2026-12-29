// The event header's two ways out (2026-12-29): its Chat space and its Drive folder, or in a few words why there is none yet.
import { folderUsable, problemText } from "@/lib/driveProblems";

export type EventLink =
  | { state: "open"; href: string; title?: string }
  /** The Events team may have it made now. */
  | { state: "create" }
  /** Nothing to open yet; `href` is where somebody can do something about it. */
  | { state: "waiting"; text: string; href?: string; title?: string };

export interface EventLinksInput {
  id: string;
  status: string;
  upcoming: boolean;
  isEvents: boolean;
  chat: { url: string | null; requested: boolean };
  workspace: { folder_url: string | null; folder_path: string | null; series_id: string | null; drive_problem: string | null } | null;
}

const OFF = ["draft", "dropped", "cancelled"];

export function chatLink({ status, upcoming, isEvents, chat }: EventLinksInput): EventLink | null {
  if (chat.url) return { state: "open", href: chat.url };
  if (!chat.requested && isEvents && !["draft", "dropped"].includes(status)) return { state: "create" };
  if (!upcoming || OFF.includes(status)) return null;
  return { state: "waiting", text: chat.requested ? "Chat space is being created" : "Chat space comes with the confirmed roster" };
}

export function driveLink({ id, status, upcoming, workspace: w }: EventLinksInput): EventLink | null {
  const problem = w?.drive_problem ?? null;
  if (w?.folder_url && folderUsable(problem)) return { state: "open", href: w.folder_url, title: w.folder_path?.split("/").filter(Boolean).join(" / ") };
  if (OFF.includes(status)) return null;
  if (problem && problem !== "series") return { state: "waiting", text: "Drive folder needs attention", href: `/events/${id}/playbook#workspace`, title: problemText(problem) ?? undefined };
  if (!upcoming) return null;
  // Settled when the idea is accepted (lib/actions/series.ts); open only for events from before 2026-12-27 and names taken in Drive.
  if (!w?.series_id) return { state: "waiting", text: "Set up Drive folder", href: `/events/${id}#series` };
  return { state: "waiting", text: ["confirmed", "understaffed"].includes(status) ? "Drive folder is being created" : "Drive folder comes with the confirmed roster" };
}
