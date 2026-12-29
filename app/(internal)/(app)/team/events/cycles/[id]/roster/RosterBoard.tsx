"use client";

// The month's roster (redesign 2026-12-29), built around what the Events team
// does here: see which events miss someone, find who could take the place,
// check what a person already has, confirm.
//   - Events are rows, one line per fact; what is missing is the only thing
//     in amber. A click on it lists who could take it (PeoplePanel).
//   - A click on a person shows the month from their side: filled = on it,
//     dashed with a star = asked for it, hatched = at the same time as another
//     of theirs, flat = the rest. The month strip says the same at a glance.
//   - Drag and drop does all of it as well.
// Changes show at once. Before the confirmation they are saved at once and can
// be undone; afterwards each waits 10 s for Undo (usability review #20).
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import Link from "next/link";
import { Check, Star, TriangleAlert, UsersRound, X } from "lucide-react";
import { Alert, Badge } from "@/components/ui";
import { describeError, useAction, type ServerAction } from "@/components/ActionButton";
import { assign, moveAssignment, unassign } from "@/app/actions/planning";
import { setNonCrucial } from "@/app/actions/reliability";
import { callAction } from "@/lib/clientAction";
import { CYCLE_STATUS_LABELS } from "@/lib/labels";
import { applyChange, clashesWith, displacedOcs, eventsByPerson, openSlots, standing, type BoardAssignment, type BoardEvent, type BoardPerson, type Change, type Role } from "@/lib/rosterBoard";
import { blacklistAllows } from "@/lib/reliability";
import { cn } from "@/lib/utils";
import { BoardContext, ROLE_LABEL, rowId, useBoard, type BoardState, type DragData, type Slot } from "./board";
import { EventRow } from "./EventRow";
import { PeoplePanel } from "./PeoplePanel";
import { MonthStrip } from "./MonthStrip";

/** How long a change on a confirmed roster waits for Undo before it is saved and announced. */
const UNDO_MS = 10_000;

type NewChange = Change extends infer C ? (C extends Change ? Omit<C, "id"> : never) : never;
type Step = [ServerAction, unknown];
/** The steps to send; null when what they act on is not there (any more). */
type Steps = () => Promise<Step[] | null>;
type Filter = "all" | "open" | "clash";

