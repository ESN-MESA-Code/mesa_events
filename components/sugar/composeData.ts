// What the compose screen needs (server only): who can be thanked, the
// viewer's recent events (and a prefilled one that is not among them), the
// prefill from ?to= / ?event=.
import type { Db, Viewer } from "@/lib/supabase/session";
import { loadMyRecentEvents, loadSugarRecipients, type SugarRecipients } from "@/lib/sugar/load";
import { isUuid, parseRecipient, type RecipientRef } from "@/lib/sugar/ui";

export interface ComposeData {
  recipients: SugarRecipients;
  events: { id: string; title: string; starts_at: string }[];
  initialTo: RecipientRef | null;
  initialEvent: string | null;
  viewerFirstName: string;
}

export async function loadComposeData(supabase: Db, viewer: Viewer, params: { to?: string | string[]; event?: string | string[] }): Promise<ComposeData> {
  const toParam = Array.isArray(params.to) ? params.to[0] : params.to;
  const eventParam = Array.isArray(params.event) ? params.event[0] : params.event;
  const [recipients, events] = await Promise.all([loadSugarRecipients(supabase, viewer.id), loadMyRecentEvents(supabase, viewer.id, 6)]);
  let to = parseRecipient(toParam);
  // Not yourself, and only someone in the list.
  if (to?.kind === "member" && !recipients.members.some((m) => m.id === to!.id)) to = null;
  let initialEvent: string | null = null;
  if (isUuid(eventParam)) {
    const id = eventParam.toLowerCase();
    if (events.some((e) => e.id === id)) initialEvent = id;
    else {
      const { data } = await supabase.from("events").select("id, title, starts_at").eq("id", id).maybeSingle();
      if (data) {
        events.unshift({ id: data.id, title: data.title, starts_at: data.starts_at });
        initialEvent = data.id;
      }
    }
  }
  return { recipients, events, initialTo: to, initialEvent, viewerFirstName: viewer.name.split(/\s+/)[0] || viewer.name };
}
