"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { dropEvent } from "@/app/actions/planning";

/** Takes back an event that was added by mistake or will not be planned (2026-12-26). Once its team is complete it is cancelled on its page instead. */
export function RemoveTrackEvent({ eventId, title, back }: { eventId: string; title: string; back: string }) {
  const router = useRouter();
  const { run, pending, error, confirm } = useAction();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        data-testid="track-remove"
        onClick={async () => {
          if (!(await confirm({ title: `Remove ${title}?`, body: "It disappears from the list and the calendar, and its call for helpers closes.", confirmLabel: "Remove", danger: true }))) return;
          run(dropEvent, { id: eventId }, () => router.replace(back), `${title} removed.`);
        }}
      >
        Remove
      </Button>
      {error && (
        <span role="alert" className="max-w-xs text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
