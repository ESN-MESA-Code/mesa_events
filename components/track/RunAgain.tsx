"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { repeatEvent } from "@/app/actions/bigEvents";

/**
 * "Run it again" (round 2026-12-21): an event on the own track – a trip, a
 * special or an internal event – copied to a new date as a draft, in the
 * same series, with its pricing as a draft. The Playbook of this run shows
 * up on the new one by itself. Opens the new draft's planning page.
 */
export function RunAgain({ eventId, basePath, compact = false }: { eventId: string; basePath: string; compact?: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant={compact ? "ghost" : "outline"} onClick={() => setOpen(true)} data-testid="run-again">
        <Repeat className="h-4 w-4" aria-hidden="true" /> Run it again
      </Button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      data-testid="run-again-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(repeatEvent, { event_id: eventId, starts_at: when }, (data) => router.push(`${basePath}/${(data as { id: string }).id}`), "A new draft – the last run's Playbook is on it.");
      }}
    >
      <Input type="datetime-local" aria-label="New date and time" className="h-9 w-56" value={when} onChange={(e) => setWhen(e.target.value)} required />
      <Button size="sm" disabled={pending || !when}>
        Make the draft
      </Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {error && <Alert tone="error" className="w-full">{error}</Alert>}
    </form>
  );
}
