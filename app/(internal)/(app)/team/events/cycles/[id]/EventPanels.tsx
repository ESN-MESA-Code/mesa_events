"use client";

import { useMemo, useOptimistic, useState } from "react";
import Link from "@/components/Link";
import { Megaphone } from "lucide-react";
import { Alert, Button, buttonVariants, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { SidePanel, SidePanelFooter } from "@/components/SidePanel";
import { TitleSearch } from "@/components/TitleSearch";
import { CategorySelect, FormatSelect } from "@/components/Sorting";
import { NO_SERIES, SeriesField, seriesInput } from "@/components/SeriesField";
import { DescriptionPeek } from "@/components/DescriptionPeek";
import { acceptIdea, createEvent, dropEvent, mergeIdea, moveIdea, rejectIdea, setEventBig, updateEvent } from "@/app/actions/planning";
import { EVENT_TYPE_LABELS, EVENT_TYPES, type EventStatus, type EventType } from "@/lib/labels";
import { formatName, seriesNamed, suggestCategory, type Category, type Format } from "@/lib/formats";
import { eventFromEarlier, usualTime, type EarlierEvent } from "@/lib/inspiration";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface PlanEvent {
  id: string;
  title: string;
  type: EventType;
  /** Berlin datetime-local values; end "" when there is none. */
  start: string;
  end: string;
  startsIso: string;
  startsLabel: string;
  location: string;
  meetingPoint: string;
  helpers: number;
  ocs: number;
  status: EventStatus;
  proposer: string | null;
  signups: number;
  categoryId: string;
  formatId: string;
  /** Advertised weeks ahead – the Events team's call (round 2026-11-10). */
  big: boolean;
  /** Can be moved (not started, not cancelled). */
  movable: boolean;
  /** Its team knows the date already: moving it asks first and is told in Chat (2026-12-26). */
  told: boolean;
}

export interface PlanIdea {
  id: string;
  title: string;
  date: string;
  pitch: string;
  helpers: number;
  ocs: number;
  partners: Array<{ name: string; role: "oc" | "helper"; status: string }>;
  wantsToOc: boolean;
  proposer: string;
  type: EventType | null;
  categoryId: string;
  formatId: string;
}

/** Something else on the calendar that month: a big event of its own track, a trip that began in the month before, an internal event. */
export interface OtherEvent {
  id: string;
  title: string;
  start: string;
  end: string;
}

/** What every panel needs to know about the month. */
export interface PlanContext {
  cycleId: string;
  events: PlanEvent[];
  /** Everything on the calendar that month, also outside the plan, for "Also that day". */
  entries: Array<{ id: string; title: string; start: string; days: string[] }>;
  categories: Category[];
  formats: Format[];
  earlier: EarlierEvent[];
}

const day = (iso: string) => formatDate(`${iso}T12:00:00Z`);
const at = (start: string) => `${day(start.slice(0, 10))}, ${start.slice(11, 16)}`;

/** What else is on that day, and whether the series is planned already: said before it is saved. */
function Clashes({ ctx, start, title, picked, self }: { ctx: PlanContext; start: string; title: string; /** The series picked; without one, the one of its name. */ picked: string; self?: string }) {
  const formatId = picked || seriesNamed([title, formatName(title)], ctx.formats)?.id;
  const same = ctx.entries.filter((e) => e.id !== self && e.days.includes(start.slice(0, 10)));
  const again = formatId ? ctx.events.filter((e) => e.id !== self && e.formatId === formatId && e.status !== "cancelled") : [];
  if (!same.length && !again.length) return null;
  return (
    <div className="space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="clashes">
      {same.length > 0 && <p>Also that day: {same.map((e) => `${e.title} (${e.start.slice(11, 16)})`).join(", ")}</p>}
      {again.length > 0 && (
        <p data-testid="format-planned">
          {ctx.formats.find((f) => f.id === formatId)?.name ?? "This series"} is planned already: {again.map((e) => at(e.start)).join("; ")}
        </p>
      )}
    </div>
  );
}

function TypeSelect({ id, value, onChange }: { id: string; value: EventType; onChange: (t: EventType) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value as EventType)}>
      {EVENT_TYPES.map((t) => (
        <option key={t} value={t}>
          {EVENT_TYPE_LABELS[t]}
        </option>
      ))}
    </Select>
  );
}

