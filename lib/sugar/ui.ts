// Sugar Board UI logic (M1, spec "Feature: Sugar notes"): the compose help
// texts, author lines, card tints, relative dates, the homepage rotation,
// board paging and the unread pill. Pure – used by server and client
// components and tests/unit/sugarUi.test.ts.
import type { SugarCursor, SugarNote, SugarReactionKind, SugarTeam } from "@/lib/sugar/load";
import { SUGAR_TEAMS } from "@/lib/sugar/load";

/** The four soft card tints (spec "Visual design"); they carry no meaning. */
export const NOTE_TINTS = ["#FFF1E3", "#E3F5FC", "#FBE3F1", "#EEF6E2"] as const;

export function noteTint(index: number): (typeof NOTE_TINTS)[number] {
  return NOTE_TINTS[((index % NOTE_TINTS.length) + NOTE_TINTS.length) % NOTE_TINTS.length]!;
}

/** A slight tilt per card (degrees, within ±1.5) so a board looks like pinned paper; it settles on hover. */
const TILTS = [-1.2, 0.8, -0.4, 1.4, -1.5, 0.5, 1, -0.8] as const;
export function noteTilt(index: number): number {
  return TILTS[((index % TILTS.length) + TILTS.length) % TILTS.length]!;
}

export const MESSAGE_MAX = 500;
/** The counter under the message shows from this many characters. */
export const COUNTER_FROM = 400;
export const ALT_MAX = 120;
export const REPORT_REASON_MAX = 300;
/** The homepage card shows the next note after this long. */
export const ROTATE_MS = 8000;

export function showCounter(length: number): boolean {
  return length >= COUNTER_FROM;
}

/** "Jonas's", "IT team's" – for the help texts (the spec's "<name>'s"). */
export function possessive(name: string): string {
  return `${name}'s`;
}

/** The help text under Visibility and Signature (exact copy of the spec, "Compose" 7). */
export function composeHelpText(isPublic: boolean, anonymous: boolean, recipient: string | null): string {
  const name = recipient ?? "the person or team you pick";
  if (isPublic) {
    const theirs = recipient ? possessive(recipient) : "their";
    const base = `Shows on ${theirs} public board. Members can react. ${recipient ?? "They"} can hide it anytime.`;
    return anonymous ? `${base} Anonymous public notes wait for ${theirs} OK first. Only HR sees the author if it is reported.` : base;
  }
  return anonymous ? `Only ${name} sees this. Your name is hidden. Only HR sees it if the note is reported.` : `Only ${name} sees this.`;
}

/** First name of a full name ("Mia Member" → "Mia"). */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export type RecipientRef = { kind: "member"; id: string } | { kind: "team"; id: SugarTeam };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return !!value && UUID.test(value);
}

export function isSugarTeam(value: string | null | undefined): value is SugarTeam {
  return !!value && (SUGAR_TEAMS as readonly string[]).includes(value);
}

/** `?to=member:<id>` / `?to=team:<role>` → the recipient, or null when it is not one. */
export function parseRecipient(raw: string | null | undefined): RecipientRef | null {
  if (!raw) return null;
  const [kind, id] = raw.split(":", 2);
  if (kind === "member" && isUuid(id)) return { kind, id: id.toLowerCase() };
  if (kind === "team" && isSugarTeam(id)) return { kind, id };
  return null;
}

export function recipientParam(r: RecipientRef): string {
  return `${r.kind}:${r.id}`;
}

/** The compose link, prefilled ("Thank <name>", events, nudges). */
export function composeHref(to?: RecipientRef | null, eventId?: string | null): string {
  const q = new URLSearchParams();
  if (to) q.set("to", recipientParam(to));
  if (eventId) q.set("event", eventId);
  const s = q.toString();
  return s ? `/sugar/new?${s}` : "/sugar/new";
}

/** A board's path: the viewer's own board is /sugar. */
export function boardHref(to: RecipientRef, viewerId?: string): string {
  if (to.kind === "team") return `/sugar/t/${to.id}`;
  return to.id === viewerId ? "/sugar" : `/sugar/u/${to.id}`;
}

export function noteAnchor(id: string): string {
  return `note-${id}`;
}

/** Where a note lives: its recipient's board, scrolled to the note. */
export function noteHref(note: Pick<SugarNote, "id" | "recipient_id" | "recipient_team" | "visibility">, viewerId?: string): string {
  const to: RecipientRef | null = note.recipient_team ? { kind: "team", id: note.recipient_team } : note.recipient_id ? { kind: "member", id: note.recipient_id } : null;
  const base = to ? boardHref(to, viewerId) : "/sugar";
  const tab = note.visibility === "private" ? "?tab=private" : "";
  return `${base}${tab}#${noteAnchor(note.id)}`;
}

