"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { copyBudget, deleteBudgetLine, saveBudgetLine } from "@/app/actions/payments";
import { formatCents, parseEuroToCents } from "@/lib/dates";
import { cn } from "@/lib/utils";

interface Cat {
  id: string;
  name: string;
  direction: "income" | "expense";
}

/** One planned amount: for the whole semester, or for an event. */
export function BudgetLineForm({ semester, categories, events }: { semester: string; categories: Cat[]; events: Array<{ id: string; label: string }> }) {
  const { run, pending, error, setError } = useAction();
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const choices = categories.filter((c) => c.direction === direction);
  const [category, setCategory] = useState("");
  const [eventId, setEventId] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [aside, setAside] = useState(false);
  const cat = choices.some((c) => c.id === category) ? category : (choices[0]?.id ?? "");
  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      data-testid="budget-form"
      onSubmit={(e) => {
        e.preventDefault();
        const cents = parseEuroToCents(amount);
        if (cents === null) return setError("Enter the planned amount.");
        run(saveBudgetLine, { semester, category_id: cat, event_id: eventId || null, label, planned_cents: cents, set_aside: direction === "expense" && !eventId && aside }, () => {
          setAmount("");
          setLabel("");
        }, "Added to the plan.");
      }}
    >
      <Field label="Kind" htmlFor="bl-kind">
        <Select id="bl-kind" value={direction} onChange={(e) => setDirection(e.target.value as "income" | "expense")}>
          <option value="expense">Spending</option>
          <option value="income">Income</option>
        </Select>
      </Field>
      <Field label="Category" htmlFor="bl-cat">
        <Select id="bl-cat" value={cat} onChange={(e) => setCategory(e.target.value)}>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="For" htmlFor="bl-event">
        <Select id="bl-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
          <option value="">The whole semester</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="What (optional)" htmlFor="bl-label">
        <Input id="bl-label" placeholder="e.g. Hoodies" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} />
      </Field>
      <Field label="Amount (€)" htmlFor="bl-amount">
        <Input id="bl-amount" inputMode="decimal" placeholder="400.00" value={amount} onChange={(e) => setAmount(e.target.value)} autoComplete="off" />
      </Field>
      <div className="flex items-end">
        <Button disabled={pending || !cat}>Add to the plan</Button>
      </div>
      {direction === "expense" && (
        <p className="text-sm text-gray-600 sm:col-span-full">
          {eventId ? (
            "Planned spending of an event always comes off the planned balance."
          ) : (
            <label className="inline-flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={aside} onChange={(e) => setAside(e.target.checked)} />
              Set aside: take it off the planned balance now
            </label>
          )}
        </p>
      )}
      {error && <p className="text-xs text-red-600 sm:col-span-full">{error}</p>}
    </form>
  );
}

export function BudgetLineActions({ line, canSetAside }: { line: { id: string; semester: string; category_id: string; event_id: string | null; label: string; planned_cents: number; note: string; set_aside: boolean }; canSetAside?: boolean }) {
  const { run, pending, error, setError } = useAction();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState((line.planned_cents / 100).toFixed(2));
  if (editing)
    return (
      <form
        className="inline-flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = parseEuroToCents(amount);
          if (cents === null) return setError("Amount?");
          run(saveBudgetLine, { ...line, planned_cents: cents }, () => setEditing(false), "Plan changed.");
        }}
      >
        <Input aria-label="Planned (€)" className="h-7 w-24" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        <Button size="sm" disabled={pending}>
          Save
        </Button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </form>
    );
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" className="text-xs text-esn hover:underline" onClick={() => setEditing(true)}>
        {formatCents(line.planned_cents)}
      </button>
      {canSetAside && (
        <button
          type="button"
          aria-pressed={line.set_aside}
          disabled={pending}
          title={line.set_aside ? "Taken off the planned balance – click to undo" : "Take it off the planned balance"}
          onClick={() => run(saveBudgetLine, { ...line, set_aside: !line.set_aside }, undefined, line.set_aside ? "No longer set aside." : "Set aside – taken off the planned balance.")}
          className={cn("rounded-full border px-2 py-0.5 text-xs", line.set_aside ? "border-esn bg-esn/10 text-esn" : "border-gray-200 text-gray-500 hover:border-esn hover:text-esn")}
        >
          {line.set_aside ? "✓ set aside" : "set aside"}
        </button>
      )}
      <button type="button" className="text-xs text-gray-400 hover:text-red-600" disabled={pending} onClick={() => run(deleteBudgetLine, { id: line.id }, undefined, "Removed from the plan.")} aria-label="Remove from the plan">
        ✕
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

export function CopyBudget({ from, fromName, to }: { from: string; fromName: string; to: string }) {
  const { run, pending, error } = useAction();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(copyBudget, { from, to }, undefined, (d: { copied: number }) => `${d.copied} lines copied.`)}>
        Start from {fromName}&apos;s plan
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
