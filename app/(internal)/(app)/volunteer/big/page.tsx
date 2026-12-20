import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { getViewer, createSessionClient } from "@/lib/supabase/session";
import { formatDateTime, formatShortDate, nowMs } from "@/lib/dates";
import { loadCallsForMe } from "@/lib/bigEvents";
import { EmptyState } from "@/components/ui";
import { BigCallCard } from "./BigCallCard";

export const metadata: Metadata = { title: "Trips & big events · Volunteer" };

// Weekend trips and special events (round 2026-12-20): the Events team
// looks for their OCs and helpers with a call – open to every member or to
// the people it invites. Members say they would like to help; the Events
// team picks.
export default async function BigCallsPage() {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const calls = await loadCallsForMe(supabase, viewer.id, now);
  return (
    <div className="space-y-4" data-testid="big-calls">
      <p className="text-sm text-gray-600">Weekend trips and parties need their team early. Say you&apos;d like to help – the Events team picks the OCs and helpers and lets you know.</p>
      {calls.length ? (
        calls.map((c) => (
          <BigCallCard
            key={c.event.id}
            c={c}
            now={now}
            when={`${formatDateTime(c.event.starts_at)}${c.event.ends_at ? ` – ${formatShortDate(c.event.ends_at)}` : ""}`}
            closes={c.call.closesAt ? formatDateTime(c.call.closesAt) : null}
          />
        ))
      ) : (
        <EmptyState icon={Sparkles} title="No call right now">
          When the Events team looks for people for a weekend trip or a big party, it shows here and on Home.
        </EmptyState>
      )}
    </div>
  );
}
