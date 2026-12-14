// Participant thank-yous waiting for an OK (M2), for the event page and the
// Home hint: sugar_event_pending() / sugar_participant_waiting() (migration
// 20261213002000). The database returns only notes the viewer may approve
// (the event's active OC, Board/HR); approve / decline with the existing
// approveSugar / declineSugar actions (a batch to several OCs at once).
import type { Db } from "@/lib/supabase/session";
import type { SugarNote } from "@/lib/sugar/load";

export interface ParticipantNote extends SugarNote {
  /** Copies of the note (one per OC it went to); decided together. */
  batch_size: number;
  /** First names of the OCs it went to. */
  recipients: string[];
}

/** The event's participant notes waiting for the viewer's OK, oldest first. */
export async function loadEventParticipantNotes(supabase: Db, eventId: string): Promise<ParticipantNote[]> {
  const { data, error } = await supabase.rpc("sugar_event_pending", { event: eventId });
  if (error) throw new Error(`participant notes: ${error.message}`);
  return (data ?? []) as unknown as ParticipantNote[];
}

export interface NotesWaiting {
  eventId: string;
  eventTitle: string;
  /** Thank-yous (a batch counts once) waiting for the viewer's OK. */
  waiting: number;
}

/**
 * For Home: per event of `eventIds` (at most 50), how many participant
 * thank-yous wait for the viewer's OK – events with none, or where the
 * viewer may not decide, are left out. Newest event first. Link each to
 * `/events/<id>/feedback#waiting`.
 */
export async function loadParticipantNotesWaiting(supabase: Db, eventIds: string[]): Promise<NotesWaiting[]> {
  if (!eventIds.length) return [];
  const { data, error } = await supabase.rpc("sugar_participant_waiting", { event_ids: eventIds.slice(0, 50) });
  if (error) throw new Error(`participant notes waiting: ${error.message}`);
  return (data ?? []).map((r) => ({ eventId: r.event_id, eventTitle: r.event_title, waiting: r.waiting }));
}
