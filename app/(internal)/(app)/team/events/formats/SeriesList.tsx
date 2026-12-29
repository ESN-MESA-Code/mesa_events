"use client";

import { useMemo, useState } from "react";
import Link from "@/components/Link";
import { ChevronDown, FileText, Folder, Image as ImageIcon, MapPin, Plus, Search, Users } from "lucide-react";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Select } from "@/components/ui";
import { useBackground } from "@/components/useBackground";
import { ActionButton, useAction } from "@/components/ActionButton";
import { CategorySelect, FormatSelect } from "@/components/Sorting";
import { SeriesTextForm } from "@/components/SeriesText";
import { createFormat, mergeFormats, moveEvent, setFormatActive, updateFormat } from "@/app/actions/formats";
import { ALBUM_TYPES, albumTypeOf, type AlbumType } from "@/lib/albumType";
import { coerceFields, emptyFields, openGaps, seriesText, type DescriptionFields } from "@/lib/description/template";
import { searchFold } from "@/lib/description/search";
import { formatDate } from "@/lib/dates";
import { similarSeries, type Category, type Format } from "@/lib/formats";
import { EVENT_TYPES, EVENT_TYPE_LABELS, type EventType } from "@/lib/labels";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

export interface FormatRow extends Format {
  /** Whether it keeps a description text for new runs. */
  hasText: boolean;
  /** Albums that follow another type. */
  albums: number;
  stats: { runs: number; avgHeadcount: number | null; last: string | null };
  runs: Array<{ id: string; title: string; startsAt: string; headcount: number | null; ahead: boolean }>;
}

/** The type in its albums' names: as set, or what the app takes by itself. */
const albumType = (f: { name: string; type: EventType; album_type?: string | null; place?: Format["place"] }, category: string | null) =>
  albumTypeOf({ title: f.name, type: f.type, audience: "everyone", startsAt: "2026-01-01T12:00:00Z", endsAt: null, category, place: f.place?.category ?? null }, f.album_type);

function FormatForm({ initial, categories, onDone }: { initial?: FormatRow; categories: Category[]; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [v, setV] = useState({
    name: initial?.name ?? "",
    category_id: initial?.category_id ?? "",
    type: initial?.type ?? ("standard" as EventType),
    helpers_needed: initial?.helpers_needed ?? 2,
    location: initial?.location ?? "",
    meeting_point: initial?.meeting_point ?? "",
    album_type: (initial?.album_type ?? "") as AlbumType | "",
  });
  const suggested = albumType({ name: v.name, type: v.type, place: initial?.place }, categories.find((c) => c.id === v.category_id)?.name ?? null);
  const id = initial?.id ?? "new";
  return (
    <form
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        const input = { ...v, category_id: v.category_id || null, location: v.location || null, meeting_point: v.meeting_point || null, album_type: v.album_type || null, helpers_needed: Number(v.helpers_needed) };
        if (initial) run(updateFormat, { id: initial.id, ...input }, onDone, "Series saved.");
        else run(createFormat, input, onDone, "Series added.");
      }}
    >
      <Field label="Name" htmlFor={`fm-name-${id}`}>
        <Input id={`fm-name-${id}`} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required maxLength={200} />
      </Field>
      <Field label="Category" htmlFor={`fm-cat-${id}`}>
        <CategorySelect id={`fm-cat-${id}`} categories={categories} value={v.category_id} onChange={(c) => setV({ ...v, category_id: c })} />
      </Field>
      <Field label="Type" htmlFor={`fm-type-${id}`}>
        <Select id={`fm-type-${id}`} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as EventType })}>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {EVENT_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Helpers" htmlFor={`fm-helpers-${id}`}>
        <Input id={`fm-helpers-${id}`} type="number" min={0} max={50} value={v.helpers_needed} onChange={(e) => setV({ ...v, helpers_needed: Number(e.target.value) })} />
      </Field>
      <Field label="Usual place" htmlFor={`fm-loc-${id}`}>
        <Input id={`fm-loc-${id}`} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} maxLength={300} />
      </Field>
      <Field label="Usual meeting point" htmlFor={`fm-meet-${id}`} hint="Only when people meet elsewhere">
        <Input id={`fm-meet-${id}`} value={v.meeting_point} onChange={(e) => setV({ ...v, meeting_point: e.target.value })} maxLength={300} placeholder="e.g. München Hauptbahnhof" />
      </Field>
      <Field label="Type of its photo albums" htmlFor={`fm-album-${id}`} hint="In the name of public albums: “2026-11-25 Ballet (Culture)”">
        <Select id={`fm-album-${id}`} value={v.album_type} onChange={(e) => setV({ ...v, album_type: e.target.value as AlbumType | "" })}>
          <option value="">{suggested ? `By itself: ${suggested}` : "By itself, from the event's category"}</option>
          {ALBUM_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
        {!!initial?.albums && (v.album_type || null) !== (initial.album_type ?? null) && (
          <p className="mt-1 text-xs text-amber-900" data-testid="album-effect">
            {plural(initial.albums, "photo album")} in Drive may get another name.
          </p>
        )}
      </Field>
      <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
        <Button size="sm" disabled={pending}>
          {initial ? "Save" : "Add series"}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    </form>
  );
}

