"use client";

import { useId, useState } from "react";
import { useAction } from "@/components/ActionButton";
import { chooseEventPlan } from "@/app/actions/playbook";
import { Button, Field, Input } from "@/components/ui";

/** Which document is "Event plan and handover": one the app found, or any other in the workspace by its link (2026-12-27). */
export function PlanPicker({ eventId, found }: { eventId: string; found: Array<{ id: string; name: string }> }) {
  const { run, pending, error } = useAction();
  const [link, setLink] = useState("");
  const id = useId();
  const choose = (document: string) => run(chooseEventPlan, { event_id: eventId, document }, () => setLink(""), "Saved – the app looks at it in a moment.");
  return (
    <details open={found.length > 0} className="mt-3 text-sm" data-testid="plan-picker">
      <summary className="cursor-pointer text-xs font-medium text-esn hover:underline">Your plan is another document?</summary>
      {found.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {found.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a href={`https://docs.google.com/document/d/${f.id}/edit`} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-gray-900 underline">
                {f.name}
              </a>
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => choose(f.id)} aria-label={`This is the plan: ${f.name}`}>
                This is the plan
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          choose(link);
        }}
      >
        <Field label="Link of the document" htmlFor={id} hint="A Google Doc in this event's folder, also in a subfolder. The app links it and never writes into it.">
          <Input id={id} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/document/d/…" required />
        </Field>
        <Button type="submit" size="sm" variant="outline" disabled={pending || !link.trim()}>
          Use this document
        </Button>
        {error && (
          <span role="alert" className="ml-2 text-xs text-red-600">
            {error}
          </span>
        )}
      </form>
    </details>
  );
}
