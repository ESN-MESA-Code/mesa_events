"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { useFeedback } from "@/components/Feedback";
import { approveSugar, declineSugar } from "@/app/actions/sugar";

/** The prefilled WhatsApp message with the /feedback link, and a button that copies it. */
export function CopyMessage({ message, url }: { message: string; url: string }) {
  const { toast } = useFeedback();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast("Message copied – paste it in the WhatsApp group.");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast("Copying didn't work – select the text and copy it yourself.");
    }
  }

  return (
    <div className="space-y-3">
      <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-gray-900 whitespace-pre-line break-words" data-testid="feedback-message">
        {message}
      </p>
      <Button type="button" onClick={copy} className="w-full min-h-11">
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {copied ? "Copied" : "Copy WhatsApp message"}
      </Button>
      <p className="text-xs text-gray-600">
        The link is the same for every event:{" "}
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-esn underline break-all">
          {url}
        </a>
        . Participants see the events they checked in to.
      </p>
    </div>
  );
}

/** Approve / decline a participant's public thank-you (a note to several OCs is decided once for all). */
export function ParticipantNoteActions({ noteId, batch }: { noteId: string; batch: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <ActionButton action={approveSugar} input={{ noteId }} variant="success" done={batch ? "Approved – it's on the OC's boards now." : "Approved – it's on the board now."}>
        Approve
      </ActionButton>
      <ActionButton
        action={declineSugar}
        input={{ noteId }}
        variant="outline"
        confirm={{ title: "Decline this note?", body: "It won't be shown on any board. The participant isn't told.", confirmLabel: "Decline", danger: true }}
        done="Declined."
      >
        Decline
      </ActionButton>
    </div>
  );
}