export function RosterBoard({
  cycleId,
  events: saved,
  people,
  others = [],
  editable,
  confirmed,
  canMarkCrucial = false,
  actions,
}: {
  cycleId: string;
  events: BoardEvent[];
  people: BoardPerson[];
  others?: BoardPerson[];
  editable: boolean;
  confirmed: boolean;
  /** The Events team marks events non-crucial (also before the allocation). */
  canMarkCrucial?: boolean;
  /** Re-run and confirm, beside the filters. */
  actions?: React.ReactNode;
}) {
  const router = useRouter();
  const { run, error, setError, toast } = useAction();
  const [, startTransition] = useTransition();
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<BoardState["moving"]>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [dragging, setDragging] = useState<DragData | null>(null);
  /** The people panel on phones (a sheet there). */
  const [sheet, setSheet] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  // ── Changes the server does not have yet ────────────────────────────────
  const [changes, setChanges] = useState<Array<Change & { saved?: boolean }>>([]);
  const nextId = useRef(1);
  /** Waiting for Undo: what an expired message may still save. */
  const waiting = useRef(new Set<number>());
  // New data from the server has every change saved before it.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    if (changes.some((c) => c.saved)) setChanges(changes.filter((c) => !c.saved));
  }
  const latest = useRef({ saved, confirmed });
  useEffect(() => {
    latest.current = { saved, confirmed };
  }, [saved, confirmed]);
  const waitingCount = confirmed ? changes.filter((c) => !c.saved).length : 0;

  const events = useMemo(() => changes.reduce(applyChange, [...saved].sort((a, b) => a.startsAt.localeCompare(b.startsAt))), [changes, saved]);
  const byPerson = useMemo(() => eventsByPerson(events), [events]);
  const byId = useMemo(() => new Map([...others, ...people].map((p) => [p.id, p])), [others, people]);
  const nameOf = (id: string) => byId.get(id)?.name ?? "Someone";

  const drop = (id: number) => {
    waiting.current.delete(id);
    setChanges((list) => list.filter((c) => c.id !== id));
  };

  /** Runs the steps one after the other; the first that fails ends it with its message. */
  function send(steps: Steps, change: number | null, done?: () => void) {
    startTransition(async () => {
      const list = await steps();
      if (!list) {
        setError("This could not be undone: the roster has changed in the meantime. Please check the event.");
        router.refresh();
        return;
      }
      for (const [action, input] of list) {
        const r = await callAction(() => action(input));
        if (!r.ok) {
          if (change) drop(change);
          setError(describeError(r));
          router.refresh();
          return;
        }
      }
      if (change) setChanges((list) => list.map((c) => (c.id === change ? { ...c, saved: true } : c)));
      router.refresh();
      done?.();
    });
  }

  /** Shows a change at once and saves it: now, or on a confirmed roster after the time for Undo. */
  function change(c: NewChange, what: string, step: Step, undo: Steps) {
    const id = nextId.current++;
    setError(null);
    setChanges((list) => [...list, { ...c, id } as Change]);
    if (!confirmed) {
      send(async () => [step], id, () =>
        toast(`${what}.`, {
          action: {
            label: "Undo",
            onClick: () => {
              if (latest.current.confirmed) return setError("The roster was confirmed in the meantime: change it on the event itself.");
              send(undo, null);
            },
          },
        })
      );
      return;
    }
    waiting.current.add(id);
    toast(`${what} – saved and announced in ${UNDO_MS / 1000} s.`, {
      tone: "info",
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => drop(id) },
      onExpire: () => {
        if (!waiting.current.delete(id)) return;
        send(async () => [step], id);
      },
    });
  }

  /** Why `person` cannot take `role` on `ev`, or null. */
  const refusal = (person: BoardPerson | undefined, ev: BoardEvent, role: Role) =>
    person?.blacklisted && !blacklistAllows(role, ev.nonCrucial) ? `${person.name} is on the blacklist: only as a helper on an event marked non-crucial.` : null;

  /** Someone's place on an event as the server has it. Right after a change its data may still be on the way: without waiting, Undo would leave them on both events. */
  async function placeOf(profileId: string, eventId: string) {
    for (let i = 0; i < 50; i++) {
      const place = latest.current.saved.find((e) => e.id === eventId)?.assignments.find((a) => a.profileId === profileId);
      if (place) return place;
      await new Promise((done) => setTimeout(done, 100));
    }
    return null;
  }

  /** The steps that take back someone's new place on `ev`: off it (or their old role), and the OCs who made room are OC again. */
  async function takeBack(profileId: string, ev: BoardEvent, before: Role | undefined, displaced: BoardAssignment[]): Promise<Step[] | null> {
    const place = before ? null : await placeOf(profileId, ev.id);
    if (!before && !place) return null;
    return [
      before ? [assign, { event_id: ev.id, profile_id: profileId, role: before }] : [unassign, { assignment_id: place!.id }],
      ...displaced.map((d): Step => [assign, { event_id: ev.id, profile_id: d.profileId, role: "oc" }]),
    ];
  }
  const swapNote = (displaced: BoardAssignment[]) => (displaced.length ? `, ${displaced.map((d) => nameOf(d.profileId)).join(" and ")} now helps` : "");

  function add(profileId: string, ev: BoardEvent, role: Role) {
    const no = refusal(byId.get(profileId), ev, role);
    if (no) return setError(no);
    const before = ev.assignments.find((a) => a.profileId === profileId)?.role;
    if (before === role) return;
    const displaced = role === "oc" ? displacedOcs(ev, profileId) : [];
    change(
      { kind: "add", profileId, eventId: ev.id, role },
      `${nameOf(profileId)} added to ${ev.title} (${ROLE_LABEL[role]})${swapNote(displaced)}`,
      [assign, { event_id: ev.id, profile_id: profileId, role }],
      () => takeBack(profileId, ev, before, displaced)
    );
    // The slot stays open while more people are missing.
    if (slot?.eventId === ev.id && slot.role === role && openSlots(ev)[role] <= 1) closeSlot();
  }

  function move(a: BoardAssignment, from: BoardEvent, to: BoardEvent, role: Role) {
    setMoving(null);
    const no = refusal(byId.get(a.profileId), to, role);
    if (no) return setError(no);
    if (to.id === from.id && role === a.role) return;
    if (to.id !== from.id && to.assignments.some((x) => x.profileId === a.profileId)) return setError(`${nameOf(a.profileId)} is already on ${to.title}.`);
    const displaced = role === "oc" ? displacedOcs(to, a.profileId) : [];
    change(
      { kind: "move", assignmentId: a.id, profileId: a.profileId, fromId: from.id, eventId: to.id, role },
      `${nameOf(a.profileId)} moved to ${to.title} (${ROLE_LABEL[role]})${swapNote(displaced)}`,
      [moveAssignment, { assignment_id: a.id, event_id: to.id, role }],
      async () => {
        const back = await takeBack(a.profileId, to, to.id === from.id ? a.role : undefined, displaced);
        return back && to.id !== from.id ? [...back, [assign, { event_id: from.id, profile_id: a.profileId, role: a.role }]] : back;
      }
    );
  }

  function remove(a: BoardAssignment, from: BoardEvent) {
    setMoving(null);
    // The button that was pressed goes away with the person: stay on the event.
    document.getElementById(rowId(from.id))?.focus({ preventScroll: true });
    change({ kind: "remove", assignmentId: a.id, profileId: a.profileId, eventId: from.id }, `${nameOf(a.profileId)} removed from ${from.title}`, [unassign, { assignment_id: a.id }], async () => [
      [assign, { event_id: from.id, profile_id: a.profileId, role: a.role }],
    ]);
  }

  // ── Looking at a person, or for one ─────────────────────────────────────
  const picked = selected ? (byId.get(selected) ?? null) : null;
  const shown = dragging ? (byId.get(dragging.profileId) ?? null) : picked;
  const mineOf = (id: string) => byPerson.get(id) ?? [];
  const leavingId = dragging ? dragging.fromId : moving?.fromId;
  const standingOf = (ev: BoardEvent) => (shown ? standing(shown, ev, mineOf(shown.id).filter((o) => o.id !== leavingId)) : null);

  function closeSlot() {
    if (slot) document.getElementById(rowId(slot.eventId))?.focus({ preventScroll: true });
    setSlot(null);
    setSheet(false);
  }
  const pick = (id: string | null) => {
    setSelected(id);
    setMoving(null);
    setSlot(null);
    setSheet(false);
  };
  const openSlot = (s: Slot | null) => {
    if (!s) return closeSlot();
    setSelected(null);
    setMoving(null);
    setSlot(s);
    setSheet(true);
  };

  // Leaving with a change still waiting would lose it.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (waiting.current.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  // Escape takes one step back: the move, the slot, the person.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (moving) setMoving(null);
      else if (slot || sheet) closeSlot();
      else setSelected(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  });

  function onDragEnd(e: DragEndEvent) {
    const data = e.active.data.current as DragData | undefined;
    const target = e.over?.id ? String(e.over.id) : null;
    setDragging(null);
    if (!data || !target) return;
    const from = data.fromId ? events.find((x) => x.id === data.fromId) : undefined;
    if (target === "pool") {
      if (data.assignment && from) remove(data.assignment, from);
      return;
    }
    const [eventId, role] = target.split(":") as [string, Role];
    const ev = events.find((x) => x.id === eventId);
    if (!ev) return;
    if (data.assignment && from) move(data.assignment, from, ev, role);
    else if (ev.assignments.some((a) => a.profileId === data.profileId)) setError(`${nameOf(data.profileId)} is already on ${ev.title}.`);
    else add(data.profileId, ev, role);
  }

  // ── What to show ────────────────────────────────────────────────────────
  const clashing = (ev: BoardEvent) => !ev.past && ev.assignments.some((a) => clashesWith(ev, mineOf(a.profileId)).overlap.length > 0);
  const lists: Record<Filter, BoardEvent[]> = { all: events, open: events.filter((ev) => openSlots(ev).total > 0), clash: events.filter(clashing) };
  // A filter with nothing left shows everything again, except "Needs people": that is the good news.
  const active = filter === "clash" && !lists.clash.length ? "all" : filter;
  const free = people.filter((p) => !mineOf(p.id).length).length;

  const board: BoardState = {
    cycleId,
    people,
    others,
    events,
    byId,
    byPerson,
    editable,
    canMarkCrucial,
    confirmed,
    shown,
    picked,
    pick,
    moving,
    startMove: (assignment, from) => {
      setSelected(assignment.profileId);
      setSlot(null);
      setMoving({ assignment, fromId: from.id });
    },
    standingOf,
    slot,
    openSlot,
    add,
    move,
    remove,
    cancelChange: drop,
    setCrucial: (ev, non_crucial) => run(setNonCrucial, { event_id: ev.id, non_crucial }),
  };

  return (
    <BoardContext.Provider value={board}>
      <DndContext
        id="roster-board"
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={(e) => {
          setError(null);
          setDragging(e.active.data.current as DragData);
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <section aria-label="Roster" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
          <h2 className="sr-only">Roster</h2>
          <div className="mr-auto inline-flex max-w-full flex-wrap rounded-xl border border-gray-200 bg-white p-1 shadow-sm" role="group" aria-label="Show events">
            {(
              [
                ["all", "All", "bg-gray-100 text-gray-700"],
                ["open", "Needs people", "bg-amber-100 text-amber-900"],
                ["clash", "Double-booked", "bg-red-100 text-red-800"],
              ] as const
            )
              .filter(([key]) => key !== "clash" || lists.clash.length)
              .map(([key, label, tone]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active === key}
                  onClick={() => setFilter(key)}
                  className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold", active === key ? "bg-esn text-white" : "text-gray-600 hover:bg-gray-50")}
                >
                  {label}
                  <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active === key ? "bg-white/20" : lists[key].length ? tone : "bg-gray-100")}>{lists[key].length}</span>
                </button>
              ))}
          </div>
          {confirmed && (
            <span className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <Badge tone="green">{CYCLE_STATUS_LABELS.confirmed}</Badge>
              {waitingCount > 0 ? (
                <span className="font-semibold text-esn" data-testid="roster-waiting">
                  {waitingCount === 1 ? "1 change waits" : `${waitingCount} changes wait`} for Undo
                </span>
              ) : (
                editable && "Changes are announced to the OC"
              )}
            </span>
          )}
          {actions}
        </section>

        <div className="mb-4 space-y-2 empty:hidden">
          {error && <Alert tone="error">{error}</Alert>}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[15rem_minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)]">
          <PeoplePanel sheet={sheet} onClose={closeSlot} />

          <div className="@container min-w-0 [--roster-cols:3.25rem_minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1.45fr)_1.75rem]">
            <div className={cn("mb-2 rounded-xl border bg-white px-3 py-2.5 shadow-sm", picked ? "sticky top-2 z-20 border-esn shadow-md" : "border-gray-200")}>
              {picked ? <PickedBar /> : <p className="text-sm text-gray-600">{lists.open.length ? <Missing events={lists.open} /> : "Every event has its people."}</p>}
              <MonthStrip />
            </div>

            <div className="hidden grid-cols-(--roster-cols) gap-x-3 px-3 pb-1 text-xs font-semibold text-gray-500 @2xl:grid" aria-hidden="true">
              <span />
              <span>Event</span>
              <span>OC</span>
              <span>Helpers</span>
            </div>
            <ul className="space-y-1.5" data-testid="roster-board">
              {lists[active].map((ev) => (
                <EventRow key={ev.id} ev={ev} />
              ))}
            </ul>
            {!lists[active].length && (
              <p className="rounded-xl border border-dashed border-gray-300 py-10 text-center text-sm text-gray-600">{events.length ? "Every event has its people." : "No events in this month."}</p>
            )}
          </div>
        </div>

        {/* Phones: the people are a sheet, opened from here or from a free slot. */}
        {!sheet && !picked && (
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-20 inline-flex min-h-11 items-center gap-2 rounded-full bg-esn px-4 text-sm font-semibold text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 md:hidden"
          >
            <UsersRound className="h-4 w-4" aria-hidden="true" />
            Volunteers
            {free > 0 && <span className="rounded-full bg-white/20 px-1.5 text-xs tabular-nums">{free} free</span>}
          </button>
        )}

        <DragOverlay dropAnimation={null}>
          {dragging && <span className="inline-flex cursor-grabbing items-center rounded-full bg-esn px-3 py-1.5 text-sm font-semibold text-white shadow-lg">{nameOf(dragging.profileId)}</span>}
        </DragOverlay>
      </DndContext>
    </BoardContext.Provider>
  );
}

