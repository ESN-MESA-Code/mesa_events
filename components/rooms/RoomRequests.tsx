"use client";

import { useState } from "react";
import { DoorOpen, Plus } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { cancelRoomRequest, requestRoom } from "@/app/actions/rooms";
import { formatDateTime, isoToBerlinInput } from "@/lib/dates";
import { ROOM_SIZES, ROOM_STATUS, type RoomRequest, type RoomSize } from "@/lib/eventPlanning";

/**
 * University rooms for the event (round 2026-12-19): the OC asks HR for one
 * or more rooms – from when to when, for how many, what size, what else –
 * and follows each request here. When HR books one, the room and its
 * address go into the event (and the description's venue).
 */
export function RoomRequests({
  eventId,
  rooms,
  canRequest,
  defaultStart,
  defaultEnd,
  defaultPeople,
}: {
  eventId: string;
  rooms: RoomRequest[];
  canRequest: boolean;
  defaultStart: string;
  defaultEnd: string;
  defaultPeople: number | null;
}) {
  const live = rooms.filter((r) => r.status !== "cancelled");
  const [editing, setEditing] = useState<RoomRequest | "new" | null>(null);
  return (
    <div className="space-y-3 text-sm" data-testid="room-requests">
      {live.length === 0 && !editing && <p className="text-gray-600">Need a room at the university? HR books it – ask here and follow the request.</p>}
      <ul className="space-y-2">
        {live.map((r) => (
          <li key={r.id} className="rounded-xl border border-gray-200 p-3" data-testid="room-request">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {formatDateTime(r.startsAt)} – {formatDateTime(r.endsAt).split(", ").pop()}
              </span>
              <Badge tone={ROOM_STATUS[r.status].tone}>{ROOM_STATUS[r.status].label}</Badge>
            </div>
            <p className="text-gray-600">
              {r.people} people · {ROOM_SIZES.find((s) => s.id === r.size)?.label}
              {r.requirements && ` · ${r.requirements}`}
            </p>
            {r.status === "booked" && (
              <p className="mt-1 font-medium text-emerald-800">
                {r.room}
                {r.address && <span className="font-normal text-gray-600"> · {r.address}</span>}
              </p>
            )}
            {r.hrNote && <p className="mt-1 text-gray-700">HR: {r.hrNote}</p>}
            {canRequest && (r.status === "requested" || r.status === "booked") && (
              <div className="mt-2 flex gap-2">
                {r.status === "requested" && (
                  <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                    Change
                  </Button>
                )}
                <CancelRoom id={r.id} booked={r.status === "booked"} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {canRequest && !editing && (
        <Button size="sm" variant="outline" onClick={() => setEditing("new")} data-testid="room-request-new">
          <Plus className="h-4 w-4" aria-hidden="true" /> {live.length ? "Ask for another room" : "Ask HR for a room"}
        </Button>
      )}
      {canRequest && editing && (
        <RoomForm
          eventId={eventId}
          request={editing === "new" ? null : editing}
          defaults={{ start: defaultStart, end: defaultEnd, people: defaultPeople }}
          onDone={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function CancelRoom({ id, booked }: { id: string; booked: boolean }) {
  const { run, pending, confirm } = useAction();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={async () => {
        const ok = await confirm({
          title: booked ? "Give the booked room back?" : "Withdraw the request?",
          body: booked ? "HR gets a message to cancel the booking." : "HR stops looking for a room.",
          confirmLabel: booked ? "Give it back" : "Withdraw",
          cancelLabel: "Keep it",
          danger: true,
        });
        if (ok) run(cancelRoomRequest, { request_id: id }, undefined, booked ? "HR is told to cancel the room." : "Request withdrawn.");
      }}
    >
      {booked ? "Give it back" : "Withdraw"}
    </Button>
  );
}

function RoomForm({ eventId, request, defaults, onDone }: { eventId: string; request: RoomRequest | null; defaults: { start: string; end: string; people: number | null }; onDone: () => void }) {
  const [starts, setStarts] = useState(request ? isoToBerlinInput(request.startsAt) : defaults.start);
  const [ends, setEnds] = useState(request ? isoToBerlinInput(request.endsAt) : defaults.end);
  const [people, setPeople] = useState(String(request?.people ?? defaults.people ?? ""));
  const [size, setSize] = useState<RoomSize>(request?.size ?? "medium");
  const [needs, setNeeds] = useState(request?.requirements ?? "");
  const { run, pending, error } = useAction();
  return (
    <form
      className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3"
      data-testid="room-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(requestRoom, { event_id: eventId, request_id: request?.id ?? null, starts, ends, people: Number(people), size, requirements: needs }, onDone, request ? "Request changed." : "HR has your request – you'll see here when the room is booked.");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From" htmlFor="room-from">
          <Input id="room-from" type="datetime-local" required value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="To" htmlFor="room-to">
          <Input id="room-to" type="datetime-local" required value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
        <Field label="How many people" htmlFor="room-people">
          <Input id="room-people" type="number" min={1} required value={people} onChange={(e) => setPeople(e.target.value)} />
        </Field>
        <Field label="Size" htmlFor="room-size">
          <Select id="room-size" value={size} onChange={(e) => setSize(e.target.value as RoomSize)}>
            {ROOM_SIZES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="What else it needs" htmlFor="room-needs" hint="Projector, kitchen, tables, step-free access, which building …">
        <Textarea id="room-needs" rows={2} value={needs} onChange={(e) => setNeeds(e.target.value)} />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          <DoorOpen className="h-4 w-4" aria-hidden="true" /> {request ? "Save" : "Send to HR"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