/**
 * "Jonas → you", "Anonymous → IT team", "A participant of Salzburg Trip → you".
 * `viewerId` turns the viewer's own name into "you".
 */
export function authorLine(note: Pick<SugarNote, "source" | "author_label" | "author_name" | "is_anonymous" | "event_title" | "recipient_id" | "recipient_name" | "is_mine">, viewerId?: string): { from: string; to: string } {
  let from = note.author_label;
  if (note.source === "participant" && !note.is_anonymous && !note.author_name) from = note.event_title ? `A participant of ${note.event_title}` : "A participant";
  if (note.is_mine) from = note.is_anonymous ? "You (anonymous)" : "You";
  const to = viewerId && note.recipient_id === viewerId ? "you" : (note.recipient_name ?? "a former member");
  return { from, to };
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then "12 Nov" (or "12 Nov 2025" in another year). */
export function relativeDate(iso: string, now: number): string {
  const t = Date.parse(iso);
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const d = new Date(t);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: "Europe/Berlin" });
}

export const REACTION_LABELS: Record<SugarReactionKind, string> = { heart: "Heart", clap: "Clap", laugh: "Laugh", sparkle: "Sparkle" };

/** A reaction button's accessible name: "Heart, 9". */
export function reactionName(kind: SugarReactionKind, count: number): string {
  return `${REACTION_LABELS[kind]}, ${count}`;
}

/** Optimistic toggle: the note's counts and my reactions after tapping `kind`. */
export function toggleReaction(
  reactions: Record<SugarReactionKind, number>,
  mine: readonly SugarReactionKind[],
  kind: SugarReactionKind
): { reactions: Record<SugarReactionKind, number>; mine: SugarReactionKind[] } {
  const on = mine.includes(kind);
  return {
    reactions: { ...reactions, [kind]: Math.max(0, reactions[kind] + (on ? -1 : 1)) },
    mine: on ? mine.filter((k) => k !== kind) : [...mine, kind],
  };
}

/** The next note of the homepage rotation (wraps; stays at 0 for 0–1 notes). */
export function nextIndex(index: number, count: number): number {
  return count > 1 ? (index + 1) % count : 0;
}

/** Whether the homepage card rotates now: more than one note, not paused, motion allowed. */
export function shouldRotate(count: number, paused: boolean, reducedMotion: boolean): boolean {
  return count > 1 && !paused && !reducedMotion;
}

/** Adds a loaded page to the notes shown, keeping the order and dropping repeats. */
export function mergeNotes<T extends { id: string }>(shown: readonly T[], page: readonly T[]): T[] {
  const seen = new Set(shown.map((n) => n.id));
  return [...shown, ...page.filter((n) => !seen.has(n.id))];
}

/** The cursor after the last note shown, or null when the page was not full (the end). */
export function nextCursor(page: readonly Pick<SugarNote, "id" | "created_at">[], pageSize: number): SugarCursor | null {
  const last = page.at(-1);
  return page.length === pageSize && last ? { before_at: last.created_at, before_id: last.id } : null;
}

/** "2 new notes" / "1 note waits for your OK" for the homepage pill; null when there is nothing new. */
export function unreadPill(unread: number, pending: number): string | null {
  if (unread > 0) return unread === 1 ? "1 new note" : `${unread} new notes`;
  if (pending > 0) return pending === 1 ? "1 note waits for your OK" : `${pending} notes wait for your OK`;
  return null;
}

/** The nav badge: unread plus pending, "9+" above nine; null at zero. */
export function unreadBadge(unread: number, pending: number): string | null {
  const n = unread + pending;
  return n <= 0 ? null : n > 9 ? "9+" : String(n);
}

/**
 * The send error for people: the database's rate limits (MS429 / MS430)
 * come back with their own messages; these say it warmly with the name.
 */
export function friendlySendError(message: string, recipientName: string | null): string {
  if (/a lot of sugar for one day/i.test(message)) return "You have sent 10 notes today – that is a lot of sugar! Try again tomorrow.";
  if (/already sent them 3 notes today/i.test(message)) return `You have already sent ${recipientName ?? "them"} 3 notes today. Save some sugar for tomorrow.`;
  return message;
}

/** Empty states (exact copy of the spec). */
export function emptyBoardText(own: boolean, name: string): string {
  return own ? "No sugar yet. Notes people write you will land here." : `Be the first to thank ${name}.`;
}
