"use client";

import Link from "@/components/Link";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { checkCommsTodo, deleteCommsTodo, saveCommsTodo } from "@/app/actions/commsTodos";
import { berlinDate, berlinTime, formatShortDate, isoToBerlinInput } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface CommsTodo {
  id: string;
  eventId: string | null;
  eventTitle: string | null;
  what: string;
  assignee: string | null;
  dueAt: string;
  note: string;
  doneAt: string | null;
  doneBy: string | null;
}

/** What Comms usually posts – suggestions for the "What" field. */
const SUGGESTIONS = ["Instagram post", "Instagram story", "Telegram post", "WhatsApp groups", "Facebook event", "Newsletter"];

/**
 * Comms' advertising to-do list (round 2026-12-19): who advertises which
 * event where and when, with a tick when it is done. The platform posts
 * nothing itself – the list only keeps track.
 */
export function CommsTodos({
  open,
  done,
  events,
  team,
  me,
  canEdit,
  now,
  presetEvent,
}: {
  open: CommsTodo[];
  done: CommsTodo[];
  events: Array<{ id: string; title: string; startsAt: string }>;
  team: Array<{ email: string; name: string }>;
  me: string;
  canEdit: boolean;
  now: number;
  presetEvent: string | null;
}) {
  const [editing, setEditing] = useState<CommsTodo | "new" | null>(presetEvent && canEdit ? "new" : null);
  const nameOf = (email: string | null) => (email ? (team.find((t) => t.email.toLowerCase() === email.toLowerCase())?.name ?? email.split("@")[0]) : "Anyone of Comms");
  const today = berlinDate(new Date(now).toISOString());
  const days = [...new Set(open.map((t) => berlinDate(t.dueAt)))];

  return (
    <div className="space-y-6" data-testid="comms-todos">
      {canEdit && (
        <div>
          {editing === "new" ? (
            <TodoForm events={events} team={team} preset={presetEvent} onDone={() => setEditing(null)} now={now} />
          ) : (
            <Button onClick={() => setEditing("new")} data-testid="todo-add">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add a to-do
            </Button>
          )}
        </div>
      )}

      <section aria-label="To do" className="space-y-4" data-testid="todo-open">
        {!open.length && <p className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-600">Nothing to post right now. 🎉</p>}
        {days.map((day) => (
          <div key={day} className="space-y-2">
            <h2 className={cn("text-sm font-semibold", day < today ? "text-red-700" : day === today ? "text-esn" : "text-gray-700")}>
              {day < today ? `Overdue – ${formatShortDate(day)}` : day === today ? "Today" : formatShortDate(day)}
            </h2>
            <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
              {open
                .filter((t) => berlinDate(t.dueAt) === day)
                .map((t) =>
                  editing !== "new" && editing?.id === t.id ? (
                    <li key={t.id} className="p-4">
                      <TodoForm events={events} team={team} task={t} onDone={() => setEditing(null)} now={now} />
                    </li>
                  ) : (
                    <TodoRow key={t.id} t={t} who={nameOf(t.assignee)} mine={!!t.assignee && t.assignee.toLowerCase() === me.toLowerCase()} canEdit={canEdit} onEdit={() => setEditing(t)} overdue={Date.parse(t.dueAt) < now} />
                  )
                )}
            </ul>
          </div>
        ))}
      </section>

      {done.length > 0 && (
        <section aria-label="Done" className="space-y-2" data-testid="todo-done">
          <h2 className="text-sm font-semibold text-gray-700">Done in the last 30 days</h2>
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white shadow-sm">
            {done.map((t) => (
              <TodoRow key={t.id} t={t} who={nameOf(t.assignee)} mine={false} canEdit={canEdit} onEdit={() => setEditing(t)} overdue={false} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TodoRow({ t, who, mine, canEdit, onEdit, overdue }: { t: CommsTodo; who: string; mine: boolean; canEdit: boolean; onEdit: () => void; overdue: boolean }) {
  const { run, pending, error, confirm } = useAction();
  // Ticks at once; the server's answer (and a refresh) follows.
  const [ticked, setTicked] = useState<boolean | null>(null);
  const done = ticked ?? !!t.doneAt;
  const mayCheck = canEdit || mine;
  return (
    <li className="flex items-start gap-3 px-4 py-3" data-testid="todo-row">
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0 accent-emerald-600"
        checked={done}
        disabled={!mayCheck}
        onChange={(e) => {
          const now = e.target.checked;
          setTicked(now);
          run(checkCommsTodo, { task_id: t.id, done: now }, () => setTicked(null), now ? "Ticked off." : "Back on the list.");
        }}
        aria-label={`${t.what}${t.eventTitle ? ` for ${t.eventTitle}` : ""} done`}
        data-testid="todo-check"
      />
      <div className="min-w-0 flex-1 text-sm">
        <p className={cn("font-medium text-gray-900", done && "text-gray-500 line-through")}>
          {t.what}
          {t.eventTitle && (
            <>
              {" · "}
              <Link href={`/events/${t.eventId}?from=comms`} className="text-esn hover:underline">
                {t.eventTitle}
              </Link>
            </>
          )}
        </p>
        <p className="text-xs text-gray-600">
          <span className={cn(overdue && !done && "font-semibold text-red-700")}>
            {formatShortDate(t.dueAt)} {berlinTime(t.dueAt)}
          </span>{" "}
          · {who}
          {mine && <Badge tone="blue" className="ml-1">you</Badge>}
          {done && t.doneAt && ` · done ${formatShortDate(t.doneAt)}`}
        </p>
        {t.note && <p className="mt-0.5 whitespace-pre-line text-xs text-gray-600">{t.note}</p>}
        {error && <Alert tone="error">{error}</Alert>}
      </div>
      {canEdit && (
        <div className="flex shrink-0 gap-1">
          {!done && (
            <Button size="sm" variant="ghost" aria-label="Change" onClick={onEdit}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-label="Delete"
            disabled={pending}
            onClick={async () => {
              if (await confirm({ title: "Delete this to-do?", confirmLabel: "Delete", danger: true })) run(deleteCommsTodo, { task_id: t.id }, undefined, "Deleted.");
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </li>
  );
}

function TodoForm({
  events,
  team,
  task,
  preset,
  onDone,
  now,
}: {
  events: Array<{ id: string; title: string; startsAt: string }>;
  team: Array<{ email: string; name: string }>;
  task?: CommsTodo;
  preset?: string | null;
  onDone: () => void;
  now: number;
}) {
  const { run, pending, error } = useAction();
  const [eventId, setEventId] = useState(task?.eventId ?? preset ?? "");
  const [what, setWhat] = useState(task?.what ?? "");
  const [assignee, setAssignee] = useState(task?.assignee ?? "");
  // Default: tomorrow 10:00 Berlin.
  const [due, setDue] = useState(task ? isoToBerlinInput(task.dueAt) : `${berlinDate(new Date(now + 86_400_000).toISOString())}T10:00`);
  const [note, setNote] = useState(task?.note ?? "");
  return (
    <form
      className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-sm shadow-sm"
      data-testid="todo-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(saveCommsTodo, { task_id: task?.id ?? null, event_id: eventId || null, what, assignee, due, note }, onDone, task ? "Saved." : "Added to the list.");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Event" htmlFor="todo-event">
          <Select id="todo-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">– none (something general) –</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {formatShortDate(ev.startsAt)} · {ev.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="What and where" htmlFor="todo-what">
          <Input id="todo-what" list="todo-what-suggestions" value={what} placeholder="Instagram story" onChange={(e) => setWhat(e.target.value)} />
          <datalist id="todo-what-suggestions">
            {SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Field label="Who" htmlFor="todo-who">
          <Select id="todo-who" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Anyone of Comms</option>
            {team.map((p) => (
              <option key={p.email} value={p.email}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="When" htmlFor="todo-due">
          <Input id="todo-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
      <Field label="Note (optional)" htmlFor="todo-note">
        <Input id="todo-note" value={note} placeholder="Use the group photo from last year" onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {task ? "Save" : "Add"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
