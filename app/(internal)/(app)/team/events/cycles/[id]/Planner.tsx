"use client";

import { useMemo, useOptimistic, useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { CalendarDays, Lightbulb, List, Megaphone, Plus } from "lucide-react";
import { Alert, Badge, Button, EmptyState } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { DateTile } from "@/components/DateTile";
import { updateEvent } from "@/app/actions/planning";
import { EVENT_STATUS_LABELS, EVENT_STATUS_TONES, EVENT_TYPE_LABELS } from "@/lib/labels";
import { earlierEvents } from "@/lib/inspiration";
import { usePastEvents } from "@/components/useBackground";
import type { Category, Format } from "@/lib/formats";
import { calendarWeeks, daysOf, moveToDay } from "@/lib/month";
import { berlinInputToIso, formatDate, formatDateTime } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";
import { BigToggle, EditEventPanel, IdeaPanel, NewEventPanel, type PlanContext, type OtherEvent, type PlanEvent, type PlanIdea } from "./EventPanels";
import { calendarEntries } from "./entries";

type Drag = { kind: "event"; event: PlanEvent } | { kind: "idea"; idea: PlanIdea };
type Open = { kind: "new"; day: string } | { kind: "event"; event: PlanEvent } | { kind: "idea"; idea: PlanIdea; day?: string } | null;

/** The day under the pointer, not the one the dragged card covers most of; by keyboard there is no pointer. */
const dayUnderPointer: CollisionDetection = (args) => (args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args));

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Draggable({ id, data, disabled, children, className }: { id: string; data: Drag; disabled: boolean; children: React.ReactNode; className?: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data, disabled, attributes: { role: "group" } }); // a group, not a button: it holds links and buttons
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={cn(className, !disabled && "sm:cursor-grab sm:touch-none sm:active:cursor-grabbing", isDragging && "opacity-40")}>
      {children}
    </div>
  );
}

function Day({ day, today, weekend, droppable, onAdd, children }: { day: string; today: string; weekend: boolean; droppable: boolean; onAdd?: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}`, disabled: !droppable });
  return (
    <div
      ref={setNodeRef}
      aria-label={day}
      role="group"
      data-testid={`cal-day-${day}`}
      className={cn("group min-h-24 min-w-0 space-y-1 rounded-md border p-1", isOver ? "border-esn bg-esn/10" : "border-gray-200", !isOver && (day < today || weekend ? "bg-gray-50" : "bg-white"))}
    >
      <div className="flex h-6 items-center justify-between">
        <span className={cn("px-0.5 text-[11px] font-semibold tabular-nums", day === today ? "text-esn" : "text-gray-500")}>{Number(day.slice(8))}</span>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add an event on ${formatDate(`${day}T12:00:00Z`)}`}
            className="rounded p-1 text-gray-300 hover:bg-esn/10 hover:text-esn focus-visible:text-esn group-hover:text-gray-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * The month's plan (redesign 2026-12-29; before, a calendar, a tray of idea names, a list with an edit form in each row
 * and the ideas' own forms on another tab): one calendar with the open ideas beside it. A click on a day adds an event
 * there, on an event edits it, on an idea decides it – each in the same side panel, so that the month stays in view.
 * Dragging moves an event, or opens the idea for the day it was dropped on. The list is the same month by date, and what
 * phones show.
 */