/** A new event on `day`: an earlier one picked in the title fills in the rest, also its series and the time of its last run. */
export function NewEventPanel({ ctx, day: onDay, onClose }: { ctx: PlanContext; day: string; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const { categories, formats, earlier } = ctx;
  const [v, setV] = useState({ title: "", type: "standard" as EventType, start: `${onDay}T19:00`, end: "", location: "", meetingPoint: "", helpers: 2, ocs: 1, categoryId: "" });
  const [series, setSeries] = useState(NO_SERIES);
  // What somebody typed stays, whatever is picked afterwards.
  const [byHand, setByHand] = useState<ReadonlySet<string>>(new Set());
  const set = (patch: Partial<typeof v>) => {
    setV((x) => ({ ...x, ...patch }));
    setByHand((x) => new Set([...x, ...Object.keys(patch)]));
  };
  const categoryId = byHand.has("categoryId") || series.formatId ? v.categoryId : v.categoryId || (suggestCategory({ title: v.title }, categories)?.id ?? "");

  function fill(g: EarlierEvent, keepTitle: boolean) {
    const f = eventFromEarlier(g, formats);
    setSeries({ formatId: f.formatId, place: "" });
    setV((x) => ({
      ...x,
      title: keepTitle && x.title.trim() ? x.title : f.title,
      type: byHand.has("type") ? x.type : f.type,
      helpers: byHand.has("helpers") ? x.helpers : f.helpers,
      location: byHand.has("location") ? x.location : f.location,
      meetingPoint: byHand.has("meetingPoint") ? x.meetingPoint : f.meetingPoint,
      categoryId: byHand.has("categoryId") ? x.categoryId : f.categoryId,
      start: byHand.has("start") || !f.time ? x.start : `${x.start.slice(0, 10)}T${f.time}`,
    }));
  }

  return (
    <SidePanel title="Add an event" description={day(onDay)} onClose={onClose} testId="event-panel">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            createEvent,
            {
              cycle_id: ctx.cycleId,
              title: v.title,
              type: v.type,
              starts_at: v.start,
              ends_at: v.end || null,
              location: v.location || null,
              meeting_point: v.meetingPoint || null,
              helpers_needed: Number(v.helpers),
              ocs_needed: Number(v.ocs),
              category_id: categoryId || null,
              ...seriesInput(series),
            },
            onClose,
            `${v.title} is on the schedule.`
          );
        }}
      >
        <Field label="Title" htmlFor="new-title" hint="Pick an earlier event to fill in its series and details, or type a new name.">
          <TitleSearch id="new-title" field={{ value: v.title, required: true, autoFocus: true, onChange: (e) => setV({ ...v, title: e.target.value }) }} text={v.title} options={earlier} categories={categories} onPick={(g) => fill(g, false)} placeholder="e.g. Karaoke Night" />
        </Field>
        <SeriesField
          id="new-format"
          formats={formats}
          categories={categories}
          value={series}
          event={{ title: v.title, type: v.type, startsAt: v.start, endsAt: v.end, categoryId }}
          onChange={(next) => {
            const g = next.formatId && next.formatId !== series.formatId ? earlier.find((x) => x.format?.id === next.formatId) : undefined;
            if (g) fill(g, true);
            else setSeries(next);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="new-start">
            <Input id="new-start" type="datetime-local" value={v.start} onChange={(e) => set({ start: e.target.value })} required />
          </Field>
          <Field label="Ends (optional)" htmlFor="new-end">
            <Input id="new-end" type="datetime-local" value={v.end} min={v.start} onChange={(e) => set({ end: e.target.value })} />
          </Field>
        </div>
        <Clashes ctx={ctx} start={v.start} title={v.title} picked={series.formatId} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="OCs needed" htmlFor="new-ocs">
            <Input id="new-ocs" type="number" min={1} max={10} value={v.ocs} onChange={(e) => set({ ocs: Number(e.target.value) })} />
          </Field>
          <Field label="Helpers needed" htmlFor="new-helpers">
            <Input id="new-helpers" type="number" min={0} max={50} value={v.helpers} onChange={(e) => set({ helpers: Number(e.target.value) })} />
          </Field>
          <Field label="Type" htmlFor="new-type">
            <TypeSelect id="new-type" value={v.type} onChange={(type) => set({ type })} />
          </Field>
          <Field label="Category" htmlFor="new-category">
            <CategorySelect id="new-category" categories={categories} value={categoryId} onChange={(id) => set({ categoryId: id })} />
          </Field>
        </div>
        <Field label="Location name" htmlFor="new-location" hint="The full address is entered on the event page">
          <Input id="new-location" value={v.location} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field label="Meeting point (if not there)" htmlFor="new-meeting">
          <Input id="new-meeting" value={v.meetingPoint} onChange={(e) => set({ meetingPoint: e.target.value })} placeholder="e.g. München Hauptbahnhof" />
        </Field>
        <SidePanelFooter>
          {error && <Alert tone="error" className="w-full">{error}</Alert>}
          <Button disabled={pending}>Add event</Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </SidePanelFooter>
      </form>
    </SidePanel>
  );
}

