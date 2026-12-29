"use client";

// Category badge and the category / series pickers of the idea, schedule and
// event forms (round 2026-11-01).
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Badge, Select } from "@/components/ui";
import { categoryLabel, similarSeries, sortedCategories, type Category, type Format } from "@/lib/formats";
import { searchFold } from "@/lib/description/search";
import { cn } from "@/lib/utils";

export function CategoryBadge({ category }: { category: Pick<Category, "emoji" | "name"> | null | undefined }) {
  if (!category) return null;
  return <Badge tone="purple">{categoryLabel(category)}</Badge>;
}

/** The categories to pick from: the active ones, plus the current one if it is hidden. */
export function CategorySelect({ categories, value, onChange, id, empty = "No category yet", first = [], ...rest }: { categories: Category[]; value: string; onChange: (id: string) => void; id?: string; empty?: string; /** Choices before the categories. */ first?: Array<{ id: string; label: string }> } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange">) {
  const choices = sortedCategories(categories, true).filter((c) => c.active || c.id === value);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">{empty}</option>
      {first.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
      {choices.map((c) => (
        <option key={c.id} value={c.id}>
          {categoryLabel(c)}
        </option>
      ))}
    </Select>
  );
}

type Row = { id: string; label: string; emoji: string; detail: string; group: string; plain?: boolean };

/**
 * The series picker, for lists of a hundred and more (2026-12-29): what looks like `like` (the event's title) comes first,
 * the rest stands under its category. Typing searches name, category and place, accents and umlauts folded ("munchen" and
 * "muenchen" find "München"), names that begin with the words first. The rows of `first` stay on top until somebody types.
 */