export function Planner({
  cycleId,
  month,
  today,
  events: saved,
  others,
  ideas,
  categories,
  formats,
  canEdit,
  editable,
}: {
  cycleId: string;
  month: string;
  today: string;
  events: PlanEvent[];
  others: OtherEvent[];
  ideas: PlanIdea[];
  categories: Category[];
  formats: Format[];
  /** The Events team: dates and "big", also once the schedule is fixed. */
  canEdit: boolean;
  /** While the month is being planned: everything. */
  editable: boolean;
}) {
  const { run, pending, error, confirm } = useAction();
  // A dropped event is on its new day at once; it goes back when the server refuses.
  const [events, showMoved] = useOptimistic(saved, (list, m: { id: string; start: string; end: string }) =>
    list
      .map((e) => (e.id === m.id ? { ...e, ...m, startsIso: berlinInputToIso(m.start), startsLabel: formatDateTime(berlinInputToIso(m.start)) } : e))
      .sort((a, b) => a.start.localeCompare(b.start))
  );
  const past = usePastEvents(editable);
  const [open, setOpen] = useState<Open>(null);
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [active, setActive] = useState<Drag | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  const earlier = useMemo(() => (past ? earlierEvents(past, formats) : []), [past, formats]);
  const entries = useMemo(() => calendarEntries(events, others), [events, others]);
  const ctx: PlanContext = { cycleId, events, entries, categories, formats, earlier };
  const emoji = new Map(categories.map((c) => [c.id, c.emoji]));
  const shownIdeas = editable ? ideas : [];
  const weeks = calendarWeeks(month);
  const last = weeks.flat().filter((d): d is string => !!d).at(-1)!;
  const href = (id: string) => `/events/${id}?from=cycle:${cycleId}`;
  // "Add an event" without a day: the first one ahead.
  const firstDay = today > month && today <= last ? today : month;

  async function onDragEnd(e: DragEndEvent) {
    setActive(null);
    const data = e.active.data.current as Drag | undefined;
    const target = e.over?.id ? String(e.over.id) : null;
    if (!data || !target?.startsWith("day:")) return;
    const day = target.slice(4);
    if (data.kind === "idea") return setOpen({ kind: "idea", idea: data.idea, day });
    const ev = data.event;
    if (ev.start.slice(0, 10) === day) return;
    const moved = moveToDay(ev.start, ev.end || null, day);
    const to = formatDateTime(berlinInputToIso(moved.start));
    if (ev.told && !(await confirm({ title: `Move ${ev.title} to ${to}?`, body: "Its team is told in the Chat space, and calendars follow.", confirmLabel: "Move it" }))) return;
    run(updateEvent, { id: ev.id, starts_at: moved.start, ends_at: moved.end }, undefined, ev.told ? "Moved – the team is told in the Chat space in a few minutes." : `${ev.title} moved to ${to}.`, () => showMoved({ id: ev.id, start: moved.start, end: moved.end ?? "" }));
  }

  const chipClass = "block w-full rounded border px-1.5 py-1 text-left text-[11px] leading-tight";
  const cell = (day: string) => {
    const mine = events.filter((e) => daysOf(e.start, e.end).includes(day)).sort((a, b) => a.start.localeCompare(b.start));
    return (
      <>
        {mine.map((ev) => {
          const first = ev.start.slice(0, 10) === day;
          const look = cn(chipClass, ev.status === "cancelled" ? "border-gray-200 bg-gray-100 text-gray-500 line-through" : "border-esn/30 bg-esn/10 text-esn-dark hover:bg-esn/20");
          const label = (
            <>
              <span className="font-semibold tabular-nums">{first ? ev.start.slice(11) : "↳"}</span> <span className="break-words">{ev.title}</span>
              {ev.big && first && <Megaphone className="ml-1 inline h-3 w-3 text-amber-700" aria-label="big event" />}
            </>
          );
          const body = editable ? (
            <button type="button" className={look} data-testid={first ? `cal-event-${ev.title}` : undefined} onClick={() => setOpen({ kind: "event", event: ev })}>
              {label}
            </button>
          ) : (
            <a href={href(ev.id)} className={look} data-testid={first ? `cal-event-${ev.title}` : undefined} onClick={(e) => active && e.preventDefault()}>
              {label}
            </a>
          );
          return first ? (
            <Draggable key={ev.id} id={`event:${ev.id}`} data={{ kind: "event", event: ev }} disabled={!canEdit || !ev.movable || pending}>
              {body}
            </Draggable>
          ) : (
            <div key={ev.id}>{body}</div>
          );
        })}
        {others
          .filter((e) => daysOf(e.start, e.end).includes(day))
          .map((e) => (
            <a key={e.id} href={href(e.id)} title="Planned outside this month's schedule" className={cn(chipClass, "border-gray-200 bg-white text-gray-600 hover:text-esn")}>
              <span className="font-semibold tabular-nums">{e.start.slice(0, 10) === day ? e.start.slice(11) : "↳"}</span> <span className="break-words">{e.title}</span>
            </a>
          ))}
        {shownIdeas
          .filter((i) => i.date === day)
          .map((i) => (
            <button key={i.id} type="button" className={cn(chipClass, "border-dashed border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100")} onClick={() => setOpen({ kind: "idea", idea: i })}>
              <span className="font-semibold">Idea</span> <span className="break-words">{i.title}</span>
            </button>
          ))}
      </>
    );
  };

  const list = (
    <ul className="divide-y divide-gray-100" data-testid="schedule">
      {events.map((e) => {
        const category = categories.find((c) => c.id === e.categoryId);
        const series = formats.find((f) => f.id === e.formatId)?.name;
        return (
          <li key={e.id} className="flex gap-3 py-3" data-testid={`schedule-${e.title}`}>
            <DateTile iso={e.startsIso} endIso={e.end ? berlinInputToIso(e.end) : null} tone={["cancelled", "completed"].includes(e.status) ? "muted" : "default"} />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate text-xs font-medium tabular-nums text-gray-600">
                  <span className="sr-only">{e.startsLabel} · </span>
                  {e.start.slice(11, 16)} · {EVENT_TYPE_LABELS[e.type]}
                  {category && ` · ${category.emoji} ${category.name}`}
                </p>
                <a href={href(e.id)} className="font-semibold leading-snug text-gray-900 hover:text-esn">
                  {e.title}
                </a>
                <p className="mt-0.5 text-xs text-gray-500">
                  {e.ocs > 1 && `${e.ocs} OCs · `}
                  {plural(e.helpers, "helper")} · {e.signups} volunteered
                  {series && series !== e.title && ` · series ${series}`}
                  {e.proposer && ` · idea by ${e.proposer}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {canEdit ? <BigToggle event={e} /> : e.big && <Badge tone="amber">Big</Badge>}
                {/* Every row says the same while the month is being planned. */}
                {!(editable && ["draft", "scheduled"].includes(e.status)) && <Badge tone={EVENT_STATUS_TONES[e.status]}>{EVENT_STATUS_LABELS[e.status]}</Badge>}
                {editable && (
                  <Button size="sm" variant="outline" aria-label={`Edit ${e.title}`} onClick={() => setOpen({ kind: "event", event: e })}>
                    Edit
                  </Button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );

  const close = () => setOpen(null);
  return (
    <DndContext id="planner" sensors={sensors} collisionDetection={dayUnderPointer} onDragStart={(e: DragStartEvent) => setActive((e.active.data.current as Drag) ?? null)} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
      <div className={cn("grid items-start gap-6", shownIdeas.length > 0 && "lg:grid-cols-[minmax(0,1fr)_17rem]")}>
        <section aria-label="Schedule" className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-base font-bold text-gray-900">{plural(events.length, "event")}</h2>
            <div role="group" aria-label="View" className="hidden rounded-lg border border-gray-200 p-0.5 sm:flex">
              {([["calendar", "Calendar", CalendarDays], ["list", "List", List]] as const).map(([k, label, Icon]) => (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium", view === k ? "bg-esn/10 text-esn" : "text-gray-600 hover:text-esn")}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            {editable && (
              <Button onClick={() => setOpen({ kind: "new", day: firstDay })}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add an event
              </Button>
            )}
          </div>
          {error && (
            <Alert tone="error" className="mb-3">
              {error}
            </Alert>
          )}
          <div className={view === "calendar" ? "hidden sm:block" : "hidden"} data-testid="schedule-calendar">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-gray-500">
              {WEEKDAYS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {weeks.flat().map((day, i) =>
                day ? (
                  <Day key={day} day={day} today={today} weekend={i % 7 > 4} droppable={canEdit} onAdd={editable ? () => setOpen({ kind: "new", day }) : undefined}>
                    {cell(day)}
                  </Day>
                ) : (
                  <div key={`blank-${i}`} aria-hidden="true" />
                )
              )}
            </div>
            {canEdit && <p className="mt-3 text-xs text-gray-500">Drag an event to another day to move it. By keyboard: Space, arrow keys, Space.</p>}
          </div>
          <div className={view === "list" ? "" : "sm:hidden"}>{events.length ? list : <EmptyState>{editable ? "No events yet: accept ideas or add your own." : "No events."}</EmptyState>}</div>
        </section>

        {shownIdeas.length > 0 && (
          <section aria-labelledby="planner-ideas" className="rounded-2xl border border-gray-200 bg-white p-4 shadow-card max-lg:order-first lg:sticky lg:top-4" data-testid="idea-tray">
            <h2 id="planner-ideas" className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
              {plural(shownIdeas.length, "open idea")}
            </h2>
            <p className="mb-3 text-xs text-gray-500">
              Open one to decide{view === "calendar" && <span className="max-sm:hidden">, or drag it onto a day</span>}.
            </p>
            <ul className="space-y-2 lg:max-h-[70vh] lg:overflow-y-auto">
              {shownIdeas.map((i) => {
                const twice = i.formatId && events.some((e) => e.formatId === i.formatId && e.status !== "cancelled");
                return (
                  <li key={i.id}>
                    <Draggable id={`idea:${i.id}`} data={{ kind: "idea", idea: i }} disabled={pending}>
                      <button
                        type="button"
                        className="block w-full rounded-xl border border-gray-200 bg-white p-3 text-left hover:border-esn/40 hover:bg-esn/[0.03]"
                        onClick={() => setOpen({ kind: "idea", idea: i })}
                        data-testid={`tray-idea-${i.title}`}
                      >
                        <span className="block text-xs font-medium text-gray-600">{formatDate(`${i.date}T12:00:00Z`)}</span>
                        <span className="block text-sm font-semibold leading-snug text-gray-900">
                          {i.categoryId && `${emoji.get(i.categoryId) ?? ""} `}
                          {i.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-500">
                          {i.proposer}
                          {i.wantsToOc ? ", wants to be OC" : ", needs an OC"}
                        </span>
                        {twice && <span className="mt-1 block text-xs text-amber-800">This series is planned already</span>}
                      </button>
                    </Draggable>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      <DragOverlay>
        {active && <Badge tone={active.kind === "event" ? "blue" : "amber"}>{active.kind === "event" ? active.event.title : active.idea.title}</Badge>}
      </DragOverlay>
      {open?.kind === "new" && <NewEventPanel ctx={ctx} day={open.day} onClose={close} />}
      {open?.kind === "event" && events.some((e) => e.id === open.event.id) && <EditEventPanel key={open.event.id} ctx={ctx} event={open.event} onClose={close} />}
      {open?.kind === "idea" && <IdeaPanel key={open.idea.id} ctx={ctx} idea={open.idea} day={open.day} onClose={close} />}
    </DndContext>
  );
}
