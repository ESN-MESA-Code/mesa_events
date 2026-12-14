"use client";

// "To": one person or team, by type-ahead (spec "Compose" 1) – the ARIA
// 1.2 combobox pattern: the input owns a listbox, arrow keys move the
// active option, Enter picks it, Escape closes the list (and only the list).
import { useId, useMemo, useRef, useState } from "react";
import { Users, X } from "lucide-react";
import type { SugarRecipients } from "@/lib/sugar/load";
import type { RecipientRef } from "@/lib/sugar/ui";
import { cn } from "@/lib/utils";

export interface RecipientOption {
  ref: RecipientRef;
  name: string;
  /** "Team" for teams. */
  hint?: string;
}

export function recipientOptions(r: SugarRecipients): RecipientOption[] {
  return [
    ...r.teams.map((t) => ({ ref: { kind: "team", id: t.team } as RecipientRef, name: t.label, hint: t.mine ? "Your team" : "Team" })),
    ...r.members.map((m) => ({ ref: { kind: "member", id: m.id } as RecipientRef, name: m.name })),
  ];
}

const key = (r: RecipientRef) => `${r.kind}:${r.id}`;

export function initials(name: string): string {
  return (
    name
      .split(/[\s.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

const AVATAR = ["#00AEEF", "#F47B20", "#7AC143", "#A9A6F5", "#EC008C"];
export function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length]!;
}

export function Avatar({ name, team, size = 24 }: { name: string; team?: boolean; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-[#1D1B3A]"
      style={{ width: size, height: size, background: team ? "#E8E4EE" : avatarColor(name), fontSize: Math.round(size * 0.42) }}
    >
      {team ? <Users style={{ width: size * 0.55, height: size * 0.55 }} /> : initials(name)}
    </span>
  );
}

export function RecipientCombobox({
  options,
  value,
  onChange,
  invalid,
}: {
  options: RecipientOption[];
  value: RecipientRef | null;
  onChange: (value: RecipientRef | null) => void;
  invalid?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const inputId = useId();
  const selected = value ? options.find((o) => key(o.ref) === key(value)) : undefined;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? options.filter((o) => o.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || o.name.toLowerCase().includes(q)) : options;
    return list.slice(0, 8);
  }, [options, query]);

  function pick(o: RecipientOption) {
    onChange(o.ref);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (open ? Math.min(a + 1, matches.length - 1) : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (open && matches[active]) {
        e.preventDefault();
        pick(matches[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        // Closes the list only – not the compose dialog around it.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    } else if (e.key === "Backspace" && !query && selected) {
      onChange(null);
    }
  }

  return (
    <div className="relative">
      <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#5E5A72]">
        To
      </label>
      <div className={cn("flex flex-wrap items-center gap-2 rounded-xl border bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-esn-accent", invalid ? "border-red-400" : "border-[#E2DDE8]")}>
        {selected && (
          <span className="flex items-center gap-1.5 rounded-full bg-[#E3F5FC] py-1 pl-1 pr-1.5 text-sm font-medium text-[#1D1B3A]" data-testid="recipient-chip">
            <Avatar name={selected.name} team={selected.ref.kind === "team"} />
            {selected.name}
            <button
              type="button"
              onClick={() => {
                onChange(null);
                inputRef.current?.focus();
              }}
              aria-label={`Remove ${selected.name}`}
              className="ml-0.5 rounded-full p-0.5 text-[#5E5A72] hover:bg-white hover:text-[#1D1B3A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        )}
        <input
          ref={inputRef}
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          placeholder={selected ? "Change person or team…" : "Person or team…"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
          className="min-w-[8rem] flex-1 bg-transparent py-1.5 text-[15px] text-[#1D1B3A] outline-none placeholder:text-[#6B6780]"
          data-testid="recipient-input"
        />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label="People and teams" className="absolute inset-x-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-xl">
          {matches.length === 0 && <li className="px-3 py-2.5 text-sm text-[#5E5A72]">Nobody found by that name.</li>}
          {matches.map((o, i) => (
            <li
              key={key(o.ref)}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-[#1D1B3A]", i === active && "bg-[#F6F3EE]")}
            >
              <Avatar name={o.name} team={o.ref.kind === "team"} size={28} />
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              {o.hint && <span className="text-xs text-[#5E5A72]">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
