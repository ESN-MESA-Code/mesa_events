"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { handleRoomRequest } from "@/app/actions/rooms";

/**
 * HR's answer to a room request (round 2026-12-19): booked – with the room
 * and its address, which go into the event and its description – or no
 * room, with a note for the OC.
 */
export function HandleRoom({ requestId, booked, initial }: { requestId: string; booked: boolean; initial: { room: string; street: string; postalCode: string; city: string; note: string } }) {
  const [room, setRoom] = useState(initial.room);
  const [street, setStreet] = useState(initial.street);
  const [postal, setPostal] = useState(initial.postalCode);
  const [city, setCity] = useState(initial.city || "München");
  const [note, setNote] = useState(initial.note);
  const [problem, setProblem] = useState<string | null>(null);
  const { run, pending, error } = useAction();
  const decide = (decision: "booked" | "declined") => {
    setProblem(null);
    if (decision === "booked" && !room.trim()) return setProblem("Which room? (e.g. LMU Hauptgebäude, A 014)");
    if (decision === "declined" && !note.trim()) return setProblem("Tell the OC why there is no room.");
    run(
      handleRoomRequest,
      { request_id: requestId, decision, room, street, postal_code: postal, city, note },
      undefined,
      decision === "booked" ? "Booked – the OC is told and the event's location updated." : "The OC is told there is no room."
    );
  };
  return (
    <div className="space-y-2" data-testid="handle-room">
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Room" htmlFor={`room-${requestId}`}>
          <Input id={`room-${requestId}`} value={room} placeholder="LMU Hauptgebäude, A 014" onChange={(e) => setRoom(e.target.value)} />
        </Field>
        <Field label="Street" htmlFor={`street-${requestId}`}>
          <Input id={`street-${requestId}`} value={street} placeholder="Geschwister-Scholl-Platz 1" onChange={(e) => setStreet(e.target.value)} />
        </Field>
        <Field label="Postal code" htmlFor={`postal-${requestId}`}>
          <Input id={`postal-${requestId}`} value={postal} inputMode="numeric" placeholder="80539" onChange={(e) => setPostal(e.target.value)} />
        </Field>
        <Field label="City" htmlFor={`city-${requestId}`}>
          <Input id={`city-${requestId}`} value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
      </div>
      <Field label="Note for the OC" htmlFor={`note-${requestId}`} hint="Key pick-up, who to call, why no room …">
        <Textarea id={`note-${requestId}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {(problem || error) && <Alert tone="error">{problem ?? error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="success" disabled={pending} onClick={() => decide("booked")}>
          <Check className="h-4 w-4" aria-hidden="true" /> {booked ? "Save the booking" : "Booked"}
        </Button>
        {!booked && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => decide("declined")}>
            <X className="h-4 w-4" aria-hidden="true" /> No room available
          </Button>
        )}
      </div>
    </div>
  );
}
