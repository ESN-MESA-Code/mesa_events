import { Suspense } from "react";
import { Clock, MapPin, Navigation, Ticket, Users } from "lucide-react";
import { loadEventForPage } from "@/lib/events";
import { eventTimeRange, formatCents, formatDateTime, nowMs } from "@/lib/dates";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { TAB_LABEL, nextStep } from "@/lib/checklist";
import { checklistInput } from "@/lib/eventStatus";
import { hasRole, isBoard } from "@/lib/roles";
import { Badge } from "@/components/ui";
import { DateTile } from "@/components/DateTile";
import { EventStatusBadge } from "@/components/status";
import { EventTabs } from "./EventTabs";
import { eventMeeting, meetingShort } from "@/lib/meeting";
import { venue } from "@/lib/calendarView";
import { eventAddress, formatVenue } from "@/lib/address";
import { appreciationEnabled } from "@/lib/features";
import { loadParticipantNotesWaiting } from "@/lib/feedback/notes";
import { coercePlaybook, hasDebrief, loadEarlierRuns } from "@/lib/playbook";

/**
 * Every tab of an event under one header (redesign 2026-11-07, like the
 * Home and My events cards): the day as a date tile, status and the
 * viewer's role first, the title, when and where. Since the overhaul of
 * 2026-12-20 the tabs are the header's foot. No next-step strip any more: the
 * overview's status list says what is left, and a dot marks the tab where the
 * next step is.
 */
export default async function EventLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  const { event, myAssignment, supabase, viewer, isEvents, isOc, descriptionDeadline } = await loadEventForPage(id);
  const cash = !!myAssignment || isEvents || hasRole(viewer.roles, "finance") || isBoard(viewer.roles);
  // Participant feedback (appreciation): the OC and executives, with a note when thank-yous wait for an OK.
  // Only once the event has started: before, there is nothing to read or ask (overhaul 2026-12-20).
  const started = Date.parse(event.starts_at) <= nowMs();
  const feedback = started && (isOc || isBoard(viewer.roles)) && (await appreciationEnabled());
  const waiting = feedback ? ((await loadParticipantNotesWaiting(supabase, [id]))[0]?.waiting ?? 0) : 0;

  // The OC's (or helper's) one next step, on every tab.
  const step = myAssignment ? nextStep(await checklistInput(supabase, event, descriptionDeadline, viewer.id), myAssignment.role as "oc" | "helper") : null;
  const notes: Partial<Record<string, string>> = step?.kind === "action" ? { [TAB_LABEL[step.tab]]: "Your next step is here" } : {};
  // The Playbook (2026-12-21) for the event's team: before the event, notes an earlier run left; once it has
  // ended, a dot until the debrief is written.
  if ((myAssignment || isEvents) && !["dropped", "cancelled"].includes(event.status)) {
    if (!started) {
      if ((await loadEarlierRuns(supabase, event, 1, false)).length) notes.Playbook = "Notes from the last run";
    } else if (Date.parse(event.ends_at ?? event.starts_at) <= nowMs() && myAssignment) {
      const { data: pb } = await supabase.from("event_playbooks").select("*").eq("event_id", id).maybeSingle();
      if (!hasDebrief(coercePlaybook(pb as unknown as Record<string, unknown> | null))) notes.Playbook = "Write the debrief for the next team";
    }
  }
  if (waiting) notes.Feedback = waiting === 1 ? "A thank-you waits for your OK" : `${waiting} thank-yous wait for your OK`;
  const off = event.status === "cancelled" || event.status === "dropped";
  const meeting = meetingShort(eventMeeting(event));
  // The full address in the header (round 2026-12-20: the overview no longer repeats it).
  const place = formatVenue(event.location, eventAddress(event)) || venue(event.location);

  return (
    <div className="space-y-5">
      {/* No "← back" link above the header (round 2026-12-20): the menu does it, and it took a row. */}
      <header className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex gap-3 px-4 py-3 sm:gap-4 sm:px-5">
          <DateTile iso={event.starts_at} endIso={event.ends_at} tone={off ? "muted" : "default"} className="self-center" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span data-testid="event-status">
                <EventStatusBadge status={event.status} />
              </span>
              {event.type !== "standard" && <Badge>{EVENT_TYPE_LABELS[event.type]}</Badge>}
              {myAssignment && (
                <span className="inline-flex items-center rounded-full bg-esn px-2 py-0.5 text-xs font-semibold text-white">You: {myAssignment.role === "oc" ? "OC" : "helper"}</span>
              )}
            </div>
            <h1 className={`mt-1 text-lg font-bold leading-snug break-words sm:text-xl ${off ? "text-gray-500 line-through" : "text-gray-900"}`} data-testid="event-title">
              {event.title}
            </h1>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-gray-600">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                {/* Only the times: the day is in the tile beside (round 2026-12-20); the full date for screen readers, the tile is hidden from them. */}
                <span className="sr-only">
                  {formatDateTime(event.starts_at)}
                  {event.ends_at && ` until ${formatDateTime(event.ends_at)}`},{" "}
                </span>
                <span aria-hidden="true" data-testid="event-time">
                  {eventTimeRange(event.starts_at, event.ends_at)}
                </span>
              </span>
              {place && (
                <span className="inline-flex min-w-0 items-center gap-1.5" title={place}>
                  <MapPin className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                  <span className="truncate" data-testid="event-location">
                    {place}
                  </span>
                </span>
              )}
              {meeting && (
                <span className="inline-flex items-center gap-1.5">
                  <Navigation className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                  <span data-testid="event-meeting">{meeting}</span>
                </span>
              )}
              {/* Participants and price (round 2026-12-20: the overview's Details panel is gone). */}
              {event.capacity !== null && (
                <span className="inline-flex items-center gap-1.5" data-testid="event-capacity">
                  <Users className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                  up to {event.capacity}
                </span>
              )}
              {event.price_cents !== null && (
                <span className="inline-flex items-center gap-1.5" data-testid="event-price">
                  <Ticket className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                  {event.price_cents === 0 ? "Free" : formatCents(event.price_cents)}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="border-t border-gray-100">
          <Suspense>
            <EventTabs id={id} notes={notes} cash={cash} feedback={feedback} />
          </Suspense>
        </div>
      </header>
      {children}
    </div>
  );
}
