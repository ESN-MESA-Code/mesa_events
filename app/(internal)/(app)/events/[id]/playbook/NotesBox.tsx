"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { savePlaybook } from "@/app/actions/playbook";
import { NOTES_MAX } from "@/lib/playbook";

/** The Playbook's free text (2026-12-29). Saved on its own: the lists stay as they are in the database. */
export function NotesBox({
  eventId,
  value,
  onSaved,
  from,
  offer,
}: {
  eventId: string;
  value: string;
  onSaved: (notes: string) => void;
  /** The earlier run the text was taken over from, while nobody has changed it. */
  from: string | null;
  /** An earlier run's note, while this one is empty. */
  offer: { label: string; notes: string } | null;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const { run, pending, error, setError } = useAction();
  const save = (notes: string, message: string) =>
    run(
      savePlaybook,
      { event_id: eventId, notes },
      () => {
        onSaved(notes.trim());
        setDraft(null);
      },
      message
    );
  return (
    <section aria-label="Notes" data-testid="playbook-notes">
      <div className="flex flex-wrap items-center justify-between border-b border-gray-200 pb-1">
        <h3 className="font-semibold">Notes</h3>
        {draft === null && (
          <Button variant="ghost" disabled={pending} onClick={() => setDraft(value)}>
            {value ? <Pencil aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
            {value ? "Edit notes" : "Add a note"}
          </Button>
        )}
      </div>
      {draft !== null ? (
        <form
          className="mt-2 space-y-3 rounded-xl bg-gray-50 p-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) save(draft, "Notes saved.");
          }}
        >
          <Textarea
            aria-label="Notes"
            autoFocus
            rows={6}
            maxLength={NOTES_MAX}
            value={draft}
            disabled={pending}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="For example: where the key is, how the room is set up, what always takes longer than planned"
            aria-describedby="playbook-notes-hint"
          />
          <p id="playbook-notes-hint" className="text-xs text-gray-600">
            The next team can take this over. Every member can read it: no phone numbers, participant names or bank details.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || draft.trim() === value}>
              Save
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : value ? (
        <div className="space-y-1 py-3">
          {from && (
            <p className="text-sm text-amber-800" data-testid="notes-from">
              From {from} – check that it still applies.
            </p>
          )}
          <p className="whitespace-pre-line text-[15px] [overflow-wrap:anywhere]" data-testid="notes-text">
            {value}
          </p>
        </div>
      ) : (
        <div className="py-3 text-sm text-gray-600">
          {offer ? (
            <Button variant="outline" disabled={pending} onClick={() => save(offer.notes, "Note copied.")}>
              Copy the note from {offer.label}
            </Button>
          ) : (
            "What does not fit into a task or an item."
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="py-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
