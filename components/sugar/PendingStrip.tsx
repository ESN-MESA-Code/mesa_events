"use client";

// "Waiting for your OK" (spec "Boards", "Moderation"): anonymous public
// notes to the member or their teams, and participant notes of events they
// were OC of, with Approve / Decline. A strip above the board's notes.
import { callAction } from "@/lib/clientAction";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveSugar, declineSugar } from "@/app/actions/sugar";
import { describeError } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { Button } from "@/components/ui";
import type { SugarNote } from "@/lib/sugar/load";
import { NoteCard } from "@/components/sugar/NoteCard";

export function PendingStrip({ notes: initial, viewerId, now }: { notes: SugarNote[]; viewerId: string; now: number }) {
  const [notes, setNotes] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setNotes(initial);
  }
  if (!notes.length) return null;
  return (
    // A section like the other pages' (2026-12-22): heading with its count, a line under it, the notes in the board's columns – no box half empty around two notes.
    <section aria-labelledby="pending-title" className="space-y-3" data-testid="pending-strip">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="pending-title" className="flex items-center gap-2 text-lg font-bold tracking-tight text-gray-900">
          Waiting for your OK
          <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-esn-magenta px-1.5 text-xs font-bold tabular-nums text-white">{notes.length}</span>
        </h2>
        <span className="text-sm text-gray-500">Anonymous notes and notes from participants go up once you say yes.</span>
      </div>
      <ul className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {notes.map((note, i) => (
          <li key={note.id} className="min-w-0">
            <NoteCard
              note={note}
              viewerId={viewerId}
              index={i + 2}
              now={now}
              onRemoved={(id) => setNotes((list) => list.filter((n) => n.id !== id))}
              footer={note.can_approve ? <Decide noteId={note.id} onDone={(id) => setNotes((list) => list.filter((n) => n.id !== id))} /> : null}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Decide({ noteId, onDone }: { noteId: string; onDone: (id: string) => void }) {
  const [pending, startTransition] = useTransition();
  const { toast } = useFeedback();
  const router = useRouter();
  const run = (action: typeof approveSugar, message: string) =>
    startTransition(async () => {
      const r = await callAction(() => action({ noteId }));
      if (!r.ok) return toast(describeError(r) ?? "That did not work.", { tone: "error" });
      toast(message);
      onDone(noteId);
      router.refresh();
    });
  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" disabled={pending} onClick={() => run(approveSugar, "Approved – it is on the board now")} data-testid="approve-note">
        Approve
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(declineSugar, "Declined – nobody else sees it")} data-testid="decline-note">
        Decline
      </Button>
    </div>
  );
}