/** "Big" (round 2026-11-10): Comms advertises big events weeks ahead. Special events and weekend trips start as big. */
export function BigToggle({ event }: { event: Pick<PlanEvent, "id" | "title" | "big"> }) {
  const { run, pending, error } = useAction();
  const [big, setBig] = useOptimistic(event.big);
  return (
    <>
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
      <button
        type="button"
        aria-pressed={big}
        aria-label={`${event.title}: big event`}
        title={big ? "Big event – Comms advertises it weeks ahead. Click to take the mark off." : "Mark as a big event – Comms then advertises it weeks ahead."}
        disabled={pending}
        onClick={() => run(setEventBig, { event_id: event.id, big: !event.big }, undefined, event.big ? `${event.title} is no longer marked big.` : `${event.title} is marked big.`, () => setBig(!event.big))}
        className={cn(
          "inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors disabled:opacity-50",
          big ? "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200" : "border-dashed border-gray-300 text-gray-500 hover:border-amber-400 hover:text-amber-800"
        )}
        data-testid={`big-${event.title}`}
      >
        <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
        {big ? "Big" : "Mark big"}
      </button>
    </>
  );
}

export function EditEventPanel({ ctx, event, onClose }: { ctx: PlanContext; event: PlanEvent; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const { categories, formats } = ctx;
  const [v, setV] = useState(event);
  const id = (x: string) => `edit-${x}`;
  return (
    <SidePanel
      title={event.title}
      description={
        <>
          {event.signups} volunteered{event.proposer && ` · idea by ${event.proposer}`}
        </>
      }
      onClose={onClose}
      testId="event-panel"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            updateEvent,
            {
              id: event.id,
              title: v.title,
              type: v.type,
              starts_at: v.start,
              ends_at: v.end || null,
              location: v.location || null,
              // Only when changed: clearing it clears the whole meeting point (address and time too).
              ...(v.meetingPoint.trim() !== event.meetingPoint ? { meeting_point: v.meetingPoint.trim() || null } : {}),
              helpers_needed: Number(v.helpers),
              ocs_needed: Number(v.ocs),
              category_id: v.categoryId || null,
              ...(v.formatId !== event.formatId ? { format_id: v.formatId || null } : {}),
            },
            onClose,
            `${v.title} saved.`
          );
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/events/${event.id}?from=cycle:${ctx.cycleId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Open the event page
          </Link>
          <BigToggle event={ctx.events.find((e) => e.id === event.id) ?? event} />
        </div>
        <Field label="Title" htmlFor={id("title")}>
          <Input id={id("title")} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required />
        </Field>
        <Field label="Series" htmlFor={id("series")}>
          <FormatSelect
            id={id("series")}
            formats={formats}
            categories={categories}
            value={v.formatId}
            empty="A series of its own"
            like={v.title}
            onChange={(formatId) => setV({ ...v, formatId, categoryId: formats.find((f) => f.id === formatId)?.category_id ?? v.categoryId })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor={id("start")}>
            <Input id={id("start")} type="datetime-local" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} required />
          </Field>
          <Field label="Ends (optional)" htmlFor={id("end")}>
            <Input id={id("end")} type="datetime-local" value={v.end} onChange={(e) => setV({ ...v, end: e.target.value })} />
          </Field>
        </div>
        <Clashes ctx={ctx} start={v.start} title={v.title} picked={v.formatId} self={event.id} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="OCs needed" htmlFor={id("ocs")}>
            <Input id={id("ocs")} type="number" min={1} max={10} value={v.ocs} onChange={(e) => setV({ ...v, ocs: Number(e.target.value) })} />
          </Field>
          <Field label="Helpers needed" htmlFor={id("helpers")}>
            <Input id={id("helpers")} type="number" min={0} max={50} value={v.helpers} onChange={(e) => setV({ ...v, helpers: Number(e.target.value) })} />
          </Field>
          <Field label="Type" htmlFor={id("type")}>
            <TypeSelect id={id("type")} value={v.type} onChange={(type) => setV({ ...v, type })} />
          </Field>
          <Field label="Category" htmlFor={id("category")}>
            <CategorySelect id={id("category")} categories={categories} value={v.categoryId} onChange={(categoryId) => setV({ ...v, categoryId })} />
          </Field>
        </div>
        <Field label="Location name" htmlFor={id("location")} hint="The full address is entered on the event page">
          <Input id={id("location")} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />
        </Field>
        <Field label="Meeting point (if not there)" htmlFor={id("meeting")} hint="Empty: they meet at the location">
          <Input id={id("meeting")} value={v.meetingPoint} onChange={(e) => setV({ ...v, meetingPoint: e.target.value })} placeholder="e.g. München Hauptbahnhof" />
        </Field>
        <SidePanelFooter>
          {error && <Alert tone="error" className="w-full">{error}</Alert>}
          <Button disabled={pending}>Save</Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <span className="ml-auto">
            <ActionButton
              action={dropEvent}
              input={{ id: event.id }}
              variant="ghost"
              size="default"
              confirm={{ title: `Remove ${event.title} (${event.startsLabel}) from the schedule?`, body: `${event.signups} volunteered so far. It is dropped from the month and the volunteer form.`, confirmLabel: "Remove", danger: true }}
              done={`${event.title} removed from the schedule.`}
            >
              Remove
            </ActionButton>
          </span>
        </SidePanelFooter>
      </form>
    </SidePanel>
  );
}

type Other = "merge" | "move" | "reject";

/** What to do with an idea besides accepting it: into another event, to another date, or not this time. */
export function IdeaOtherForm({ idea, mode, events, onCancel, onDone }: { idea: Pick<PlanIdea, "id" | "title" | "date">; mode: Other; events: Array<{ id: string; title: string }>; onCancel: () => void; onDone?: () => void }) {
  const { run, pending, error } = useAction();
  const [into, setInto] = useState("");
  const [date, setDate] = useState(idea.date);
  const [note, setNote] = useState("");
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === "merge") run(mergeIdea, { idea_id: idea.id, event_id: into, note: note || undefined }, onDone, `${idea.title} merged.`);
        else if (mode === "move") run(moveIdea, { idea_id: idea.id, proposed_date: date }, onDone, `${idea.title} moved to ${day(date)}.`);
        else run(rejectIdea, { idea_id: idea.id, note: note || undefined }, onDone, "The proposer is told.");
      }}
    >
      {mode === "merge" && (
        <Select aria-label="Merge into" value={into} onChange={(e) => setInto(e.target.value)} required>
          <option value="">Merge into …</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </Select>
      )}
      {mode === "move" && <Input aria-label="New date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />}
      {mode === "merge" && <Input aria-label="Note" placeholder="Note to the proposer (optional)" value={note} onChange={(e) => setNote(e.target.value)} />}
      {mode === "reject" && <Textarea aria-label="Reason" placeholder="A short reason for the proposer (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button size="sm" variant={mode === "reject" ? "destructive" : undefined} disabled={pending}>
          {mode === "merge" ? "Merge" : mode === "move" ? "Move" : "Reject"}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
          Back
        </Button>
      </div>
    </form>
  );
}

