"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { CategoryBadge, CategorySelect, FormatSelect } from "@/components/Sorting";
import { updateEvent } from "@/app/actions/planning";
import type { Category, Format } from "@/lib/formats";
import { plural } from "@/lib/plural";

export interface Sorting {
  separateSeries?: boolean;
  categoryId: string | null;
  formatId: string | null;
  /** Earlier runs of the format that took place. */
  runs: number;
  /** The Events team changes them (the OC and Comms see them). */
  canEdit: boolean;
  categories: Category[];
  formats: Format[];
}

/**
 * The event's category and series above its description (round 2026-11-01):
 * what kind of event it is and which recurring event it is a run of. The
 * Events team changes them here; `onCategory` tells the editor the old and
 * new category, so an untouched ESN activity type can follow. Since
 * 2026-12-21 two labelled rows of the description's side box.
 */
export function SortingBar({ eventId, sorting, onCategory }: { eventId: string; sorting: Sorting; onCategory: (from: Category | undefined, to: Category | undefined) => void }) {
  const { run, pending, error } = useAction();
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState({ categoryId: sorting.categoryId ?? "", formatId: sorting.formatId ?? "" });
  const [draft, setDraft] = useState(current);
  const categoryOf = (id: string) => sorting.categories.find((c) => c.id === id);
  const format = sorting.formats.find((f) => f.id === current.formatId);

  function save() {
    // A format brings its category when none is picked (as the database does).
    const categoryId = draft.categoryId || (!sorting.separateSeries && sorting.formats.find((f) => f.id === draft.formatId)?.category_id) || "";
    run(updateEvent, { id: eventId, category_id: categoryId || null, ...(sorting.separateSeries ? {} : { format_id: draft.formatId || null }) }, () => {
      if (categoryId !== current.categoryId) onCategory(categoryOf(current.categoryId), categoryOf(categoryId));
      setCurrent({ categoryId, formatId: draft.formatId });
      setEditing(false);
    }, sorting.separateSeries ? "Category saved." : "Category and series saved.");
  }

  if (editing) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm [&_select]:w-full" data-testid="sorting-bar">
        <CategorySelect aria-label="Category" categories={sorting.categories} value={draft.categoryId} onChange={(id) => setDraft({ ...draft, categoryId: id })} className="h-8" />
        {!sorting.separateSeries && <FormatSelect
          aria-label="Series"
          formats={sorting.formats}
          categories={sorting.categories}
          value={draft.formatId}
          empty="None – it happens once"
          onChange={(id) => setDraft({ formatId: id, categoryId: sorting.formats.find((f) => f.id === id)?.category_id ?? draft.categoryId })}
          size="sm"
        />}
        {draft.formatId !== current.formatId && <p className="basis-full text-xs text-gray-500">If the event is still ahead, its folder in Drive moves to the place of the series.</p>}
        <Button size="sm" disabled={pending} onClick={save}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    );
  }

  return (
    <dl className="space-y-3 text-sm" data-testid="sorting-bar">
      <div>
        <dt className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-gray-400">
          Category
          {sorting.canEdit && (
            <button
              type="button"
              className="rounded text-xs font-semibold normal-case tracking-normal text-esn hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setDraft(current);
                setEditing(true);
              }}
            >
              Change
            </button>
          )}
        </dt>
        <dd className="mt-1">{current.categoryId ? <CategoryBadge category={categoryOf(current.categoryId)} /> : <span className="text-gray-500">None yet</span>}</dd>
      </div>
      {!sorting.separateSeries && <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Series</dt>
        <dd className="mt-0.5">
          {format ? (
            <>
              <span className="font-medium text-gray-900">{format.name}</span>
              <span className="block text-xs text-gray-500">{sorting.runs ? `Ran ${plural(sorting.runs, "time")} before` : "Its first run"}</span>
            </>
          ) : (
            <span className="text-gray-500">A one-off</span>
          )}
        </dd>
      </div>}
    </dl>
  );
}
