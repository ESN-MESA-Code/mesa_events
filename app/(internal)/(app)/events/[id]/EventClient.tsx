"use client";

import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { cancelEvent, decideCancellation, dropOut, requestCancellation } from "@/app/actions/roster";
import { updateEvent } from "@/app/actions/planning";
import { CANCEL_CONSEQUENCES } from "@/lib/labels";
import { berlinInputToIso, formatDateTime } from "@/lib/dates";

export function DropOutButton({ assignmentId, role, title }: { assignmentId: string; role: "oc" | "helper"; title: string }) {
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-gray-500" onClick={() => setOpen(true)}>
        Drop out
      </Button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(dropOut, { assignment_id: assignmentId, reason: reason || undefined }, () => setOpen(false), `You dropped out of ${title}. Your slot is open for others now.`);
      }}
    >
      <Input aria-label="Reason (optional)" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 w-48" maxLength={500} />
      <Button size="sm" variant="destructive" disabled={pending}>
        Drop out as {role === "oc" ? "OC" : "helper"}
      </Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      <p className="w-full text-xs text-gray-500">Only the OC and the Events team see the reason. Please no health details – “can’t make it” is enough.</p>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </form>
  );
}

/** The Events team cancels a running event, with an optional reason for the Chat message. */
export function CancelEventForm({ eventId, title, when }: { eventId: string; title: string; when: string }) {
  const { run, pending, error, confirm } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Cancel the event…
      </Button>
    );
  }
  return (
    <form
      className="space-y-2"
      data-testid="cancel-event-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!(await confirm({ title: `Cancel ${title} on ${when}?`, body: CANCEL_CONSEQUENCES, confirmLabel: "Cancel the event", cancelLabel: "Keep it", danger: true }))) return;
        run(cancelEvent, { event_id: eventId, reason: reason.trim() || undefined }, () => setOpen(false), "Event cancelled.");
      }}
    >
      <Input aria-label="Reason for the team (optional)" placeholder="Reason for the team (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      <p className="text-xs text-gray-500">{CANCEL_CONSEQUENCES} The reason is posted in the Chat space.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="destructive" disabled={pending}>
          Cancel the event
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
          Keep it
        </Button>
      </div>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </form>
  );
}

/**
 * The event's planners give it a new date or time (2026-12-26): after the
 * roster was confirmed only dragging it to another day was left, and nothing
 * for the time. `month`: a planned month's event stays in its month.
 */
export function MoveEventForm({ eventId, title, starts, ends, month, told }: { eventId: string; title: string; starts: string; ends: string; month: string | null; told: boolean }) {
  const { run, pending, error, setError, confirm } = useAction();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ starts, ends });
  if (!open) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setV({ starts, ends });
          setOpen(true);
        }}
      >
        Change date or time…
      </Button>
    );
  }
  const consequences = told ? "The team is told in the Chat space, and calendars follow." : "Calendars follow by themselves.";
  return (
    <form
      className="space-y-3"
      data-testid="move-event-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.starts) return setError("When does it start?");
        if (v.ends && v.ends <= v.starts) return setError("The end must be after the start.");
        if (v.starts === starts && v.ends === ends) return setOpen(false);
        if (!(await confirm({ title: `Move ${title} to ${formatDateTime(berlinInputToIso(v.starts))}?`, body: consequences, confirmLabel: "Move it" }))) return;
        run(updateEvent, { id: eventId, starts_at: v.starts, ends_at: v.ends || null }, () => setOpen(false), told ? "Moved – the team is told in the Chat space in a few minutes." : "Moved.");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts" htmlFor="move-starts">
          <Input
            id="move-starts"
            type="datetime-local"
            value={v.starts}
            onChange={(e) => {
              const next = e.target.value;
              // The end moves along, so a day trip stays a day trip.
              const shift = next && v.starts && v.ends ? Date.parse(`${next}Z`) - Date.parse(`${v.starts}Z`) : 0;
              setV({ starts: next, ends: shift ? new Date(Date.parse(`${v.ends}Z`) + shift).toISOString().slice(0, 16) : v.ends });
            }}
          />
        </Field>
        <Field label="Ends (optional)" htmlFor="move-ends">
          <Input id="move-ends" type="datetime-local" value={v.ends} onChange={(e) => setV({ ...v, ends: e.target.value })} />
        </Field>
      </div>
      <p className="text-xs text-gray-500">
        {consequences}
        {month && ` It stays in ${month}, the month it was planned for.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending}>
          {pending ? "Moving…" : "Move it"}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
          Back
        </Button>
      </div>
      {error && <span role="alert" className="block text-xs text-red-600">{error}</span>}
    </form>
  );
}

/** The OC asks the Events team to cancel (round 2026-11-03): a reason, posted in Chat; the event runs until they decide. */
export function RequestCancellationForm({ eventId, title, when }: { eventId: string; title: string; when: string }) {
  const { run, pending, error, confirm } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} data-testid="request-cancellation">
        Ask the Events team to cancel…
      </Button>
    );
  }
  return (
    <form
      className="space-y-2"
      data-testid="request-cancellation-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!reason.trim()) return;
        if (!(await confirm({ title: `Ask to cancel ${title} on ${when}?`, body: "The Events team is told in Chat and decides. Until then the event stays on.", confirmLabel: "Send the request", cancelLabel: "Back" }))) return;
        run(requestCancellation, { event_id: eventId, reason: reason.trim() }, () => setOpen(false), "Request sent – the Events team decides.");
      }}
    >
      <Input aria-label="Why should it be cancelled?" placeholder="Why should it be cancelled?" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required />
      <p className="text-xs text-gray-500">The Events team is mentioned in the event&apos;s Chat space with your reason. The event stays on until they decide.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending || !reason.trim()}>
          Send the request
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
          Back
        </Button>
      </div>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </form>
  );
}

/**
 * An open cancellation request: the Events team cancels the event or keeps
 * it on (with a note for the OC); the OC can withdraw it.
 */
export function CancellationDecision({ requestId, title, when, canDecide, canWithdraw }: { requestId: string; title: string; when: string; canDecide: boolean; canWithdraw: boolean }) {
  const { run, pending, error, confirm } = useAction();
  const [keeping, setKeeping] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="mt-2 space-y-2" data-testid="cancellation-decision">
      {canDecide && !keeping && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={async () => {
              if (!(await confirm({ title: `Cancel ${title} on ${when}?`, body: CANCEL_CONSEQUENCES, confirmLabel: "Cancel the event", cancelLabel: "Back", danger: true }))) return;
              run(decideCancellation, { request_id: requestId, decision: "cancelled" }, undefined, "Event cancelled.");
            }}
          >
            Cancel the event
          </Button>
          <Button size="sm" variant="outline" onClick={() => setKeeping(true)}>
            Keep it on…
          </Button>
        </div>
      )}
      {canDecide && keeping && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim()) run(decideCancellation, { request_id: requestId, decision: "declined", note: note.trim() }, () => setKeeping(false), "The event stays on – the OC is told why.");
          }}
        >
          <Input aria-label="Why does it stay on? (for the OC)" placeholder="Why does it stay on? (for the OC)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} required />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending || !note.trim()}>
              Keep it on
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setKeeping(false)}>
              Back
            </Button>
          </div>
        </form>
      )}
      {canWithdraw && (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(decideCancellation, { request_id: requestId, decision: "withdrawn" }, undefined, "Request withdrawn.")}>
          Withdraw my request
        </Button>
      )}
      {error && <span role="alert" className="block text-xs text-red-600">{error}</span>}
    </div>
  );
}
