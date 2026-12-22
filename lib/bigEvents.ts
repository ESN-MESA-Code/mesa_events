// Weekend trips and special events on their own track (round 2026-12-20):
// shapes and loaders for the Events team's "Big events" pages, the
// Volunteer tab and Home. RLS decides what the viewer reads.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const BIG_EVENT_TYPES = ["weekend_trip", "special"] as const;
export type BigEventType = (typeof BIG_EVENT_TYPES)[number];

export const isBigType = (type: string | null | undefined): type is BigEventType => !!type && (BIG_EVENT_TYPES as readonly string[]).includes(type);

/** Made on the big-event track (no month's schedule); older specials of a month keep the roster's ways. */
export const onBigTrack = (e: { type: string; cycle_id: string | null; source?: string | null }) => isBigType(e.type) && !e.cycle_id && (e.source ?? "platform") === "platform";

/** An internal event: for MESA members only (round 2026-12-21) – never on the website or ESN Activities. */
export const isMembersOnly = (e: { audience?: string | null }) => e.audience === "members";

/**
 * On the own track (private.on_own_track()): a big event made on it, or an
 * internal event – made outside the months, staffed by a call, run again
 * with "Run it again".
 */
export const onOwnTrack = (e: { type: string; cycle_id: string | null; source?: string | null; audience?: string | null }) =>
  !e.cycle_id && (e.source ?? "platform") === "platform" && (isBigType(e.type) || isMembersOnly(e));

export type CallAudience = "everyone" | "invited";
export type Wants = "oc" | "helper" | "either";
export type AnswerStatus = "applied" | "picked" | "not_picked" | "withdrawn";

export const WANTS_LABEL: Record<Wants, string> = { oc: "as OC", helper: "as helper", either: "as OC or helper" };

export interface BigCall {
  eventId: string;
  audience: CallAudience;
  message: string;
  closesAt: string | null;
  closedAt: string | null;
}

/** Open: not closed and its closing date not passed. */
export function callOpen(c: Pick<BigCall, "closesAt" | "closedAt"> | null, now: number): boolean {
  return !!c && !c.closedAt && (!c.closesAt || Date.parse(c.closesAt) > now);
}

export const toCall = (r: Database["public"]["Tables"]["big_event_calls"]["Row"]): BigCall => ({
  eventId: r.event_id,
  audience: r.audience as CallAudience,
  message: r.message,
  closesAt: r.closes_at,
  closedAt: r.closed_at,
});

export interface OpenCallForMe {
  call: BigCall;
  event: { id: string; title: string; type: string; starts_at: string; ends_at: string | null; location: string | null; ocs_needed: number; helpers_needed: number };
  invited: boolean;
  myAnswer: { wants: Wants; note: string; status: AnswerStatus } | null;
  onTeam: boolean;
}

/**
 * The calls the member may answer, soonest event first: open ones, and
 * closed ones they answered (to see how it went).
 */
export async function loadCallsForMe(supabase: SupabaseClient<Database>, profileId: string, now: number): Promise<OpenCallForMe[]> {
  const { data: calls } = await supabase
    .from("big_event_calls")
    .select("*, events!inner(id, title, type, starts_at, ends_at, location, ocs_needed, helpers_needed, status)")
    .in("events.status", ["scheduled", "understaffed", "confirmed"])
    .gt("events.starts_at", new Date(now).toISOString());
  const ids = (calls ?? []).map((c) => c.event_id);
  if (!ids.length) return [];
  const [{ data: invites }, { data: answers }, { data: mine }] = await Promise.all([
    supabase.from("big_event_invites").select("event_id").eq("profile_id", profileId).in("event_id", ids),
    supabase.from("big_event_applications").select("event_id, wants, note, status").eq("profile_id", profileId).in("event_id", ids),
    supabase.from("assignments").select("event_id").eq("profile_id", profileId).eq("status", "active").in("event_id", ids),
  ]);
  const invited = new Set((invites ?? []).map((i) => i.event_id));
  const answered = new Map((answers ?? []).map((a) => [a.event_id, a]));
  const onTeam = new Set((mine ?? []).map((a) => a.event_id));
  return (calls ?? [])
    .map((c) => {
      const a = answered.get(c.event_id);
      return {
        call: toCall(c),
        event: c.events as unknown as OpenCallForMe["event"],
        invited: invited.has(c.event_id),
        myAnswer: a ? { wants: a.wants as Wants, note: a.note, status: a.status as AnswerStatus } : null,
        onTeam: onTeam.has(c.event_id),
      };
    })
    .filter((x) => x.call.audience === "everyone" || x.invited)
    .filter((x) => callOpen(x.call, now) || (x.myAnswer && x.myAnswer.status !== "withdrawn") || x.onTeam)
    .sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));
}

/** Calls the member can still answer (not answered, not on the team): Home and the tab's dot. */
export const answerable = (xs: OpenCallForMe[], now: number) => xs.filter((x) => callOpen(x.call, now) && !x.onTeam && (!x.myAnswer || x.myAnswer.status === "withdrawn"));