export function FormatSelect({
  formats,
  categories,
  value,
  onChange,
  id,
  empty = "New – it starts its own series",
  first,
  like = "",
  detail,
  className,
  disabled,
  clearable = true,
  "aria-label": ariaLabel,
}: {
  formats: Format[];
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
  id?: string;
  /** The row for "no earlier series"; null: there has to be one. */
  empty?: string | null;
  /** More rows of this kind, by their own ids. */
  first?: { id: string; label: string }[];
  /** A title or name: the series that look like it are suggested. */
  like?: string;
  /** What tells two apart besides the category, e.g. "ran 3 times". */
  detail?: (f: Format) => string;
  className?: string;
  disabled?: boolean;
  /** False where the value follows from something else, e.g. the title. */
  clearable?: boolean;
  "aria-label"?: string;
}) {
  const categoryOf = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const choices = useMemo(
    () =>
      formats
        .filter((f) => f.active || f.id === value)
        .map((f) => {
          const c = f.category_id ? categoryOf.get(f.category_id) : undefined;
          const text = `${f.name} ${c?.name ?? ""} ${f.location ?? ""}`;
          // Both foldings: "muenchen" and "munchen" find "München".
          return { f, emoji: c?.emoji ?? "", category: c?.name ?? "", sort: c?.sort ?? 1e6, name: `${searchFold(f.name)} | ${searchFold(f.name, true)}`, hay: `${searchFold(text)} ${searchFold(text, true)}` };
        })
        .sort((a, b) => a.sort - b.sort || a.category.localeCompare(b.category) || a.f.name.localeCompare(b.f.name)),
    [formats, value, categoryOf]
  );
  const fixed: Row[] = [...(empty === null ? [] : [{ id: "", label: empty }]), ...(first ?? [])].map((r) => ({ ...r, emoji: "", detail: "", group: "", plain: true }));
  const selected = choices.find((c) => c.f.id === value);
  const shown = selected ? [selected.emoji, selected.f.name].filter(Boolean).join(" ") : (fixed.find((r) => r.id === value)?.label ?? "");
  const nothing = empty ?? "Pick a series";

  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  // A click or tap anywhere else closes the list (besides blur, which touch browsers do not always send).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // While the list is open the input holds the query; closed, it shows the pick.
  const words = searchFold(open ? text : "", true).split(" ").filter(Boolean);
  const row = (c: (typeof choices)[number], group: string): Row => ({ id: c.f.id, label: c.f.name, emoji: c.emoji, group, detail: [group === c.category ? "" : c.category, detail?.(c.f)].filter(Boolean).join(" · ") });
  let rows: Row[] = [];
  if (open && words.length) {
    // 0: the name begins with it, 1: a word of the name does, 2: elsewhere.
    const rank = (c: (typeof choices)[number]) => (c.name.split(" | ").some((n) => n.startsWith(words[0]!)) ? 0 : words.every((w) => ` ${c.name}`.includes(` ${w}`)) ? 1 : 2);
    rows = choices
      .filter((c) => words.every((w) => c.hay.includes(w)))
      .map((c) => ({ c, r: rank(c) }))
      .sort((a, b) => a.r - b.r || a.c.f.name.localeCompare(b.c.f.name))
      .map(({ c }) => row(c, ""));
  } else if (open) {
    const near = new Set(similarSeries(like, choices.map((c) => c.f)).map((f) => f.id));
    rows = [
      ...fixed,
      ...choices.filter((c) => near.has(c.f.id)).map((c) => row(c, "Looks similar")),
      ...choices.filter((c) => !near.has(c.f.id)).map((c) => row(c, c.category || "No category")),
    ];
  }

  function show() {
    if (disabled) return;
    setText("");
    setOpen(true);
    setActive(0);
  }
  function pick(next: string) {
    onChange(next);
    setOpen(false);
    setText("");
  }
  function move(next: number) {
    setActive(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div ref={boxRef} className={cn("relative w-full", className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={open ? text : shown}
        placeholder={open ? `Search ${choices.length} series` : nothing}
        className={cn(
          "w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-8 text-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:bg-gray-50 max-sm:min-h-11 max-sm:text-base",
          !open && !shown && "placeholder:text-gray-700"
        )}
        // Reached by Tab it stays closed (the list would cover what comes next); typing, a click or an arrow opens it.
        onFocus={(e) => e.currentTarget.select()}
        onClick={() => !open && show()}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) return show();
            move(Math.min(active + 1, rows.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            move(Math.max(active - 1, 0));
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (rows[active]) pick(rows[active].id);
          } else if (e.key === "Escape" && open) {
            e.preventDefault();
            setOpen(false);
          }
        }}
      />
      {selected && clearable && !open && !disabled ? (
        <button type="button" aria-label={`Clear – ${nothing}`} title={nothing} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700" onClick={() => onChange("")}>
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      ) : (
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      )}
      {open && (
        // The mouse keeps the focus in the input, so that a tap is not lost to blur.
        <ul id={listId} role="listbox" aria-label="Series" onMouseDown={(e) => e.preventDefault()} className="absolute z-30 mt-1 max-h-80 w-full min-w-72 overflow-auto rounded-lg border border-gray-200 bg-white pb-1 text-sm shadow-lg">
          {rows.map((r, i) => (
            <Fragment key={r.id || "none"}>
              {r.group && r.group !== rows[i - 1]?.group && (
                <li role="presentation" className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600">
                  {r.group}
                </li>
              )}
              <li
                id={`${listId}-${i}`}
                role="option"
                aria-selected={r.id === value}
                onClick={() => pick(r.id)}
                onMouseMove={() => i !== active && setActive(i)}
                className={cn("flex min-h-10 scroll-mt-8 cursor-pointer items-center gap-2 px-3 py-1.5", i === active ? "bg-esn/10 text-esn-dark" : "text-gray-900")}
              >
                {!r.plain && (
                  <span className="w-5 shrink-0 text-center" aria-hidden="true">
                    {r.emoji}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("block break-words", r.plain && "text-gray-600")}>{r.label}</span>
                  {r.detail && <span className="block text-xs text-gray-500">{r.detail}</span>}
                </span>
                {r.id === value && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-esn" />}
              </li>
            </Fragment>
          ))}
          {rows.length === 0 && <li className="px-3 py-3 text-center text-sm text-gray-600">No series matches “{text.trim()}”.</li>}
        </ul>
      )}
      {open && words.length > 0 && rows.length > 0 && (
        <span className="sr-only" aria-live="polite">
          {rows.length} matches
        </span>
      )}
    </div>
  );
}