/** What a merge does in Drive, said before it happens. */
function MergeEffect({ from, into }: { from: FormatRow; into: FormatRow }) {
  const ahead = from.runs.filter((r) => r.ahead);
  // Its events get the other one's type; and the other one this type, if it has none.
  const albums = from.albums + (from.album_type && !into.album_type ? into.albums : 0);
  const at = (p: FormatRow["place"]) => `${p!.category} / ${p!.name}`;
  return (
    <p className="basis-full text-xs text-amber-900" data-testid="merge-effect">
      {!from.place && !into.place
        ? (albums ? "No folder moves in Drive." : "Nothing changes in Drive.")
        : !into.place
          ? `${into.name} gets the place in Drive: ${at(from.place)}.`
          : ahead.length
            ? `In Drive ${plural(ahead.length, "event")} ahead ${ahead.length === 1 ? "goes" : "go"} to ${at(into.place)}: ${ahead.map((r) => `${r.title} (${formatDate(r.startsAt)})`).join(", ")}. Past ones stay where they are.`
            : `No event ahead: nothing moves in Drive. New runs go to ${at(into.place)}.`}
      {albums > 0 && ` Up to ${plural(albums, "photo album")} may get another type in the name.`}
    </p>
  );
}

// ── The list ────────────────────────────────────────────────────────────────

const SHOW = {
  all: "All",
  notext: "Without a text",
  ahead: "Planned ahead",
  hidden: "Hidden",
} as const;
type Show = keyof typeof SHOW;
/** One event and no text: nobody knows yet whether it comes back. Listed apart, and no text is asked for (2026-12-29). */
const single = (f: FormatRow) => f.active && f.runs.length === 1 && !f.hasText;
const ran = (f: FormatRow) => (f.stats.runs ? `ran ${plural(f.stats.runs, "time")}` : "no run yet");
const shows: Record<Show, (f: FormatRow) => boolean> = {
  all: (f) => f.active,
  notext: (f) => f.active && !f.hasText && !single(f),
  ahead: (f) => f.active && f.runs.some((r) => r.ahead),
  hidden: (f) => !f.active,
};

const ORDER = {
  runs: ["Most runs", (a: FormatRow, b: FormatRow) => b.stats.runs - a.stats.runs || a.name.localeCompare(b.name)],
  last: ["Latest run", (a: FormatRow, b: FormatRow) => (b.stats.last ?? "").localeCompare(a.stats.last ?? "") || a.name.localeCompare(b.name)],
  name: ["A to Z", (a: FormatRow, b: FormatRow) => a.name.localeCompare(b.name)],
} as const;
type Order = keyof typeof ORDER;

