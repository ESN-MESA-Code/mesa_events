// Sugar Board reads for server components (M1): thin, typed wrappers of the
// security-definer RPCs of migration 20261213000200. The database decides
// per viewer what they may see – anonymous authors never come back (except
// to Board/HR in loadSugarAdminQueue) – so these only shape the result.
import type { Db } from "@/lib/supabase/session";
import type { Database } from "@/types/database";

/** Teams with a board: roles as teams (executive = Board, admin = IT). */
export const SUGAR_TEAMS = ["executive", "events", "comms", "finance", "hr", "admin", "vice_president"] as const;
export type SugarTeam = (typeof SUGAR_TEAMS)[number];
export const SUGAR_REACTIONS = ["heart", "clap", "laugh", "sparkle"] as const satisfies readonly Database["public"]["Enums"]["sugar_reaction_kind"][];
export type SugarReactionKind = (typeof SUGAR_REACTIONS)[number];
export type SugarStatus = Database["public"]["Enums"]["sugar_status"];

/** A note as a member may see it (private.sugar_view()). */
export interface SugarNote {
  id: string;
  created_at: string;
  source: "member" | "participant";
  visibility: "public" | "private";
  status: SugarStatus;
  is_anonymous: boolean;
  /** null when anonymous or from a participant. */
  author_id: string | null;
  /** Full name of a member author, the name a participant typed, null when anonymous. */
  author_name: string | null;
  /** "Anonymous", the author's first name, "A participant", "A former member". */
  author_label: string;
  /** The viewer wrote it (also for their anonymous notes; only ever about the viewer). */
  is_mine: boolean;
  recipient_id: string | null;
  recipient_team: SugarTeam | null;
  /** Full name, or the team's board name ("IT team"). */
  recipient_name: string | null;
  event_id: string | null;
  event_title: string | null;
  body: string;
  /** Canonical SVG (lib/sugar/svg.ts) – render with svgDataUrl() in an <img>. */
  drawing_svg: string | null;
  drawing_alt: string | null;
  /** Counts per kind; null for notes that take no reactions (private, pending). */
  reactions: Record<SugarReactionKind, number> | null;
  my_reactions: SugarReactionKind[];
  can_react: boolean;
  can_hide: boolean;
  can_approve: boolean;
  can_delete: boolean;
}

/** A row of the Board/HR queue: a reported note (author revealed) or a participant note awaiting approval. */
export type SugarQueueItem = SugarNote &
  (
    | {
        queue: "report";
        revealed_author_id: string | null;
        revealed_author_name: string | null;
        status_before_report: SugarStatus | null;
        reports: { id: string; reason: string; created_at: string; reporter_name: string | null }[];
      }
    | { queue: "participant_pending"; batch_size: number }
  );

export type BoardRef = { kind: "member"; id: string } | { kind: "team"; id: SugarTeam };
export interface SugarCursor {
  before_at: string;
  before_id: string;
}
export interface BoardPage {
  notes: SugarNote[];
  /** Pass back for the next page; null at the end. */
  next: SugarCursor | null;
}

export const BOARD_PAGE_SIZE = 20;

function rows<T>(res: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return (res.data ?? []) as T[];
}

/** One page of a board, newest first. The private tab throws for anyone but the recipient / the team. */
export async function loadSugarBoard(supabase: Db, board: BoardRef, tab: "public" | "private" = "public", cursor: SugarCursor | null = null, limit = BOARD_PAGE_SIZE): Promise<BoardPage> {
  const notes = rows<SugarNote>(
    await supabase.rpc("sugar_board", {
      board_kind: board.kind,
      board_id: board.id,
      tab,
      before_at: cursor?.before_at,
      before_id: cursor?.before_id,
      max_rows: limit,
    }),
    "sugar board"
  );
  const last = notes.at(-1);
  return { notes, next: notes.length === limit && last ? { before_at: last.created_at, before_id: last.id } : null };
}

/** The newest public notes across MESA (homepage "Latest sugar"; at most 12). */
export async function loadLatestSugar(supabase: Db, count = 3): Promise<SugarNote[]> {
  return rows<SugarNote>(await supabase.rpc("sugar_latest", { max_rows: count }), "latest sugar");
}

/** Notes waiting for the viewer's OK ("Waiting for your OK"; participant notes of events they are OC of). */
export async function loadPendingSugar(supabase: Db): Promise<SugarNote[]> {
  return rows<SugarNote>(await supabase.rpc("sugar_pending_for_me"), "pending sugar");
}

/** Unread notes on the viewer's own and team boards, and notes waiting for their OK. */
export async function loadSugarUnread(supabase: Db): Promise<{ unread: number; pending: number }> {
  const [row] = rows<{ unread: number; pending: number }>(await supabase.rpc("sugar_unread_count"), "unread sugar");
  return { unread: row?.unread ?? 0, pending: row?.pending ?? 0 };
}

/** When the viewer last wrote a note (anonymous ones too); null when never. */
export async function loadLastSugarSent(supabase: Db): Promise<string | null> {
  const { data, error } = await supabase.rpc("sugar_last_sent");
  if (error) throw new Error(`last sugar: ${error.message}`);
  return data ?? null;
}

export interface SugarTeamInfo {
  team: SugarTeam;
  /** "Board", "IT team", … */
  label: string;
  /** The viewer is on it (its private tab and unread count). */
  mine: boolean;
}

export async function loadSugarTeams(supabase: Db): Promise<SugarTeamInfo[]> {
  return rows<SugarTeamInfo>(await supabase.rpc("sugar_teams"), "sugar teams");
}

export interface SugarRecipients {
  members: { id: string; name: string }[];
  teams: SugarTeamInfo[];
}

/** Everyone a member can thank (compose combobox): members by name (not the viewer) and the teams. */
export async function loadSugarRecipients(supabase: Db, viewerId: string): Promise<SugarRecipients> {
  const [members, teams] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email").neq("id", viewerId).order("full_name"),
    loadSugarTeams(supabase),
  ]);
  if (members.error) throw new Error(`recipients: ${members.error.message}`);
  return {
    members: (members.data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email.split("@")[0]! })),
    teams,
  };
}

/** Board/HR only (throws for anyone else): reported notes with their author, participant notes awaiting approval. */
export async function loadSugarAdminQueue(supabase: Db): Promise<SugarQueueItem[]> {
  return rows<SugarQueueItem>(await supabase.rpc("sugar_admin_queue"), "sugar queue");
}

/** Who reacted to a public note (tooltip / long-press list). */
export async function loadSugarReactors(supabase: Db, noteId: string): Promise<{ kind: SugarReactionKind; member_id: string; name: string }[]> {
  return rows(await supabase.rpc("sugar_note_reactors", { note: noteId }), "reactors");
}

/** Events for the compose screen's "For event" chips: the viewer's last `count` events as OC or helper that took place. */
export async function loadMyRecentEvents(supabase: Db, viewerId: string, count = 6): Promise<{ id: string; title: string; starts_at: string }[]> {
  const { data, error } = await supabase
    .from("assignments")
    .select("events!inner(id, title, starts_at, status)")
    .eq("profile_id", viewerId)
    .eq("status", "active")
    .lte("events.starts_at", new Date().toISOString())
    .in("events.status", ["confirmed", "understaffed", "completed"])
    .order("starts_at", { referencedTable: "events", ascending: false })
    .limit(50);
  if (error) throw new Error(`recent events: ${error.message}`);
  const events = (data ?? []).map((a) => a.events as unknown as { id: string; title: string; starts_at: string });
  return events.sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, count).map(({ id, title, starts_at }) => ({ id, title, starts_at }));
}
