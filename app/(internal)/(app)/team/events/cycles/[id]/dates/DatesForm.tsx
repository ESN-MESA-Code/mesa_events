"use client";

import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { setCycleDates } from "@/app/actions/planning";

export type DateKey = "ideas_due" | "form_opens" | "form_closes" | "descriptions_due";
export type DateRow = { key: DateKey; label: string; hint: string; value: string; usual: string; usualLabel: string };

/**
 * The month's four dates (2026-12-22), prefilled with its own or the usual
 * days; a date off the usual day says so. Saving confirms them – the first
 * step of the month.
 */
export function DatesForm({ cycleId, month, rows, confirmed, canEdit }: { cycleId: string; month: string; rows: DateRow[]; confirmed: boolean; canEdit: boolean }) {
  const { run, pending, error } = useAction();
  const [values, setValues] = useState(() => Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<DateKey, string>);
  return (
    <form
      className="space-y-4"
      data-testid="cycle-dates"
      onSubmit={(e) => {
        e.preventDefault();
        run(setCycleDates, { cycle_id: cycleId, ...values }, undefined, `The dates for ${month} are set – Home, Ideas and the calendar show them.`);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.key}>
            <Field label={r.label} htmlFor={`date-${r.key}`} hint={r.hint}>
              <Input
                id={`date-${r.key}`}
                type="datetime-local"
                value={values[r.key]}
                disabled={!canEdit}
                onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                required
              />
            </Field>
            {values[r.key] && values[r.key] !== r.usual && (
              <p className="mt-1 text-xs text-amber-800" data-testid="off-standard">
                Not the usual date ({r.usualLabel}).
              </p>
            )}
          </div>
        ))}
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={pending}>{confirmed ? "Save dates" : "Confirm dates"}</Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => setValues(Object.fromEntries(rows.map((r) => [r.key, r.usual])) as Record<DateKey, string>)}
          >
            Use the usual dates
          </Button>
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </form>
  );
}
