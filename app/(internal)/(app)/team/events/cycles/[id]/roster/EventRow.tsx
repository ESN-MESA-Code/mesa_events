"use client";

import { useEffect, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Ban, Check, Clock, Ellipsis, Lightbulb, Plus, Star, TriangleAlert, Undo2, UserPlus, X } from "lucide-react";
import { Badge } from "@/components/ui";
import { eventDays, eventTimeRange, formatDate, formatShortDate } from "@/lib/dates";
import { EVENT_STATUS_LABELS, EVENT_STATUS_TONES } from "@/lib/labels";
import { blacklistAllows } from "@/lib/reliability";
import { clashesWith, displacedOcs, isOff, openSlots, type BoardAssignment, type BoardEvent, type Role } from "@/lib/rosterBoard";
import { cn } from "@/lib/utils";
import { RANK_LABELS } from "@/lib/volunteer";
import { ROLE_LABEL, rowId, useBoard, type DragData } from "./board";

/** One event: day, title, OC, helpers. Wide enough it is one line, else the roles go below the title. */
export function EventRow({ ev }: { ev: BoardEvent }) {
  const { cycleId, byId, byPerson, picked, slot, standingOf, confirmed } = useBoard();
  const need = openSlots(ev);
  const off = isOff(ev);
  const s = standingOf(ev);
  const searching = slot?.eventId === ev.id;
  // Who is double-booked here; with a person picked only them.
  const clashes = ev.past
    ? []
    : ev.assignments.filter((a) => !picked || a.profileId === picked.id).flatMap((a) => clashesWith(ev, byPerson.get(a.profileId) ?? []).overlap.map((o) => ({ key: `${a.id}:${o.id}`, name: byId.get(a.profileId)?.name ?? "?", other: o })));
  // For someone who is not on it: what keeps them from it.
  const mine = picked && s !== "on" ? clashesWith(ev, byPerson.get(picked.id) ?? []) : null;

  return (
    <li
      id={rowId(ev.id)}
      tabIndex={-1}
      aria-label={ev.title}
      data-testid={`roster-${ev.title}`}
      data-standing={s ?? undefined}
      data-open={need.total || undefined}
      className={cn(
        "relative grid scroll-mt-40 grid-cols-[3.25rem_minmax(0,1fr)_1.75rem] gap-x-3 gap-y-2 rounded-xl border px-3 py-2 transition-[background-color,box-shadow] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring @2xl:grid-cols-(--roster-cols) @2xl:items-start",
        !s && !searching && (off || ev.past ? "border-gray-200 bg-transparent" : "border-gray-200 bg-white shadow-sm"),
        !s && searching && "border-esn bg-white shadow-md ring-2 ring-esn",
        s === "on" && "border-esn bg-esn/[0.12] shadow-sm ring-2 ring-esn",
        s === "asked" && "border-dashed border-esn bg-white shadow-sm",
        s === "clash" && "border-red-300 bg-red-50/40",
        s === "other" && "border-transparent bg-gray-100/70"
      )}
    >
      <DayLeaf ev={ev} />

      <div className="min-w-0 pt-0.5">
        <a href={`/events/${ev.id}?from=cycle:${cycleId}`} className={cn("block w-fit max-w-full break-words text-sm font-semibold leading-snug hover:text-esn hover:underline", s === "other" || off || ev.past ? "text-gray-600" : "text-gray-900")}>
          {ev.title}
        </a>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-gray-500">
          {eventTimeRange(ev.startsAt, ev.endsAt)}
          {off && <Badge tone={EVENT_STATUS_TONES[ev.status]}>{EVENT_STATUS_LABELS[ev.status]}</Badge>}
          {!off && ev.past && <span>Over</span>}
          {ev.nonCrucial && <Badge>Non-crucial</Badge>}
          {need.nobody && !confirmed && <span className="font-semibold text-red-700">Dropped if nobody is found</span>}
        </p>
      </div>

      <RoleCell ev={ev} role="oc" />
      <RoleCell ev={ev} role="helper" />
      <RowMenu ev={ev} />

      {(clashes.length > 0 || (mine && mine.overlap.length + mine.sameDay.length > 0)) && (
        <ul className="col-start-2 col-end-4 space-y-0.5 text-xs font-medium @2xl:col-end-6">
          {clashes.map((c) => (
            <li key={c.key} className="flex items-start gap-1.5 text-red-700">
              <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {c.name} is also on {c.other.title} ({when(c.other)})
              </span>
            </li>
          ))}
          {mine?.overlap.map((o) => (
            <li key={o.id} className="flex items-start gap-1.5 text-red-700">
              <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              On {o.title} then
            </li>
          ))}
          {mine?.sameDay.map((o) => (
            <li key={o.id} className="flex items-start gap-1.5 text-amber-800">
              <Clock className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Same day as {o.title} ({eventTimeRange(o.startsAt, o.endsAt)})
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** "Sat 13 Mar, 11:00–15:00"; across days the range names them itself. */
const when = (ev: BoardEvent) => (eventDays(ev.startsAt, ev.endsAt) > 1 ? eventTimeRange(ev.startsAt, ev.endsAt) : `${formatShortDate(ev.startsAt)}, ${eventTimeRange(ev.startsAt, ev.endsAt)}`);

/** The day, and with a person shown how they stand to the event: filled with a tick, dashed with a star, hatched with a warning. */
function DayLeaf({ ev }: { ev: BoardEvent }) {
  const { standingOf, shown } = useBoard();
  const s = standingOf(ev);
  const need = openSlots(ev);
  const [weekday, day] = formatShortDate(ev.startsAt).split(" ");
  const last = ev.endsAt && eventDays(ev.startsAt, ev.endsAt) > 1 ? formatShortDate(ev.endsAt).split(" ")[1] : null;
  const label = s && shown ? { on: `${shown.name} is on it`, asked: `${shown.name} asked for it`, clash: `${shown.name} is busy then`, other: `${shown.name} did not ask for it` }[s] : null;
  return (
    <div
      className={cn(
        "relative flex min-h-11 flex-col items-center justify-center self-start rounded-lg border py-1 leading-tight",
        !s && (need.nobody ? "border-red-300 bg-red-50 text-red-800" : need.total ? "border-amber-300 bg-amber-50 text-amber-900" : "border-transparent bg-esn/5 text-esn-dark"),
        s === "on" && "border-esn bg-esn text-white",
        s === "asked" && "border-dashed border-esn bg-white text-esn",
        s === "clash" && "roster-hatch border-red-300 text-red-800",
        s === "other" && "border-transparent bg-transparent text-gray-500"
      )}
    >
      <span className="sr-only">{formatDate(ev.startsAt)}</span>
      <span className="text-[11px] font-semibold" aria-hidden="true">
        {weekday}
      </span>
      <span className={cn("font-bold tabular-nums", last ? "text-sm" : "text-lg leading-none")} aria-hidden="true">
        {last ? `${day}–${last}` : day}
      </span>
      {s && s !== "other" && (
        <span
          aria-hidden="true"
          className={cn("absolute -left-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full ring-2 ring-white", s === "on" ? "bg-esn text-white" : s === "asked" ? "bg-white text-esn ring-esn/40" : "bg-red-700 text-white")}
        >
          {s === "on" ? <Check className="h-4 w-4" strokeWidth={3} /> : s === "asked" ? <Star className="h-3.5 w-3.5 fill-current" /> : <TriangleAlert className="h-3.5 w-3.5" />}
        </span>
      )}
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}

/** Who has the role, and the way to add someone: what is missing in amber, or the picked person. */
function RoleCell({ ev, role }: { ev: BoardEvent; role: Role }) {
  const { editable, picked, slot, openSlot, confirmed, standingOf } = useBoard();
  const { setNodeRef, isOver } = useDroppable({ id: `${ev.id}:${role}`, disabled: !editable });
  const mine = ev.assignments.filter((a) => a.role === role);
  const leaving = (ev.leaving ?? []).filter((a) => a.role === role);
  const open = openSlots(ev)[role];
  const word = role === "oc" ? "OC" : "helper";
  const searching = slot?.eventId === ev.id && slot.role === role;
  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={`${ev.title} ${role === "oc" ? "OC" : "helpers"}`}
      className={cn("relative col-span-3 flex min-h-8 flex-wrap items-center gap-1 rounded-lg pl-16 @2xl:col-span-1 @2xl:pl-0", isOver && "bg-esn/15 outline-2 outline-esn")}
    >
      {(mine.length > 0 || open > 0) && (
        <span className="absolute left-0 top-2 w-13 text-center text-xs font-semibold text-gray-500 max-md:top-2.5 @2xl:hidden" aria-hidden="true">
          {role === "oc" ? "OC" : "Helpers"}
        </span>
      )}
      {mine.map((a) => (
        <PersonChip key={a.id} a={a} ev={ev} />
      ))}
      {confirmed && leaving.map((a) => <LeavingChip key={a.id} a={a} ev={ev} />)}
      {picked && editable && standingOf(ev) !== "on" ? (
        <TakeButton ev={ev} role={role} open={open} />
      ) : open > 0 ? (
        <button
          type="button"
          onClick={() => openSlot(searching ? null : { eventId: ev.id, role })}
          aria-expanded={searching}
          aria-label={`${editable ? "Find" : "Who asked to be"} ${role === "oc" ? "an OC" : "a helper"} for ${ev.title}: ${open} missing`}
          className={cn(
            "inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-[13px] font-semibold max-md:min-h-9",
            searching ? "border-esn bg-esn text-white" : "border-dashed border-amber-500 bg-amber-50 text-amber-900 hover:border-solid hover:bg-amber-100"
          )}
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          {open} {word}
          {open > 1 ? "s" : ""} missing
        </button>
      ) : null}
    </div>
  );
}

/** Puts the picked person on the event. Strong where they asked, quiet where they did not, marked where something speaks against it. */
function TakeButton({ ev, role, open }: { ev: BoardEvent; role: Role; open: number }) {
  const { picked, moving, events, byId, standingOf, add, move, setCrucial, canMarkCrucial } = useBoard();
  if (!picked) return null;
  const s = standingOf(ev);
  if (picked.blacklisted && !blacklistAllows(role, ev.nonCrucial)) {
    // The bar on top says why; the way to change it only where it helps.
    if (role === "oc" || !canMarkCrucial || (!open && !picked.wishes[ev.id])) return null;
    return (
      <button type="button" onClick={() => setCrucial(ev, true)} aria-label={`Mark ${ev.title} non-crucial`} className="inline-flex min-h-7 items-center gap-1 rounded-full px-2 text-left text-[13px] font-semibold text-esn hover:bg-esn/10 max-md:min-h-9">
        <Ban className="h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
        Mark non-crucial
      </button>
    );
  }
  const rank = picked.wishes[ev.id]?.[role];
  const from = moving && events.find((e) => e.id === moving.fromId);
  const swaps = role === "oc" ? displacedOcs(ev, picked.id).map((a) => byId.get(a.profileId)?.name) : [];
  // Not asked for and not missing: the row stays quiet, its menu has it.
  if (!rank && !open && !moving) return null;
  const verb = swaps.length ? "Swap in" : from ? "Move here" : "Add";
  return (
    <button
      type="button"
      onClick={() => (from ? move(moving.assignment, from, ev, role) : add(picked.id, ev, role))}
      aria-label={`${from ? "Move" : "Add"} ${picked.name} ${from ? "here " : ""}as ${ROLE_LABEL[role]}: ${ev.title}${rank ? ` (${RANK_LABELS[rank]})` : ""}`}
      title={swaps.length ? `${swaps.join(" and ")} becomes a helper` : undefined}
      className={cn(
        "inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-left text-[13px] font-semibold max-md:min-h-9",
        s === "clash"
          ? "border-red-300 bg-white text-red-800 hover:bg-red-50"
          : rank
            ? open > 0
              ? "border-esn bg-esn text-white hover:bg-esn-dark"
              : "border-esn bg-white text-esn hover:bg-esn/10"
            : open > 0
              ? "border-dashed border-amber-500 bg-amber-50 text-amber-900 hover:border-solid hover:bg-amber-100"
              : "border-gray-300 bg-white text-gray-700 hover:border-esn hover:text-esn"
      )}
    >
      <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {verb}
      {rank ? <span className="font-medium">· {RANK_LABELS[rank]}</span> : open > 0 && !swaps.length ? <span className="font-medium">· {open} missing</span> : null}
    </button>
  );
}

/** Someone on the event. A click shows their month; the cross takes them off. */
function PersonChip({ a, ev }: { a: BoardAssignment; ev: BoardEvent }) {
  const { byId, byPerson, editable, confirmed, shown, picked, moving, standingOf, pick, startMove, move, remove, cancelChange } = useBoard();
  const person = byId.get(a.profileId);
  const settled = !a.pending;
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `a:${a.id}`, data: { profileId: a.profileId, assignment: a, fromId: ev.id } satisfies DragData, disabled: !editable || !settled });
  if (!person) return null;
  const me = shown?.id === person.id;
  const quiet = !!shown && !me && standingOf(ev) === "other";
  const badRole = !!person.blacklisted && !blacklistAllows(a.role, ev.nonCrucial);
  const clash = !ev.past && clashesWith(ev, byPerson.get(person.id) ?? []).overlap.length > 0;
  const other: Role = a.role === "oc" ? "helper" : "oc";
  const from = moving?.assignment.id === a.id;
  const round = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full max-md:h-8 max-md:w-8";
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1">
      <span
        ref={setNodeRef}
        {...listeners}
        className={cn(
          "inline-flex max-w-full touch-pan-y items-center rounded-full border text-[13px] font-medium max-md:min-h-9",
          me ? "border-esn bg-esn text-white" : clash || badRole ? "border-red-300 bg-red-50 text-red-800" : quiet ? "border-gray-200 bg-transparent text-gray-600" : "border-gray-300 bg-white text-gray-900",
          a.pending && "border-dashed",
          editable && settled && "cursor-grab active:cursor-grabbing",
          isDragging && "opacity-40"
        )}
      >
        <button
          type="button"
          aria-pressed={picked?.id === person.id}
          title={clash ? `${person.name} is on another event at this time` : person.blacklisted ? `On the blacklist: ${person.blacklisted}` : `Show ${person.name}'s month`}
          onClick={() => pick(picked?.id === person.id ? null : person.id)}
          className={cn("inline-flex min-h-6 min-w-0 items-center gap-1 rounded-full py-0.5 pl-2.5 text-left leading-tight", editable ? "pr-0.5" : "pr-2.5")}
        >
          {me && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />}
          {a.pending && confirmed && <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span className="min-w-0 break-words">{person.name}</span>
          {a.source === "proposer" && (
            <span title="Brought the idea" className={me ? undefined : "text-fuchsia-700"}>
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">brought the idea</span>
            </span>
          )}
          {clash && (
            <>
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">double-booked</span>
            </>
          )}
          {person.blacklisted && (
            <span data-testid="blacklisted">
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Blacklisted</span>
            </span>
          )}
        </button>
        {editable && (settled || confirmed) && (
          <button
            type="button"
            onClick={() => (a.pending ? cancelChange(a.pending) : remove(a, ev))}
            aria-label={a.pending ? `Undo: ${person.name} on ${ev.title}` : `Remove ${person.name} from ${ev.title}`}
            title={a.pending ? "Undo" : "Remove from this event"}
            className={cn(round, me ? "text-white hover:bg-white/20" : "text-gray-400 hover:bg-red-50 hover:text-red-700")}
          >
            {a.pending ? <Undo2 className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          </button>
        )}
      </span>
      {editable && settled && picked?.id === person.id && (
        <span className="inline-flex flex-wrap gap-1">
          <button type="button" onClick={() => startMove(a, ev)} aria-pressed={from} aria-label={`Move ${person.name} from ${ev.title}`} className={cn("min-h-7 rounded-full px-2 text-[13px] font-semibold max-md:min-h-9", from ? "bg-esn/15 text-esn-dark" : "text-esn hover:bg-esn/10")}>
            {from ? "Moving…" : "Move"}
          </button>
          {!(person.blacklisted && !blacklistAllows(other, ev.nonCrucial)) && (
            <button type="button" onClick={() => move(a, ev, ev, other)} aria-label={`Make ${person.name} ${ROLE_LABEL[other]} of ${ev.title}`} className="min-h-7 rounded-full px-2 text-[13px] font-semibold text-esn hover:bg-esn/10 max-md:min-h-9">
              Make {ROLE_LABEL[other] === "OC" ? "OC" : "helper"}
            </button>
          )}
        </span>
      )}
    </span>
  );
}

/** Taken off a confirmed roster, but not saved yet. */
function LeavingChip({ a, ev }: { a: BoardAssignment; ev: BoardEvent }) {
  const { byId, cancelChange } = useBoard();
  const name = byId.get(a.profileId)?.name ?? "?";
  return (
    <span className="inline-flex max-w-full items-center rounded-full border border-dashed border-gray-300 pl-2.5 text-[13px] text-gray-500">
      <s className="min-w-0 break-words leading-tight">{name}</s>
      <button type="button" onClick={() => cancelChange(a.pending!)} aria-label={`Undo: keep ${name} on ${ev.title}`} title="Undo" className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-esn hover:bg-esn/10 max-md:h-8 max-md:w-8">
        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

/** What is rarely needed: one more than the event asks for, and the non-crucial mark. */
function RowMenu({ ev }: { ev: BoardEvent }) {
  const { canMarkCrucial, setCrucial, openSlot, editable, picked, moving, add, byId, standingOf } = useBoard();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      ref.current?.querySelector("button")?.focus();
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const roles: Role[] = ["oc", "helper"];
  const items: Array<{ label: string; note?: string; act: () => void }> = [];
  if (editable && picked && !moving && standingOf(ev) !== "on") {
    for (const role of roles) {
      if (picked.blacklisted && !blacklistAllows(role, ev.nonCrucial)) continue;
      const swaps = role === "oc" ? displacedOcs(ev, picked.id).map((a) => byId.get(a.profileId)?.name) : [];
      items.push({ label: `Add ${picked.name} as ${ROLE_LABEL[role] === "OC" ? "OC" : "helper"}`, note: swaps.length ? `${swaps.join(" and ")} becomes a helper` : undefined, act: () => add(picked.id, ev, role) });
    }
  } else if (editable && !picked) {
    for (const role of roles) items.push({ label: `Add ${role === "oc" ? "an OC" : "a helper"}`, act: () => openSlot({ eventId: ev.id, role }) });
  }
  if (!editable) items.push({ label: "Who asked for it", act: () => openSlot({ eventId: ev.id, role: "helper" }) });
  if (!items.length && !canMarkCrucial) return null;
  return (
    <div ref={ref} className="relative col-start-3 row-start-1 justify-self-end @2xl:col-start-5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`More for ${ev.title}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700">
        <Ellipsis className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-64 space-y-1 rounded-lg border border-gray-200 bg-white p-1.5 text-sm shadow-xl">
          {items.map((i) => (
            <button
              key={i.label}
              type="button"
              className="block w-full rounded-md px-2.5 py-2 text-left text-gray-800 hover:bg-gray-50"
              onClick={() => {
                setOpen(false);
                i.act();
              }}
            >
              {i.label}
              {i.note && <span className="block text-xs text-gray-500">{i.note}</span>}
            </button>
          ))}
          {canMarkCrucial && (
            <label className="flex cursor-pointer items-start gap-2 rounded-md px-2.5 py-2 text-gray-800 hover:bg-gray-50">
              <input type="checkbox" className="mt-0.5 accent-esn" checked={ev.nonCrucial} onChange={(e) => setCrucial(ev, e.target.checked)} data-testid={`non-crucial-${ev.title}`} />
              <span>
                Non-crucial
                <span className="block text-xs text-gray-500">It also runs if a helper stays away: people on the blacklist may help.</span>
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
