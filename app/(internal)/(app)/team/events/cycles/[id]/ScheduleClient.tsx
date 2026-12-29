"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Alert, Badge, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { EVENT_STATUS_LABELS, EVENT_STATUS_TONES, EVENT_TYPE_LABELS, EVENT_TYPES, type EventStatus, type EventType } from "@/lib/labels";
import { acceptIdea, clearVolunteerResponse, createEvent, dropEvent, mergeIdea, moveIdea, rejectIdea, setEventBig, updateEvent } from "@/app/actions/planning";
import { plural } from "@/lib/plural";
import { CategoryBadge, CategorySelect, FormatSelect } from "@/components/Sorting";
import { suggestCategory, type Category, type Format } from "@/lib/formats";
import { NO_SERIES, SeriesField, seriesInput } from "@/components/SeriesField";
import { DescriptionPeek } from "@/components/DescriptionPeek";
import { DateTile } from "@/components/DateTile";
import { Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";

interface RowEvent {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  /** The start as an ISO timestamp, for the date tile. */
  startsIso: string;
  startsLabel: string;
  endsAt: string;
  location: string;
  meetingPoint: string;
  helpersNeeded: number;
  /** OCs needed (round 2026-11-04). */
  ocsNeeded: number;
  status: EventStatus;
  proposer: string | null;
  signups: number;
  categoryId: string;
  formatId: string;
  /** Advertised weeks ahead – the Events team's call (round 2026-11-10). */
  big: boolean;
}

/**
 * "Big" on a schedule row (round 2026-11-10): the Events team switches it –
 * Comms advertises big events weeks ahead. Special events and weekend trips
 * start as big. Others see it as a label.
 */
function BigToggle({ event, canMark }: { event: Pick<RowEvent, "id" | "title" | "big">; canMark: boolean }) {
  const { run, pending, error } = useAction();
  if (!canMark) return event.big ? <Badge tone="amber">Big</Badge> : null;
  return (
    <>
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
      <button
        type="button"
        aria-pressed={event.big}
        aria-label={`${event.title}: big event`}
        title={event.big ? "Big event – Comms advertises it weeks ahead. Click to take the mark off." : "Mark as a big event – Comms then advertises it weeks ahead."}
        disabled={pending}
        onClick={() => run(setEventBig, { event_id: event.id, big: !event.big }, undefined, event.big ? `${event.title} is no longer marked big.` : `${event.title} is marked big.`)}
        className={cn(
          "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50",
          event.big ? "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200" : "border-dashed border-gray-300 text-gray-500 hover:border-amber-400 hover:text-amber-800"
        )}
        data-testid={`big-${event.title}`}
      >
        <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
        {event.big ? "Big" : "Mark big"}
      </button>
    </>
  );
}

export function ScheduleRow({ event, canEdit, canMark = canEdit, categories, formats }: { event: RowEvent; canEdit: boolean; /** The Events team, also once the schedule is fixed. */ canMark?: boolean; categories: Category[]; formats: Format[] }) {
  const cycleParam = useParams<{ id: string }>().id;
  const [editing, setEditing] = useState(false);
  const { run, pending, error } = useAction();
  const [v, setV] = useState(event);

  if (editing) {
    return (
      <li className="py-3">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              updateEvent,
              {
                id: event.id,
                title: v.title,
                type: v.type,
                starts_at: v.startsAt,
                ends_at: v.endsAt || null,
                location: v.location || null,
                // Only when changed: clearing it clears the whole meeting point (address and time too).
                ...(v.meetingPoint.trim() !== event.meetingPoint ? { meeting_point: v.meetingPoint.trim() || null } : {}),
                helpers_needed: Number(v.helpersNeeded),
                ocs_needed: Number(v.ocsNeeded),
                category_id: v.categoryId || null,
                format_id: v.formatId || null,
              },
              () => setEditing(false)
            );
          }}
        >
          <Field label="Title" htmlFor={`t-${event.id}`}>
            <Input id={`t-${event.id}`} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </Field>
          <Field label="Type" htmlFor={`ty-${event.id}`}>
            <Select id={`ty-${event.id}`} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as EventType })}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Starts" htmlFor={`s-${event.id}`}>
            <Input id={`s-${event.id}`} type="datetime-local" value={v.startsAt} onChange={(e) => setV({ ...v, startsAt: e.target.value })} />
          </Field>
          <Field label="Ends (optional)" htmlFor={`e-${event.id}`}>
            <Input id={`e-${event.id}`} type="datetime-local" value={v.endsAt} onChange={(e) => setV({ ...v, endsAt: e.target.value })} />
          </Field>
          <Field label="Location name" htmlFor={`l-${event.id}`} hint="The full address is entered on the event page">
            <Input id={`l-${event.id}`} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />
          </Field>
          <Field label="Meeting point (if not there)" htmlFor={`m-${event.id}`} hint="Address and time on the event page; empty: they meet at the location">
            <Input id={`m-${event.id}`} value={v.meetingPoint} onChange={(e) => setV({ ...v, meetingPoint: e.target.value })} placeholder="e.g. München Hauptbahnhof" />
          </Field>
          <Field label="OCs needed" htmlFor={`o-${event.id}`}>
            <Input id={`o-${event.id}`} type="number" min={1} max={10} value={v.ocsNeeded} onChange={(e) => setV({ ...v, ocsNeeded: Number(e.target.value) })} />
          </Field>
          <Field label="Helpers needed" htmlFor={`h-${event.id}`}>
            <Input id={`h-${event.id}`} type="number" min={0} max={50} value={v.helpersNeeded} onChange={(e) => setV({ ...v, helpersNeeded: Number(e.target.value) })} />
          </Field>
          <Field label="Category" htmlFor={`c-${event.id}`}>
            <CategorySelect id={`c-${event.id}`} categories={categories} value={v.categoryId} onChange={(id) => setV({ ...v, categoryId: id })} />
          </Field>
          <Field label="Series" htmlFor={`f-${event.id}`}>
            <FormatSelect
              id={`f-${event.id}`}
              formats={formats}
              categories={categories}
              value={v.formatId}
              empty="A series of its own"
              like={v.title}
              onChange={(id) => setV({ ...v, formatId: id, categoryId: formats.find((f) => f.id === id)?.category_id ?? v.categoryId })}
            />
          </Field>
          <div className="sm:col-span-2 flex gap-2">
            <Button disabled={pending}>Save</Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            {error && <span className="text-xs text-red-600 self-center">{error}</span>}
          </div>
        </form>
      </li>
    );
  }

  const category = categories.find((c) => c.id === event.categoryId);
  // A date tile, time and type above the title, the staffing below; status and actions on the right.
  return (
    <li className="flex gap-3 py-3" data-testid={`schedule-${event.title}`}>
      <DateTile iso={event.startsIso} tone={["cancelled", "completed"].includes(event.status) ? "muted" : "default"} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="truncate text-xs font-medium tabular-nums text-gray-600">
            <span className="sr-only">{event.startsLabel} · </span>
            {event.startsAt.slice(11, 16)} · {EVENT_TYPE_LABELS[event.type]}
            {category && ` · ${category.emoji} ${category.name}`}
          </p>
          <a href={`/events/${event.id}?from=cycle:${cycleParam}`} className="font-semibold leading-snug text-gray-900 hover:text-esn">
            {event.title}
          </a>
          <p className="mt-0.5 text-xs text-gray-500" title={event.proposer ? `idea by ${event.proposer}` : undefined}>
            {event.ocsNeeded > 1 && `${event.ocsNeeded} OCs · `}
            {plural(event.helpersNeeded, "helper")} · {event.signups} volunteered
            {event.proposer && ` · idea by ${event.proposer}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <BigToggle event={event} canMark={canMark} />
          <Badge tone={EVENT_STATUS_TONES[event.status]}>{EVENT_STATUS_LABELS[event.status]}</Badge>
          {canEdit && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <ActionButton
                action={dropEvent}
                input={{ id: event.id }}
                variant="ghost"
                confirm={{ title: `Remove ${event.title} (${event.startsLabel}) from the schedule?`, body: `${event.signups} volunteered so far. It is dropped from the month and the volunteer form.`, confirmLabel: "Remove", danger: true }}
                done={`${event.title} removed from the schedule.`}
              >
                Remove
              </ActionButton>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/** A format fills title, type, helpers, place and category; the category is suggested from the title until picked. */
export function AddEventForm({ cycleId, defaultStart, categories, formats }: { cycleId: string; defaultStart: string; categories: Category[]; formats: Format[] }) {
  const { run, pending, error } = useAction();
  const blank = { title: "", type: "standard" as EventType, starts_at: defaultStart, location: "", meeting_point: "", helpers_needed: 2, ocs_needed: 1, category_id: "" };
  const [v, setV] = useState(blank);
  const [series, setSeries] = useState(NO_SERIES);
  const [pickedCategory, setPickedCategory] = useState(false);
  const [open, setOpen] = useState(false);
  const categoryId = pickedCategory || series.formatId ? v.category_id : (suggestCategory({ title: v.title }, categories)?.id ?? "");
  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        + Add an event
      </Button>
    );
  }
  return (
    <form
      className="grid gap-3 sm:grid-cols-2 rounded-lg border border-dashed border-gray-300 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(createEvent, { cycle_id: cycleId, ...v, location: v.location || null, meeting_point: v.meeting_point || null, helpers_needed: Number(v.helpers_needed), ocs_needed: Number(v.ocs_needed), category_id: categoryId || null, ...seriesInput(series) }, () => {
          setV(blank);
          setSeries(NO_SERIES);
          setPickedCategory(false);
          setOpen(false);
        });
      }}
    >
      <SeriesField
        id="new-format"
        formats={formats}
        categories={categories}
        value={series}
        event={{ title: v.title, type: v.type, startsAt: v.starts_at, categoryId }}
        onChange={(next) => {
          // A series fills in what it usually is: name, type, helpers, place, meeting point and category.
          const f = next.formatId !== series.formatId ? formats.find((x) => x.id === next.formatId) : undefined;
          setSeries(next);
          if (f) setV({ ...v, title: v.title || f.name, type: f.type, helpers_needed: f.helpers_needed, location: v.location || f.location || "", meeting_point: v.meeting_point || f.meeting_point || "", category_id: f.category_id ?? v.category_id });
        }}
      />
      <Field label="Title" htmlFor="new-title">
        <Input id="new-title" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required />
      </Field>
      <Field label="Category" htmlFor="new-category" hint={!pickedCategory && !series.formatId && categoryId ? "Suggested from the title" : undefined}>
        <CategorySelect
          id="new-category"
          categories={categories}
          value={categoryId}
          onChange={(id) => {
            setPickedCategory(true);
            setV({ ...v, category_id: id });
          }}
        />
      </Field>
      <Field label="Type" htmlFor="new-type">
        <Select id="new-type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as EventType })}>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {EVENT_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Starts" htmlFor="new-start">
        <Input id="new-start" type="datetime-local" value={v.starts_at} onChange={(e) => setV({ ...v, starts_at: e.target.value })} required />
      </Field>
      <Field label="OCs needed" htmlFor="new-ocs">
        <Input id="new-ocs" type="number" min={1} max={10} value={v.ocs_needed} onChange={(e) => setV({ ...v, ocs_needed: Number(e.target.value) })} />
      </Field>
      <Field label="Helpers needed" htmlFor="new-helpers">
        <Input id="new-helpers" type="number" min={0} max={50} value={v.helpers_needed} onChange={(e) => setV({ ...v, helpers_needed: Number(e.target.value) })} />
      </Field>
      <Field label="Location name" htmlFor="new-location" hint="The full address is entered on the event page">
        <Input id="new-location" value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />
      </Field>
      <Field label="Meeting point (if not there)" htmlFor="new-meeting" hint="Address and time on the event page">
        <Input id="new-meeting" value={v.meeting_point} onChange={(e) => setV({ ...v, meeting_point: e.target.value })} placeholder="e.g. München Hauptbahnhof" />
      </Field>
      <div className="flex items-end gap-2">
        <Button disabled={pending}>Add event</Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
      {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
    </form>
  );
}

export function IdeaCard({
  idea,
  cycleId,
  events,
  canEdit,
  categories,
  formats,
  sameFormatIdeas = 0,
}: {
  idea: {
    id: string;
    title: string;
    date: string;
    pitch: string;
    helpers: number;
    /** OCs needed and the partners asked (round 2026-11-04). */
    ocs?: number;
    partners?: Array<{ name: string; role: "oc" | "helper"; status: string }>;
    wantsToOc: boolean;
    proposer: string; typeSuggestion?: EventType | null; categoryId?: string | null; formatId?: string | null };
  cycleId: string;
  events: Array<{ id: string; title: string; formatId?: string | null; when?: string }>;
  canEdit: boolean;
  categories: Category[];
  formats: Format[];
  /** Other open ideas of the same format this month. */
  sameFormatIdeas?: number;
}) {
  const { run, pending, error } = useAction();
  const [mode, setMode] = useState<"none" | "accept" | "merge" | "reject" | "move">("none");
  // "Propose this again" on /ideas suggests the earlier event's type.
  const [type, setType] = useState<EventType>(idea.typeSuggestion ?? "standard");
  const [start, setStart] = useState(`${idea.date}T19:00`);
  const [helpers, setHelpers] = useState(idea.helpers);
  const [mergeInto, setMergeInto] = useState(events[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(idea.date);
  const [categoryId, setCategoryId] = useState(idea.categoryId ?? "");
  const [series, setSeries] = useState({ ...NO_SERIES, formatId: idea.formatId ?? "" });
  const format = formats.find((f) => f.id === idea.formatId);
  const planned = idea.formatId ? events.filter((e) => e.formatId === idea.formatId) : [];

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-white p-4" data-testid={`idea-${idea.title}`}>
      <div className="flex gap-3">
        <DateTile iso={`${idea.date}T12:00:00Z`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-gray-600">by {idea.proposer}</p>
          <p className="font-semibold leading-snug text-gray-900">{idea.title}</p>
          <span className="sr-only">{idea.date}</span>
        </div>
      </div>
      <p className="flex flex-wrap gap-1.5 text-xs">
        {(idea.ocs ?? 1) > 1 && <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-700">{idea.ocs} OCs</span>}
        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-700">{plural(idea.helpers, "helper")}</span>
        <span className={idea.wantsToOc ? "rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-800" : "rounded-md bg-gray-100 px-2 py-0.5 text-gray-500"}>{idea.wantsToOc ? "wants to OC" : "not OC"}</span>
      </p>
      {!!idea.partners?.length && (
        <p className="text-xs text-gray-600">
          With:{" "}
          {idea.partners.map((p) => `${p.name} (${p.role === "oc" ? "co-OC" : "helper"}${p.status === "accepted" ? "" : p.status === "declined" ? ", said no" : ", not answered yet"})`).join(", ")}
        </p>
      )}
      {(idea.categoryId || format) && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
          <CategoryBadge category={categories.find((c) => c.id === idea.categoryId)} />
          {format && <span>a run of {format.name}</span>}
        </div>
      )}
      {planned.length > 0 && (
        <p className="text-xs text-amber-800" data-testid="format-planned">
          {format?.name ?? "This series"} is planned already: {planned.map((e) => e.when ?? e.title).join(", ")}
        </p>
      )}
      {sameFormatIdeas > 0 && <p className="text-xs text-esn-dark">{plural(sameFormatIdeas, "more idea")} for {format?.name ?? "this series"} this month – merge them?</p>}
      {idea.pitch && <p className="line-clamp-6 whitespace-pre-line text-sm text-gray-700">{idea.pitch}</p>}
      {format && <DescriptionPeek className="self-start" formatId={format.id} title={format.name} />}
      {canEdit && mode === "none" && (
        <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-3">
          <Button size="sm" onClick={() => setMode("accept")}>
            Accept
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("merge")} disabled={!events.length}>
            Merge
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMode("move")}>
            Move
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMode("reject")}>
            Reject
          </Button>
        </div>
      )}
      {mode === "accept" && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(acceptIdea, { idea_id: idea.id, cycle_id: cycleId, type, starts_at: start, helpers_needed: Number(helpers), category_id: categoryId || null, ...seriesInput(series) });
          }}
        >
          <Field label="Event type" htmlFor={`type-${idea.id}`}>
            <Select id={`type-${idea.id}`} value={type} onChange={(e) => setType(e.target.value as EventType)}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Starts" htmlFor={`start-${idea.id}`}>
            <Input id={`start-${idea.id}`} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Helpers" htmlFor={`helpers-${idea.id}`}>
            <Input id={`helpers-${idea.id}`} type="number" min={0} value={helpers} onChange={(e) => setHelpers(Number(e.target.value))} />
          </Field>
          <Field label="Category" htmlFor={`cat-${idea.id}`}>
            <CategorySelect id={`cat-${idea.id}`} categories={categories} value={categoryId} onChange={setCategoryId} />
          </Field>
          <SeriesField
            id={`fmt-${idea.id}`}
            formats={formats}
            categories={categories}
            value={series}
            event={{ title: idea.title, type, startsAt: start, categoryId }}
            onChange={(next) => {
              const f = next.formatId !== series.formatId ? formats.find((x) => x.id === next.formatId) : undefined;
              setSeries(next);
              if (f?.category_id) setCategoryId(f.category_id);
            }}
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={pending}>
              Add to schedule
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode("none")}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {mode === "merge" && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(mergeIdea, { idea_id: idea.id, event_id: mergeInto, note: note || undefined });
          }}
        >
          <Select aria-label="Merge into" value={mergeInto} onChange={(e) => setMergeInto(e.target.value)}>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </Select>
          <Input aria-label="Note" placeholder="Note to the proposer (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" disabled={pending}>
              Merge
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode("none")}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {mode === "move" && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(moveIdea, { idea_id: idea.id, proposed_date: date });
          }}
        >
          <Input aria-label="New date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-auto" />
          <Button size="sm" disabled={pending}>
            Move
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setMode("none")}>
            Cancel
          </Button>
        </form>
      )}
      {mode === "reject" && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(rejectIdea, { idea_id: idea.id, note: note || undefined });
          }}
        >
          <Textarea aria-label="Reason" placeholder="A short reason for the proposer (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={pending}>
              Reject
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setMode("none")}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/** Events clears one volunteer's locked answers (with a reason) so they can submit again. */
export function ClearResponseButton({ cycleId, profileId, name }: { cycleId: string; profileId: string; name: string }) {
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Clear
      </Button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2 w-full"
      onSubmit={(e) => {
        e.preventDefault();
        run(clearVolunteerResponse, { cycle_id: cycleId, profile_id: profileId, reason }, () => setOpen(false), `${name}'s answers cleared – they can submit again.`);
      }}
    >
      <Input aria-label={`Reason for clearing ${name}'s answers`} placeholder="Reason (logged)" value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 grow w-48" required />
      <Button size="sm" variant="destructive" disabled={pending || !reason.trim()}>
        Clear answers
      </Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </form>
  );
}
