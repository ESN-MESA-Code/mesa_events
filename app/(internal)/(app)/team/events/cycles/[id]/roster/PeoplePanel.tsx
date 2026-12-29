"use client";

import { useEffect, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Ban, Check, Clock, Plus, Search, TriangleAlert, X } from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import { searchFold } from "@/lib/description/search";
import { HEAVY_LOAD } from "@/lib/rosterLoad";
import { candidates, clashesWith, openSlots, type BoardEvent, type BoardPerson, type Candidate, type CandidateGroup, type Role } from "@/lib/rosterBoard";
import { cn } from "@/lib/utils";
import { RANK_LABELS } from "@/lib/volunteer";
import { ROLE_LABEL, useBoard, type DragData } from "./board";

/** At most this many members who did not answer the form are listed for a search. */
const MAX_OTHERS = 20;

/** Beside the events, on phones a sheet: everybody, or while a slot is open who could take it. */
export function PeoplePanel({ sheet, onClose }: { sheet: boolean; onClose: () => void }) {
  const { slot, events, editable } = useBoard();
  const { setNodeRef, isOver } = useDroppable({ id: "pool", disabled: !editable });
  const ref = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const slotKey = slot ? `${slot.eventId}:${slot.role}` : null;
  // Another slot is another question.
  const [seen, setSeen] = useState(slotKey);
  if (seen !== slotKey) {
    setSeen(slotKey);
    setQuery("");
  }
  // The answer to a click on a slot is here: go on from here with the keyboard.
  const list = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (slotKey) list.current?.scrollTo(0, 0);
    if (slotKey || sheet) ref.current?.focus({ preventScroll: true });
  }, [slotKey, sheet]);
  const ev = slot && events.find((e) => e.id === slot.eventId);
  const words = searchFold(query, true).split(" ").filter(Boolean);
  const matches = (p: BoardPerson) => !words.length || words.every((w) => searchFold(p.name, true).includes(w));

  return (
    <>
      {sheet && <div className="fixed inset-0 z-40 bg-gray-900/40 md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        ref={ref}
        tabIndex={-1}
        aria-label={ev && slot ? `${ROLE_LABEL[slot.role]} for ${ev.title}` : "Volunteers"}
        className={cn(
          "flex min-h-0 flex-col rounded-2xl border bg-white shadow-sm focus:outline-none md:sticky md:top-2 md:h-fit md:max-h-[calc(100vh-5.5rem)] lg:max-h-[calc(100vh-1rem)]",
          "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:max-h-[85dvh] max-md:rounded-b-none max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-2xl",
          !sheet && "max-md:hidden",
          ev ? "border-esn md:ring-2 md:ring-esn" : "border-gray-200",
          isOver && "bg-esn/5 ring-2 ring-esn"
        )}
        data-testid={ev ? "add-picker" : "pool"}
      >
        <div className="space-y-2 border-b border-gray-200 p-3">{ev && slot ? <SlotHeader ev={ev} role={slot.role} onClose={onClose} /> : <PoolHeader onClose={onClose} />}<SearchField value={query} onChange={setQuery} /></div>
        <div
          ref={(el) => {
            list.current = el;
            setNodeRef(el);
          }}
          className="min-h-24 flex-1 overflow-y-auto overscroll-contain p-1.5" onKeyDown={arrows}>
          {ev && slot ? <SlotList ev={ev} role={slot.role} matches={matches} searching={words.length > 0} /> : <Pool matches={matches} searching={words.length > 0} />}
        </div>
      </aside>
    </>
  );
}

/** Up and down go through the people. Only one of them is a tab stop (`tab`), so that Tab leaves the list for the events. */
function arrows(e: React.KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-person]:not(:disabled)")];
  const next = all[all.indexOf(document.activeElement as HTMLButtonElement) + step];
  if (!next) return;
  e.preventDefault();
  next.focus();
}

function CloseButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label="Close" className={cn("-mr-1 -mt-1 shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800", className)}>
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

