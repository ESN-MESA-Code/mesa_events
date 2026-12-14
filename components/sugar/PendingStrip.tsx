"use client";

// "Waiting for your OK" (spec "Boards", "Moderation"): anonymous public
// notes to the member or their teams, and participant notes of events they
// were OC of, with Approve / Decline. A strip above the board's notes.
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
    <section aria-labelledby="pending-title" className="rounded-2xl border border-[#E2DDE8] bg-white p-3 sm:p-4" data-testid="pending-strip">
      <h2 id="pending-title" className="text-sm font-bold text-[#1D1B3A]">
        Waiting for your OK <span className="ml-1 rounded-full bg-esn-magenta px-2 py-0.5 text-xs text-white">{notes.length}</span>
      </h2>
      <p className="mt-0.5 text-xs text-[#5E5A72]">Anonymous public notes and notes from event participants show on the board once you say yes.</p>
      <ul className="-mx-3 mt-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4">
        {notes.map((note, i) => (
          <li key={note.id} className="w-64 shrink-0 snap-start sm:w-72">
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
      const r = await action({ noteId });
      if (!r.ok) return toast(describeError(r) ?? "That did not work.", { tone: "error" });
      toast(message);
      onDone(noteId);
      router.refresh();
    });
  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" className="bg-[#1D1B3A] hover:bg-black" disabled={pending} onClick={() => run(approveSugar, "Approved – it is on the board now")} data-testid="approve-note">
        Approve
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(declineSugar, "Declined – nobody else sees it")} data-testid="decline-note">
        Decline
      </Button>
    </div>
  );
}
