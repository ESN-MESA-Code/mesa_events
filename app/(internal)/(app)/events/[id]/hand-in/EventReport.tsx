"use client";

import { useState } from "react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { saveEventReport } from "@/app/actions/esn";
import type { EventReport } from "@/lib/esn/formData";

/**
 * The event report after the event (brief 2026-10-29, B; the bot's report
 * dialog): what ESN Activities asks about the outcome. Participants (the
 * signed-off attendance list) and organisers (OC and helpers) are counted by
 * the database and not shown here (round 2026-12-20) – they are on the
 * Attendance tab and the team. The goal set in the description is shown with
 * "reached".
 */
export function EventReportForm({
  eventId,
  report,
  signedOff,
  goal,
}: {
  eventId: string;
  report: EventReport | null;
  /** Whether the attendance list is signed off: the participants come from it. */
  signedOff: boolean;
  /** The goal from the description's ESN Activities stage; empty = none written. */
  goal: string;
}) {
  const { run, pending, error, setError } = useAction();
  const [saved, setSaved] = useState(false);
  const [v, setV] = useState({
    reached: report?.goals_reached ?? true,
    wentWell: report?.went_well ?? "",
    better: report?.could_be_better ?? "",
    accessNeeds: report?.access_needs ?? false,
    accessNote: report?.access_note ?? "",
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setV((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const problems = [
      !signedOff && "Sign off the attendance list first – the participants come from it.",
      !v.wentWell.trim() && "Tell us in 1–2 sentences what went well.",
    ].filter(Boolean);
    if (problems.length) return setError(problems.join(" "));
    run(
      saveEventReport,
      {
        event_id: eventId,
        goals_reached: v.reached,
        went_well: v.wentWell,
        could_be_better: v.better,
        access_needs: v.accessNeeds,
        access_note: v.accessNeeds ? v.accessNote : "",
      },
      () => setSaved(true)
    );
  }

  return (
    <form className="grid gap-3 sm:grid-cols-3" onSubmit={submit} data-testid="event-report-form">
      {!signedOff && (
        <Alert tone="warning" className="sm:col-span-3" data-testid="report-needs-list">
          Sign off the attendance list first – the participants come from it.
        </Alert>
      )}
      <div className="sm:col-span-3 space-y-1.5" data-testid="report-goal">
        {goal.trim() && (
          <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
            <span className="block text-xs font-medium text-gray-500">The goal of the event (from the description)</span>“{goal.trim()}”
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.reached} onChange={set("reached")} /> {goal.trim() ? "This goal was reached" : "The goals of the event were reached"}
        </label>
      </div>
      <div className="sm:col-span-3">
        <Field label="What went well?" htmlFor="rep-well" hint="1–2 sentences – shown publicly on ESN Activities as the outcome">
          <Textarea id="rep-well" rows={2} value={v.wentWell} onChange={set("wentWell")} maxLength={1000} required />
        </Field>
      </div>
      <div className="sm:col-span-3">
        <Field label="What could be better? (optional)" htmlFor="rep-better">
          <Textarea id="rep-better" rows={2} value={v.better} onChange={set("better")} maxLength={1000} />
        </Field>
      </div>
      <label className="sm:col-span-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.accessNeeds} onChange={set("accessNeeds")} /> People with accessibility needs took part
      </label>
      {v.accessNeeds && (
        <div className="sm:col-span-3">
          <Field label="How many, and what did you do for them?" htmlFor="rep-access" hint="No names or health details.">
            <Input id="rep-access" value={v.accessNote} onChange={set("accessNote")} maxLength={1000} />
          </Field>
        </div>
      )}
      {error && (
        <Alert tone="error" className="sm:col-span-3">
          {error}
        </Alert>
      )}
      {saved && (
        <Alert tone="success" className="sm:col-span-3">
          Thanks! Report saved.
        </Alert>
      )}
      <div className="sm:col-span-3">
        <Button disabled={pending || !signedOff}>{pending ? "Saving…" : report ? "Update the report" : "Save the report"}</Button>
      </div>
    </form>
  );
}