function PoolHeader({ onClose }: { onClose: () => void }) {
  const { people } = useBoard();
  return (
    <div className="flex items-start">
      <h3 className="mr-auto text-base font-bold text-gray-900">
        Volunteers <span className="font-medium tabular-nums text-gray-500">{people.length}</span>
      </h3>
      <CloseButton onClick={onClose} className="md:hidden" />
    </div>
  );
}

function SlotHeader({ ev, role, onClose }: { ev: BoardEvent; role: Role; onClose: () => void }) {
  const { openSlot } = useBoard();
  const need = openSlots(ev);
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <div className="mr-auto min-w-0">
          <h3 className="break-words text-sm font-bold leading-snug text-gray-900">{ev.title}</h3>
          <p className="text-xs text-gray-500">{formatShortDate(ev.startsAt)}</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="grid grid-cols-2 rounded-lg bg-gray-100 p-0.5" role="group" aria-label="Role">
        {(["oc", "helper"] as const).map((r) => (
          <button key={r} type="button" aria-pressed={r === role} onClick={() => openSlot({ eventId: ev.id, role: r })} className={cn("rounded-md px-2 py-1 text-[13px] font-semibold", r === role ? "bg-white text-esn shadow-sm" : "text-gray-600 hover:text-gray-900")}>
            {ROLE_LABEL[r]}
            {need[r] > 0 && <span className="text-amber-800"> · {need[r]} missing</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { others } = useBoard();
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
      <input
        type="search"
        aria-label="Filter volunteers"
        placeholder={others.length ? "Find any member" : "Find a volunteer"}
        className="w-full rounded-lg border border-gray-300 py-1.5 pl-8 pr-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function GroupTitle({ children, amber, testId }: { children: React.ReactNode; amber?: boolean; testId?: string }) {
  return (
    <h4 className={cn("px-2 pb-1 pt-2 text-xs font-semibold", amber ? "text-amber-800" : "text-gray-500")} data-testid={testId}>
      {children}
    </h4>
  );
}

// ── Everybody ───────────────────────────────────────────────────────────────

/** Those without an event first: they fill the gaps (review 2026-11-03 #15). */
function Pool({ matches, searching }: { matches: (p: BoardPerson) => boolean; searching: boolean }) {
  const { people, others, byPerson, picked } = useBoard();
  const has = (p: BoardPerson) => (byPerson.get(p.id)?.length ?? 0) > 0;
  const free = people.filter((p) => !has(p) && matches(p));
  const busy = people.filter((p) => has(p) && matches(p));
  // Members who did not answer the form: only once someone searches, else the list is the whole section.
  const rest = searching ? others.filter(matches).slice(0, MAX_OTHERS) : [];
  const listed = [...free, ...busy, ...rest];
  const tab = (listed.find((p) => p.id === picked?.id) ?? listed[0])?.id;
  return (
    <>
      {free.length > 0 && (
        <GroupTitle amber testId="pool-free">
          No event yet ({free.length})
        </GroupTitle>
      )}
      <ul>
        {free.map((p) => (
          <PoolRow key={p.id} p={p} tab={tab === p.id} />
        ))}
      </ul>
      {busy.length > 0 && <GroupTitle>On the roster ({busy.length})</GroupTitle>}
      <ul>
        {busy.map((p) => (
          <PoolRow key={p.id} p={p} tab={tab === p.id} />
        ))}
      </ul>
      {rest.length > 0 && <GroupTitle>Did not answer the form</GroupTitle>}
      <ul data-testid="pool-others">
        {rest.map((p) => (
          <PoolRow key={p.id} p={p} tab={tab === p.id} />
        ))}
      </ul>
      {!free.length && !busy.length && !rest.length && <p className="px-2 py-6 text-center text-sm text-gray-500">{people.length ? "Nobody matches." : "Nobody answered the form."}</p>}
    </>
  );
}

function PoolRow({ p, tab }: { p: BoardPerson; tab: boolean }) {
  const { byPerson, picked, pick, editable } = useBoard();
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `person:${p.id}`, data: { profileId: p.id } satisfies DragData, disabled: !editable });
  const ref = useRef<HTMLLIElement>(null);
  const mine = byPerson.get(p.id) ?? [];
  const on = picked?.id === p.id;
  const over = (!!p.maxEvents && mine.length > p.maxEvents) || mine.length >= HEAVY_LOAD;
  const clash = mine.some((ev) => !ev.past && clashesWith(ev, mine).overlap.length > 0);
  // Picked on an event's row: show where they are in the list.
  useEffect(() => {
    if (!on || !ref.current?.offsetParent) return;
    const list = ref.current.closest<HTMLElement>(".overflow-y-auto");
    if (!list) return;
    const a = ref.current.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    if (a.top < b.top || a.bottom > b.bottom) list.scrollTop += a.top - b.top - b.height / 2;
  }, [on]);
  return (
    <li ref={ref}>
      <div ref={setNodeRef} {...listeners} className={cn("touch-pan-y", editable && "cursor-grab active:cursor-grabbing", isDragging && "opacity-40")}>
        <button
          type="button"
          data-person
          tabIndex={tab ? 0 : -1}
          aria-pressed={on}
          onClick={() => pick(on ? null : p.id)}
          className={cn(
            "flex min-h-8 w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 max-md:min-h-11",
            on ? "bg-esn text-white" : "text-gray-900 hover:bg-gray-100"
          )}
        >
          <span className="min-w-0 flex-1 break-words leading-tight">{p.name}</span>
          {p.blacklisted && (
            <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-semibold", on ? "text-white" : "text-red-700")} title={p.blacklisted} data-testid="blacklisted">
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Blacklisted
            </span>
          )}
          {clash && (
            <span title="On two events at the same time" className={on ? "text-white" : "text-red-700"}>
              <TriangleAlert className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">double-booked</span>
            </span>
          )}
          {!p.blacklisted && <Load count={mine.length} max={p.maxEvents} over={over} on={on} />}
        </button>
      </div>
    </li>
  );
}

/** "1 / 2": on one event, can do two. */
function Load({ count, max, over, on }: { count: number; max?: number | null; over: boolean; on?: boolean }) {
  const text = `On ${count}${max ? `, can do ${max}` : ""}`;
  return (
    <span title={text} className={cn("shrink-0 rounded-full px-1.5 text-xs font-semibold tabular-nums leading-5", on ? "bg-white/20" : over ? "bg-amber-100 text-amber-900" : "text-gray-500")}>
      <span aria-hidden="true">{max ? `${count}/${max}` : count}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}

// ── Who could take a slot ───────────────────────────────────────────────────

const GROUPS: CandidateGroup[] = ["asked", "otherRole", "notAsked", "unavailable"];

function SlotList({ ev, role, matches, searching }: { ev: BoardEvent; role: Role; matches: (p: BoardPerson) => boolean; searching: boolean }) {
  const { people, others, byPerson } = useBoard();
  const list = candidates(ev, role, people, byPerson).filter((c) => matches(c.person));
  const rest = searching ? candidates(ev, role, others.filter(matches).slice(0, MAX_OTHERS), byPerson) : [];
  const tab = [...list, ...rest].find((c) => !c.refused)?.person.id;
  const title: Record<CandidateGroup, string> = {
    asked: `Asked to ${role === "oc" ? "be OC" : "help"}`,
    otherRole: `Asked to ${role === "oc" ? "help" : "be OC"}`,
    notAsked: "Did not ask",
    unavailable: "Busy or at their limit",
  };
  return (
    <>
      {!searching && <OnItNow ev={ev} role={role} />}
      {!searching && !list.some((c) => c.group === "asked") && <p className="px-2 py-2 text-sm text-gray-600">Nobody free asked {role === "oc" ? "to be OC" : "to help"}.</p>}
      {GROUPS.map((g) => {
        const mine = list.filter((c) => c.group === g);
        if (!mine.length) return null;
        return (
          <section key={g}>
            <GroupTitle>
              {title[g]} ({mine.length})
            </GroupTitle>
            <ul>
              {mine.map((c) => (
                <CandidateRow key={c.person.id} c={c} ev={ev} role={role} tab={tab === c.person.id} />
              ))}
            </ul>
          </section>
        );
      })}
      {rest.length > 0 && <GroupTitle>Did not answer the form</GroupTitle>}
      <ul data-testid="pool-others">
        {rest.map((c) => (
          <CandidateRow key={c.person.id} c={c} ev={ev} role={role} tab={tab === c.person.id} />
        ))}
      </ul>
      {searching && !list.length && !rest.length && <p className="px-2 py-6 text-center text-sm text-gray-500">Nobody matches.</p>}
    </>
  );
}

/** Who has the role already, and how they came to it. */
function OnItNow({ ev, role }: { ev: BoardEvent; role: Role }) {
  const { byId } = useBoard();
  const mine = ev.assignments.filter((a) => a.role === role);
  if (!mine.length) return null;
  return (
    <section>
      <GroupTitle>On it now</GroupTitle>
      <ul>
        {mine.map((a) => {
          const p = byId.get(a.profileId);
          const rank = p?.wishes[ev.id]?.[role];
          const how = rank ? RANK_LABELS[rank] : a.source === "proposer" ? "Brought the idea" : a.source === "manual" ? "Added by the Events team" : p?.wishes[ev.id] ? `Asked as ${role === "oc" ? "helper" : "OC"}` : "Did not ask";
          return (
            <li key={a.id} className="flex items-start gap-2 px-2 py-1 text-sm">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-esn" strokeWidth={3} aria-hidden="true" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="break-words font-medium text-gray-900">{p?.name}</span>
                <span className="block text-xs text-gray-500">{how}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CandidateRow({ c, ev, role, tab }: { c: Candidate; ev: BoardEvent; role: Role; tab: boolean }) {
  const { add, editable } = useBoard();
  const p = c.person;
  const against =
    c.problem?.kind === "blacklist"
      ? "Blacklisted"
      : c.problem?.kind === "overlap"
        ? `On ${c.problem.events.map((e) => e.title).join(", ")} then`
        : c.problem?.kind === "limit"
          ? `At their limit of ${c.problem.max}${c.problem.oc ? " as OC" : ""}`
          : null;
  // The number beside the name says it already; as OC it does not.
  const shown = c.problem?.kind === "limit" && !c.problem.oc ? null : against;
  const Icon = c.problem?.kind === "blacklist" ? Ban : TriangleAlert;
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium leading-tight text-gray-900">{p.name}</span>
        {(c.rank || shown || c.sameDay.length > 0) && (
          <span className="mt-0.5 block space-y-0.5 text-xs">
            {c.rank && <span className="block text-gray-600">{RANK_LABELS[c.rank]}</span>}
            {shown && (
              <span className={cn("flex items-start gap-1 font-medium", c.problem?.kind === "limit" ? "text-amber-800" : "text-red-700")}>
                <Icon className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
                {shown}
              </span>
            )}
            {c.sameDay.length > 0 && (
              <span className="flex items-start gap-1 font-medium text-amber-800">
                <Clock className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
                Same day: {c.sameDay.map((e) => e.title).join(", ")}
              </span>
            )}
          </span>
        )}
      </span>
      <Load count={c.count} max={p.maxEvents} over={c.problem?.kind === "limit" || c.count >= HEAVY_LOAD} />
    </>
  );
  if (!editable) return <li className="flex items-start gap-2 px-2 py-1.5">{body}</li>;
  return (
    <li>
      <button
        type="button"
        data-person
        tabIndex={tab ? 0 : -1}
        disabled={c.refused}
        aria-label={`Add ${p.name} as ${ROLE_LABEL[role]}${c.rank ? `, ${RANK_LABELS[c.rank]}` : ""}${against ? `, ${against}` : ""}`}
        title={c.refused ? "Only as a helper, on events marked non-crucial" : undefined}
        onClick={() => add(p.id, ev, role)}
        className="group flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-esn/10 focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:hover:bg-transparent max-md:min-h-11"
      >
        {body}
        <Plus className={cn("mt-0.5 h-4 w-4 shrink-0", c.refused ? "invisible" : "text-esn")} aria-hidden="true" />
      </button>
    </li>
  );
}