export const partnersLine = (partners: PlanIdea["partners"]) =>
  partners.map((p) => `${p.name} (${p.role === "oc" ? "co-OC" : "helper"}${p.status === "accepted" ? "" : p.status === "declined" ? ", said no" : ", not answered yet"})`).join(", ");

/** An idea to decide: what it says, then when it takes place (`day`: where it was dropped) – or another decision. */
export function IdeaPanel({ ctx, idea, day: onDay, onClose }: { ctx: PlanContext; idea: PlanIdea; day?: string; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const { categories, formats, earlier } = ctx;
  const timeOf = useMemo(() => new Map(earlier.filter((g) => g.format).map((g) => [g.format!.id, usualTime(g)])), [earlier]);
  const [other, setOther] = useState<Other | null>(null);
  const [type, setType] = useState<EventType>(idea.type ?? "standard");
  const [start, setStart] = useState(`${onDay ?? idea.date}T${timeOf.get(idea.formatId) ?? "19:00"}`);
  const [touched, setTouched] = useState(false);
  const [helpers, setHelpers] = useState(idea.helpers);
  const [categoryId, setCategoryId] = useState(idea.categoryId);
  const [series, setSeries] = useState({ ...NO_SERIES, formatId: idea.formatId });
  const format = formats.find((f) => f.id === series.formatId);
  return (
    <SidePanel title={idea.title} description={`Idea by ${idea.proposer || "someone"} for ${day(idea.date)}`} onClose={onClose} testId="idea-panel">
      <div className="space-y-4 pb-4">
        <div className="space-y-2 rounded-xl bg-gray-50 p-4 text-sm text-gray-700">
          {idea.pitch ? <p className="whitespace-pre-line">{idea.pitch}</p> : <p className="text-gray-500">No pitch.</p>}
          <p className="text-gray-600">
            {idea.wantsToOc ? `${idea.proposer || "The proposer"} wants to be the OC` : "Needs an OC"}
            {idea.partners.length > 0 && ` · with ${partnersLine(idea.partners)}`}
          </p>
          {format && <DescriptionPeek formatId={format.id} title={format.name} />}
        </div>
        {other ? (
          <section className="space-y-3" aria-label="Another decision">
            <h3 className="text-sm font-semibold text-gray-900">{other === "merge" ? "Merge into an event of this month" : other === "move" ? "Move to another date, also in another month" : "Not this time"}</h3>
            <IdeaOtherForm idea={idea} mode={other} events={ctx.events} onCancel={() => setOther(null)} onDone={onClose} />
          </section>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(acceptIdea, { idea_id: idea.id, cycle_id: ctx.cycleId, type, starts_at: start, helpers_needed: Number(helpers), category_id: categoryId || null, ...seriesInput(series) }, onClose, `${idea.title} is on the schedule.`);
            }}
          >
            <Field label="Starts" htmlFor="accept-start">
              <Input
                id="accept-start"
                type="datetime-local"
                value={start}
                onChange={(e) => {
                  setTouched(true);
                  setStart(e.target.value);
                }}
                required
              />
            </Field>
            <Clashes ctx={ctx} start={start} title={idea.title} picked={series.formatId} />
            <SeriesField
              id="accept-series"
              formats={formats}
              categories={categories}
              value={series}
              event={{ title: idea.title, type, startsAt: start, categoryId }}
              onChange={(next) => {
                if (next.formatId && next.formatId !== series.formatId) {
                  const f = formats.find((x) => x.id === next.formatId);
                  if (f?.category_id) setCategoryId(f.category_id);
                  const time = timeOf.get(next.formatId);
                  if (time && !touched) setStart(`${start.slice(0, 10)}T${time}`);
                }
                setSeries(next);
              }}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field label="Event type" htmlFor="accept-type">
                <TypeSelect id="accept-type" value={type} onChange={setType} />
              </Field>
              <Field label="Helpers" htmlFor="accept-helpers">
                <Input id="accept-helpers" type="number" min={0} max={50} value={helpers} onChange={(e) => setHelpers(Number(e.target.value))} />
              </Field>
            </div>
            <Field label="Category" htmlFor="accept-category">
              <CategorySelect id="accept-category" categories={categories} value={categoryId} onChange={setCategoryId} />
            </Field>
            {error && <Alert tone="error">{error}</Alert>}
            <Button className="w-full" size="lg" disabled={pending}>
              Add to schedule
            </Button>
            <div className="flex flex-wrap items-center gap-1 border-t border-gray-100 pt-3 text-sm text-gray-600">
              <span className="mr-1">Or:</span>
              <Button size="sm" type="button" variant="outline" disabled={!ctx.events.length} onClick={() => setOther("merge")}>
                Merge
              </Button>
              <Button size="sm" type="button" variant="outline" onClick={() => setOther("move")}>
                Move
              </Button>
              <Button size="sm" type="button" variant="ghost" onClick={() => setOther("reject")}>
                Reject
              </Button>
            </div>
          </form>
        )}
      </div>
    </SidePanel>
  );
}
