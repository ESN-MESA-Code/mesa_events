"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { savePlaybook } from "@/app/actions/playbook";
import { LEAD_TIMES, carryOver, leadLabel, prepDueDate, type Material, type Playbook, type PrepStep } from "@/lib/playbook";
import { NotesBox } from "./NotesBox";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";

type Props = {
  eventId: string;
  startsAt: string;
  /** Today in Berlin ("2026-12-21"). */
  today: string;
  /** Before the start: a checklist with dates. After: lists to fix for the next team. */
  phase: "before" | "after";
  initial: Playbook;
  /** Purchases from the receipts not on the materials list yet. */
  suggestions: { name: string; note: string }[];
  advice: React.ReactNode;
  /** The earlier run whose lists can be taken over, and the one whose notes: often the same. */
  source: { eventId: string; label: string; playbook: Playbook } | null;
  noteSource: { eventId: string; label: string; notes: string } | null;
  /** The earlier runs' notes, to tell one that was taken over and not changed since. */
  earlierNotes: { label: string; notes: string }[];
};

/** "2026-12-01" → "Tue 1 Dec" (no time zone question: a plain day). */
function shortDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

type List = "prep" | "materials";
type Draft = { list: List; index: number; value: PrepStep | Material };

export function PlaybookEditor({ eventId, startsAt, today, phase, initial, suggestions, source, noteSource, earlierNotes, advice }: Props) {
  const before = phase === "before";
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scratch, setScratch] = useState(false);
  const [preview, setPreview] = useState(false);
  const { run, pending, error, setError, confirm } = useAction();
  const focusAfterSave = useRef<string | null>(null);
  useEffect(() => {
    if (pending || !focusAfterSave.current) return;
    if (!error) document.getElementById(focusAfterSave.current)?.focus({ preventScroll: true });
    focusAfterSave.current = null;
  }, [pending, saved, error]);

  /** Writes the lists; the notes only when they are taken over with them. */
  function save(next: Playbook, focus: string, close = false, message = "", notes?: string) {
    if (pending) return;
    focusAfterSave.current = focus;
    run(
      savePlaybook,
      { event_id: eventId, prep: next.prep, materials: next.materials, copied_from: next.copied_from, ...(notes && { notes }) },
      () => {
        setSaved((now) => ({ ...next, notes: notes ?? now.notes }));
        if (close) setDraft(null);
      },
      message
    );
  }

  function edit(list: List, index: number, value: PrepStep | Material) {
    setError(null);
    setDraft({ list, index, value });
  }

  function editor({ list, index, value }: Draft) {
    const task = "task" in value;
    const existing = index < saved[list].length;
    const name = (task ? value.task : value.name).trim();
    function cancel() {
      setDraft(null);
      setError(null);
      requestAnimationFrame(() => document.getElementById(existing ? `edit-${list}-${index}` : `add-${list}`)?.focus());
    }
    return (
      <form
        className="space-y-3 rounded-xl bg-gray-50 p-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name || pending) return;
          const next = { ...saved, prep: [...saved.prep], materials: [...saved.materials] };
          if (task) next.prep[index] = { ...value, task: name };
          else next.materials[index] = { ...value, name, qty: value.qty.trim(), note: value.note.trim() };
          save(next, `edit-${list}-${index}`, true, "Checklist saved.");
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !pending) cancel();
        }}
      >
        <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label>
            {task ? "Task" : "Item"}
            <Input
              autoFocus
              required
              maxLength={task ? 300 : 200}
              value={task ? value.task : value.name}
              onChange={(e) => edit(list, index, task ? { ...value, task: e.target.value } : { ...value, name: e.target.value })}
            />
          </label>
          {task ? (
            <label>
              When
              <Select value={value.lead_days} onChange={(e) => edit(list, index, { ...value, lead_days: Number(e.target.value) })}>
                {[...new Set([...LEAD_TIMES.map((l) => l.days), value.lead_days])].map((days) => (
                  <option key={days} value={days}>
                    {leadLabel(days)}
                  </option>
                ))}
              </Select>
            </label>
          ) : (
            <>
              <label>
                Quantity
                <Input className="sm:w-32" maxLength={40} value={value.qty} onChange={(e) => edit(list, index, { ...value, qty: e.target.value })} />
              </label>
              <label className="sm:col-span-2">
                Where to find it or other notes
                <Input maxLength={300} value={value.note} onChange={(e) => edit(list, index, { ...value, note: e.target.value })} />
              </label>
            </>
          )}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || !name}>
            Save
          </Button>
          <Button type="button" disabled={pending} variant="ghost" onClick={cancel}>
            Cancel
          </Button>
          {existing && (
            <Button
              type="button"
              disabled={pending}
              variant="ghost"
              className="ml-auto text-red-700"
              onClick={async () => {
                if (await confirm({ title: task ? "Remove task?" : "Remove item?", body: name, confirmLabel: "Remove", danger: true }))
                  save({ ...saved, [list]: saved[list].filter((_, i) => i !== index) }, `add-${list}`, true, "Removed.");
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </form>
    );
  }

  function section(list: List) {
    const prep = list === "prep";
    const rows = saved[list].map((value, i) => ({ value, i, done: before && ("task" in value ? value.done : value.ready) }));
    rows.sort((a, b) => ("task" in a.value && "task" in b.value ? b.value.lead_days - a.value.lead_days : 0));
    const completed = rows.filter((r) => r.done);
    const active = rows.filter((r) => !r.done);
    const title = prep ? "Prep tasks" : "Things to bring";
    const adding = draft?.list === list && draft.index === rows.length;
    const available = prep ? [] : suggestions.filter((s) => !saved.materials.some((m) => m.name.toLowerCase() === s.name.toLowerCase()));
    function row({ value, i, done }: (typeof rows)[number]) {
      const task = "task" in value;
      const name = task ? value.task : value.name;
      const due = task ? prepDueDate(startsAt, value.lead_days) : "";
      const editing = draft?.list === list && draft.index === i;
      return (
        <li key={i} className="py-1" data-testid={prep ? "prep-step" : "material"}>
          {editing ? (
            editor(draft)
          ) : (
            <div className="flex items-center gap-2">
              {before && (
                <label className="-ml-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    className="size-5 accent-esn"
                    type="checkbox"
                    checked={done}
                    aria-label={`${prep ? "Done" : "Packed"}: ${name}`}
                    aria-disabled={pending}
                    id={`tick-${list}-${i}`}
                    onChange={() => {
                      if (pending) return;
                      const next = task
                        ? { ...saved, prep: saved.prep.map((p, j) => (j === i ? { ...p, done: !done } : p)) }
                        : { ...saved, materials: saved.materials.map((m, j) => (j === i ? { ...m, ready: !done } : m)) };
                      save(next, done ? `tick-${list}-${i}` : `completed-${list}`);
                    }}
                  />
                </label>
              )}
              <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className={cn("text-[15px]", done && "text-gray-500 line-through")}>
                    {!task && value.qty && <b>{value.qty} × </b>}
                    {name}
                  </span>
                  {!task && value.note && <p className="text-sm text-gray-500">{value.note}</p>}
                </div>
                {task && !done && (
                  <span
                    className={cn(
                      "text-sm text-gray-500",
                      before && due < today && "font-medium text-red-700",
                      before && due === today && "font-medium text-amber-800"
                    )}
                  >
                    {!before ? leadLabel(value.lead_days) : due === today ? "Due today" : (due < today ? "Overdue · " : "") + shortDay(due)}
                  </span>
                )}
              </div>
              <Button
                id={`edit-${list}-${i}`}
                variant="ghost"
                aria-label={`Edit ${name}`}
                disabled={pending || !!draft}
                onClick={() => edit(list, i, value)}
              >
                Edit
              </Button>
            </div>
          )}
        </li>
      );
    }
    return (
      <section aria-label={title} data-testid={list}>
        <div className="flex flex-wrap items-center justify-between border-b border-gray-200 pb-1">
          <h3 className="font-semibold">{title}</h3>
          <Button
            id={`add-${list}`}
            variant="ghost"
            disabled={pending || !!draft}
            onClick={() => edit(list, rows.length, prep ? { task: "", lead_days: 7, done: false } : { name: "", qty: "", note: "", ready: false })}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add {prep ? "task" : "item"}
          </Button>
        </div>
        {adding && <div className="pt-2">{editor(draft)}</div>}
        <ul className="divide-y divide-gray-100">{active.map(row)}</ul>
        {completed.length > 0 && (
          <details
            onToggle={(e) => {
              if (!e.currentTarget.open && draft?.list === list && completed.some((r) => r.i === draft.index)) e.currentTarget.open = true;
            }}
          >
            <summary id={`completed-${list}`} className="cursor-pointer py-3 text-sm text-gray-600">
              {completed.length} {prep ? "completed" : "packed"}
            </summary>
            <ul>{completed.map(row)}</ul>
          </details>
        )}
        {available.length > 0 && (
          <details>
            <summary className="cursor-pointer py-3 text-sm text-esn">Suggestions from receipts ({available.length})</summary>
            {available.map((s) => (
              <Button
                key={s.name}
                variant="ghost"
                disabled={pending || !!draft}
                onClick={() => edit(list, rows.length, { ...s, qty: "", ready: false })}
              >
                + {s.name}
              </Button>
            ))}
          </details>
        )}
      </section>
    );
  }

  const progress = [
    saved.prep.length && `${saved.prep.filter((p) => p.done).length} of ${plural(saved.prep.length, "task")} done`,
    saved.materials.length && `${saved.materials.filter((m) => m.ready).length} of ${plural(saved.materials.length, "item")} packed`,
  ]
    .filter(Boolean)
    .join(" · ");
  // A note already written here is never replaced.
  const newNotes = saved.notes ? undefined : noteSource?.notes;
  const offer = !scratch && !draft && !saved.prep.length && !saved.materials.length && !!(source || (before && newNotes));
  const what = [
    source?.playbook.prep.length && plural(source.playbook.prep.length, "task"),
    source?.playbook.materials.length && plural(source.playbook.materials.length, "item"),
    newNotes && (source && noteSource?.eventId !== source.eventId ? `a note from ${noteSource?.label}` : "a note"),
  ].filter(Boolean) as string[];
  return (
    <div data-testid="checklist" className="space-y-5 [&_button]:min-h-11">
      {before && progress && (
        <p className="text-sm text-gray-600" aria-live="polite">
          {progress}
        </p>
      )}
      {advice}
      {offer ? (
        <section data-testid="take-over" className="space-y-3">
          <h3 className="font-semibold">{source ? "Use a previous checklist?" : "Use the previous note?"}</h3>
          <p className="text-sm">
            {source?.label ?? noteSource?.label}
            <br />
            {what.length > 1 ? `${what.slice(0, -1).join(", ")} and ${what.at(-1)}` : what[0]?.replace(/^a /, "A ")}. {before && source && "Everything starts unchecked."}
          </p>
          {newNotes && (
            <blockquote className={cn("whitespace-pre-line border-l-2 border-gray-300 pl-3 text-sm text-gray-700 [overflow-wrap:anywhere]", !preview && "line-clamp-3")}>{newNotes}</blockquote>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={pending}
              onClick={() =>
                save(
                  { ...saved, ...(source && carryOver(source.playbook)), copied_from: (source ?? noteSource)!.eventId },
                  "add-prep",
                  false,
                  source ? "Checklist copied." : "Note copied.",
                  newNotes
                )
              }
            >
              {source ? "Copy checklist" : "Copy note"}
            </Button>
            <Button variant="outline" aria-expanded={preview} onClick={() => setPreview(!preview)}>
              {preview ? "Show less" : source ? "Preview lists" : "Show all"}
            </Button>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setScratch(true);
                setError(null);
              }}
            >
              Start from scratch
            </Button>
          </div>
          {preview && source && (
            <ul className="space-y-2 text-sm">
              {source.playbook.prep.map((p, i) => (
                <li key={i}>
                  {p.task} · {leadLabel(p.lead_days)}
                </li>
              ))}
              {source.playbook.materials.map((m, i) => (
                <li key={i}>
                  {m.qty && m.qty + " × "}
                  {m.name} {m.note}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          {section("prep")}
          {section("materials")}
        </>
      )}
      {(!offer || saved.notes) && (
        <NotesBox
          eventId={eventId}
          value={saved.notes}
          onSaved={(notes) => setSaved((now) => ({ ...now, notes }))}
          from={before && saved.notes ? (earlierNotes.find((n) => n.notes === saved.notes)?.label ?? null) : null}
          offer={before ? noteSource : null}
        />
      )}
      {(pending || error) && (
        <p className="sticky bottom-3 rounded-lg bg-white p-3 text-sm shadow-card" role={error ? "alert" : "status"}>
          {error || "Saving…"}
        </p>
      )}
    </div>
  );
}