/** The category filter's value for series without one. */
const NONE = "none";
const PAGE = 25;
const RUNS = 6;

/**
 * The series (2026-12-27: with 130 and more of them a list to search, one line each; what belongs to a series and what
 * can be done with it shows when it is opened).
 */
export function SeriesList({ formats, categories, canEdit, canEditText, textsVersion }: { formats: FormatRow[]; categories: Category[]; canEdit: boolean; /** Comms too: the text is theirs as much as the Events team's. */ canEditText: boolean; /** Another one after a text changed. */ textsVersion: string }) {
  const texts = useBackground<Record<string, unknown>>(`/api/series-texts?v=${encodeURIComponent(textsVersion)}`);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [order, setOrder] = useState<Order>("runs");
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [singles, setSingles] = useState(false);
  const uncategorized = formats.filter((f) => f.active && !f.category_id).length;
  const categoryOf = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const words = searchFold(query, true).split(" ").filter(Boolean);
  const found = formats
    .filter((f) => {
      if (category && (category === NONE ? f.category_id || !f.active : f.category_id !== category)) return false;
      if (!words.length) return true;
      // Both foldings: "muenchen" and "munchen" find "München".
      const text = `${f.name} ${(f.category_id && categoryOf.get(f.category_id)?.name) || ""} ${f.location ?? ""}`;
      const hay = `${searchFold(text)} ${searchFold(text, true)}`;
      return words.every((w) => hay.includes(w));
    });
  // An opened one stays in sight when its last change takes it out of the filter (a text written under "Without a text").
  const matching = found.filter((f) => shows[show](f) || f.id === open).sort(ORDER[order][1]);
  const list = matching.filter((f) => !single(f));
  const once = matching.filter(single);
  // A search looks everywhere: what it finds is not behind another click.
  const showOnce = singles || !!words.length || !list.length || once.some((f) => f.id === open);
  const filtered = !!words.length || !!category || show !== "all";
  const reset = () => {
    setQuery("");
    setCategory("");
    setShow("all");
    setLimit(PAGE);
  };

  const row = (f: FormatRow) => (
    <SeriesRow key={f.id} f={f} texts={texts} formats={formats} categories={categories} category={f.category_id ? (categoryOf.get(f.category_id) ?? null) : null} canEdit={canEdit} canEditText={canEditText} open={open === f.id} onToggle={() => setOpen(open === f.id ? null : f.id)} />
  );

  return (
    <Card data-testid="formats">
      <div className="space-y-3 border-b border-gray-200 p-4 sm:p-5">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search series"
              placeholder="Search by name, category or place"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              className="pl-9"
            />
          </div>
          {canEdit && (
            <Button onClick={() => setAdding(!adding)} aria-expanded={adding} className="h-auto px-3 sm:px-4">
              <Plus className="h-4 w-4" aria-hidden="true" /> <span className="max-sm:sr-only">New series</span>
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <CategorySelect aria-label="Category" className="max-sm:col-span-2" categories={categories} value={category} onChange={(id) => { setCategory(id); setLimit(PAGE); }} empty="All categories" first={uncategorized || category === NONE ? [{ id: NONE, label: `No category (${uncategorized})` }] : []} />
          <Select aria-label="Which series" value={show} onChange={(e) => { setShow(e.target.value as Show); setLimit(PAGE); }}>
            {(Object.keys(SHOW) as Show[]).map((k) => (
              <option key={k} value={k}>
                {SHOW[k]} ({found.filter(shows[k]).length})
              </option>
            ))}
          </Select>
          <Select aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
            {(Object.keys(ORDER) as Order[]).map((k) => (
              <option key={k} value={k}>
                {ORDER[k][0]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {adding && (
        <div className="border-b border-gray-200 bg-gray-50/70 p-4 sm:p-5">
          <h2 className="mb-3 font-semibold text-gray-900">New series</h2>
          <FormatForm categories={categories} onDone={() => setAdding(false)} />
        </div>
      )}
      <p className="flex items-center gap-3 px-4 pt-3 text-xs text-gray-500 sm:px-5" role="status">
        {plural(matching.length, "series", "series")}
        {filtered && (
          <button type="button" className="font-semibold text-esn hover:underline" onClick={reset}>
            Clear filters
          </button>
        )}
      </p>
      {!matching.length ? (
        filtered ? (
          <EmptyState title="No series found" icon={Search}>
            Try another word, or clear the filters.
          </EmptyState>
        ) : (
          <EmptyState>No series yet. A new event starts one by itself.</EmptyState>
        )
      ) : (
        <ul className="divide-y divide-gray-100 pt-1" data-testid="format-list">
          {list.slice(0, limit).map(row)}
        </ul>
      )}
      {list.length > limit && (
        <div className="border-t border-gray-100 p-3 text-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit(limit + 50)}>
            Show more ({list.length - limit} left)
          </Button>
        </div>
      )}
      {once.length > 0 && (
        <section className="border-t border-gray-200" data-testid="single-series">
          <h2>
            <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-gray-700 hover:bg-gray-50 sm:px-5" aria-expanded={showOnce} onClick={() => setSingles(!showOnce)}>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-400 transition-transform", !showOnce && "-rotate-90")} aria-hidden="true" />
              Only one event so far ({once.length})
            </button>
          </h2>
          {showOnce && <ul className="divide-y divide-gray-100 border-t border-gray-100">{once.map(row)}</ul>}
        </section>
      )}
    </Card>
  );
}

type Texts = { data: Record<string, unknown> | null; failed: boolean };
type Mode = "view" | "edit" | "text" | "merge";

function SeriesRow({ f, texts, formats, categories, category, canEdit, canEditText, open, onToggle }: { f: FormatRow; texts: Texts; formats: FormatRow[]; categories: Category[]; category: Category | null; canEdit: boolean; canEditText: boolean; open: boolean; onToggle: () => void }) {
  const ahead = f.runs.filter((r) => r.ahead).length;
  return (
    <li data-testid={`format-${f.name}`} className={cn(open && "bg-gray-50/70")}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`series-${f.id}`}
          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-esn/[0.06] text-lg" aria-hidden="true">
            {category?.emoji || "📌"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="break-words font-semibold text-gray-900">{f.name}</span>
              {ahead > 0 && <Badge tone="blue">{ahead} ahead</Badge>}
              {!f.active && <Badge tone="amber">hidden</Badge>}
            </span>
            <span className="mt-0.5 block text-xs font-normal text-gray-500">
              {[category?.name ?? "No category", ran(f), f.stats.last && `last ${formatDate(f.stats.last)}`].filter(Boolean).join(" · ")}
            </span>
          </span>
          {!f.hasText && !single(f) && <span className="shrink-0 text-xs font-normal text-gray-500">No text</span>}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-400 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div id={`series-${f.id}`} className="px-4 pb-5 sm:pl-[4.25rem] sm:pr-5">
          <SeriesDetails f={f} texts={texts} formats={formats} categories={categories} category={category} canEdit={canEdit} canEditText={canEditText} />
        </div>
      )}
    </li>
  );
}

function SeriesDetails({ f, texts, formats, categories, category, canEdit, canEditText }: { f: FormatRow; texts: Texts; formats: FormatRow[]; categories: Category[]; category: Category | null; canEdit: boolean; canEditText: boolean }) {
  const stored = f.hasText ? texts.data?.[f.id] : undefined;
  const text = stored ? coerceFields(stored) : null;
  const [mode, setMode] = useState<Mode>("view");
  const [target, setTarget] = useState("");
  const back = () => setMode("view");
  if (mode === "edit")
    return (
      <Box title="Edit details">
        <FormatForm initial={f} categories={categories} onDone={back} />
      </Box>
    );
  if (mode === "text")
    return (
      <Box title={`The description text for ${f.name}`}>
        <SeriesTextForm series={f} initial={text ?? emptyFields()} exists={f.hasText} removable onDone={back} />
      </Box>
    );
  if (mode === "merge")
    return (
      <Box title={`Merge ${f.name} into another series`}>
        <MergeForm f={f} initial={target} formats={formats} categories={categories} onDone={back} />
      </Box>
    );
  const album = albumType(f, category?.name ?? null);
  const near = canEdit && single(f) ? similarSeries(f.name, formats.filter((x) => x.id !== f.id), 1)[0] : undefined;
  return (
    <div className="space-y-4">
      {near && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-esn/[0.05] px-4 py-3 text-sm text-gray-900" data-testid="looks-like">
          <span>
            Looks like <strong>{near.name}</strong>. Is it the same event?
          </span>
          <Button size="sm" variant="outline" onClick={() => { setTarget(near.id); setMode("merge"); }}>
            Merge them
          </Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Description text" action={canEditText && text && <Button size="sm" variant="secondary" onClick={() => setMode("text")}>Edit text</Button>}>
          {text ? <TextPreview text={text} /> : f.hasText ? (
            <p className="text-sm text-gray-600">{texts.failed ? "The text could not be loaded. Please reload the page." : "Loading …"}</p>
          ) : (
            <div className="space-y-3 text-sm text-gray-600">
              <p>No text yet. New events start from the last published description.</p>
              {canEditText && <Button size="sm" variant="secondary" onClick={() => setMode("text")}>Write a text</Button>}
            </div>
          )}
        </Box>
        <Box title="Details" action={canEdit && <Button size="sm" variant="secondary" onClick={() => setMode("edit")}>Edit details</Button>}>
          <dl className="space-y-2 text-sm">
            <Fact icon={Users} label="Planned as">
              {EVENT_TYPE_LABELS[f.type]}, {plural(f.helpers_needed, "helper")}
            </Fact>
            <Fact icon={MapPin} label="Usual place">
              {f.location || "Not set"}
              {f.meeting_point && <span className="block text-gray-500">Meeting at {f.meeting_point}</span>}
            </Fact>
            <Fact icon={Folder} label="In Drive">{f.place ? `${f.place.category} / ${f.place.name}` : "No place yet"}</Fact>
            <Fact icon={ImageIcon} label="Photo albums">{album ? `Named (${album})` : "From the event's category"}</Fact>
          </dl>
        </Box>
      </div>
      <Runs f={f} formats={formats} categories={categories} canEdit={canEdit} />
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => { setTarget(""); setMode("merge"); }}>
            Merge into another series
          </Button>
          <ActionButton action={setFormatActive} input={{ id: f.id, active: !f.active }} variant="ghost" done={f.active ? `${f.name} hidden.` : `${f.name} shown again.`}>
            {f.active ? "Hide" : "Show again"}
          </ActionButton>
        </div>
      )}
    </div>
  );
}