/** What the month still needs, in one line. */
function Missing({ events }: { events: BoardEvent[] }) {
  const sum = (role: Role) => events.reduce((n, ev) => n + openSlots(ev)[role], 0);
  const nobody = events.filter((ev) => openSlots(ev).nobody).length;
  const parts = [sum("oc") && `${sum("oc")} ${sum("oc") === 1 ? "OC" : "OCs"}`, sum("helper") && `${sum("helper")} ${sum("helper") === 1 ? "helper" : "helpers"}`].filter(Boolean);
  return (
    <>
      <strong className="font-semibold text-gray-900">Missing: {parts.join(" and ")}</strong>
      {nobody > 0 && <span className="text-red-700"> · {nobody === 1 ? "1 event has" : `${nobody} events have`} nobody</span>}
    </>
  );
}

/** The person whose month is shown: what the marks mean, with their counts. */
function PickedBar() {
  const { events, picked, moving, pick, byPerson, standingOf } = useBoard();
  if (!picked) return null;
  const mine = byPerson.get(picked.id) ?? [];
  const count = { on: 0, clash: 0, asked: 0, other: 0 };
  for (const ev of events) {
    const s = standingOf(ev);
    if (s) count[s]++;
  }
  const from = moving && events.find((e) => e.id === moving.fromId);
  const over = !!picked.maxEvents && mine.length > picked.maxEvents;
  return (
    <div data-testid="picking">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <p className="text-base font-bold text-gray-900" role="status">
            {from ? `Move ${picked.name}: where to?` : picked.name}
          </p>
          <p className={cn("text-sm", over ? "font-semibold text-amber-800" : "text-gray-600")}>
            {picked.maxEvents ? `can do ${picked.maxEvents} ${picked.maxEvents === 1 ? "event" : "events"}` : Object.keys(picked.wishes).length ? "" : "did not answer the form"}
            {picked.maxOc ? `${picked.maxEvents ? ", " : "can do "}${picked.maxOc} as OC` : ""}
            {over ? ` – is on ${mine.length}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => pick(null)} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-esn hover:bg-esn/10">
          <X className="h-4 w-4" aria-hidden="true" />
          Done
        </button>
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium text-gray-700">
        <li className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-esn text-white" aria-hidden="true">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          On {count.on}
        </li>
        {count.asked > 0 && (
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border border-dashed border-esn text-esn" aria-hidden="true">
              <Star className="h-2.5 w-2.5 fill-current" />
            </span>
            Asked for {count.asked}
          </li>
        )}
        {count.clash > 0 && (
          <li className="inline-flex items-center gap-1.5">
            <span className="roster-hatch inline-flex h-4 w-4 items-center justify-center rounded text-red-700" aria-hidden="true">
              <TriangleAlert className="h-2.5 w-2.5" />
            </span>
            Busy then {count.clash}
          </li>
        )}
      </ul>
      {picked.blacklisted && (
        <p className="mt-1.5 text-sm text-red-700" data-testid="blacklist-note">
          On the blacklist ({picked.blacklisted}): only as a helper, on events marked non-crucial.{" "}
          <Link href="/team/shared?tab=reliability" className="font-semibold underline">
            Reliability and blacklist
          </Link>
        </p>
      )}
    </div>
  );
}