function Box({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h4 className="font-semibold text-gray-900">{title}</h4>
        {action}
      </div>
      {children}
    </section>
  );
}

function Fact({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
      <dt className="flex items-start gap-2 text-gray-500">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /> {label}
      </dt>
      <dd className="break-words text-gray-900">{children}</dd>
    </div>
  );
}

/** The beginning of the text, and what the next organisers have to fill in. */
function TextPreview({ text }: { text: DescriptionFields }) {
  const t = seriesText(text);
  const gaps = Object.values(t).flatMap((x) => openGaps(x));
  return (
    <div className="space-y-2 text-sm text-gray-700">
      <p className="font-medium text-gray-900">Are you ready for {t.hook.replace(/[?\s]+$/, "")}?</p>
      <p className="line-clamp-4 whitespace-pre-line">{t.intro}</p>
      <p className="flex items-start gap-2 text-xs text-gray-500">
        <FileText className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
        {gaps.length ? `To fill in each time: ${[...new Set(gaps)].join(", ")}` : "Nothing to fill in"}
      </p>
    </div>
  );
}

function Runs({ f, formats, categories, canEdit }: { f: FormatRow; formats: FormatRow[]; categories: Category[]; canEdit: boolean }) {
  const [moving, setMoving] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  return (
    <Box title="Runs" action={f.stats.avgHeadcount !== null && <span className="text-xs text-gray-500">about {plural(f.stats.avgHeadcount, "person", "people")} each</span>}>
      {!f.runs.length ? (
        <p className="text-sm text-gray-600">No event belongs to this series yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm" data-testid="format-runs">
          {f.runs.slice(0, all ? undefined : RUNS).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
              <span className="w-32 shrink-0 text-gray-500">{formatDate(r.startsAt)}</span>
              <Link href={`/events/${r.id}`} className="min-w-0 flex-1 basis-40 break-words font-medium text-gray-900 hover:text-esn hover:underline">
                {r.title}
              </Link>
              {r.ahead ? <Badge tone="blue">ahead</Badge> : r.headcount !== null && <span className="text-xs text-gray-500">{plural(r.headcount, "person", "people")}</span>}
              {/* The only one: the whole series is merged instead. */}
              {canEdit && f.runs.length > 1 && moving !== r.id && (
                <button type="button" className="rounded text-xs font-semibold text-gray-500 hover:text-esn hover:underline max-sm:min-h-11" aria-label={`Move ${r.title}, ${formatDate(r.startsAt)}`} onClick={() => setMoving(r.id)}>
                  Move
                </button>
              )}
              {moving === r.id && <MoveForm run={r} from={f} formats={formats} categories={categories} onDone={() => setMoving(null)} />}
            </li>
          ))}
        </ul>
      )}
      {f.runs.length > RUNS && (
        <button type="button" className="mt-2 text-sm font-semibold text-esn hover:underline" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${f.runs.length}`}
        </button>
      )}
    </Box>
  );
}

/** One event to another series, or to one of its own. */
function MoveForm({ run: r, from, formats, categories, onDone }: { run: FormatRow["runs"][number]; from: FormatRow; formats: FormatRow[]; categories: Category[]; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [into, setInto] = useState("");
  return (
    <form
      className="basis-full space-y-2 rounded-xl bg-gray-50 p-3"
      data-testid="move-event"
      onSubmit={(e) => {
        e.preventDefault();
        run(moveEvent, { event_id: r.id, format_id: into || null }, onDone, `${r.title} moved.`);
      }}
    >
      <div className="max-w-md">
        <FormatSelect aria-label={`Move ${r.title} to`} formats={formats.filter((x) => x.id !== from.id)} categories={categories} value={into} onChange={setInto} empty="A series of its own" like={r.title} detail={(x) => ran(x as FormatRow)} />
      </div>
      {r.ahead && <p className="text-xs text-gray-600">Its folder in Drive moves along.</p>}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button size="sm" disabled={pending}>
          Move
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function MergeForm({ f, initial, formats, categories, onDone }: { f: FormatRow; initial: string; formats: FormatRow[]; categories: Category[]; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [into, setInto] = useState(initial);
  const target = formats.find((x) => x.id === into);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(mergeFormats, { from: f.id, into }, onDone, (d) => `${plural(d.moved, "event")} moved, ${f.name} hidden.`);
      }}
    >
      <p className="text-sm text-gray-600">All runs and ideas of {f.name} move to the series you pick, and {f.name} is hidden.</p>
      <div className="max-w-md">
        <FormatSelect aria-label={`Merge ${f.name} into`} formats={formats.filter((x) => x.id !== f.id)} categories={categories} value={into} onChange={setInto} empty={null} like={f.name} detail={(x) => ran(x as FormatRow)} />
      </div>
      {target && <MergeEffect from={f} into={target} />}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button size="sm" disabled={pending || !into}>
          Merge
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
