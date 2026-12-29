"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { CategoryBadge, CategorySelect } from "@/components/Sorting";
import { updateEvent } from "@/app/actions/planning";
import type { Category } from "@/lib/formats";

export interface Sorting {
  categoryId: string | null;
  /** The Events team changes them (the OC and Comms see them). */
  canEdit: boolean;
  categories: Category[];
}

/**
 * The event's category in the description's side box (round 2026-11-01). The Events team changes it here; `onCategory`
 * tells the editor the old and new one, so an untouched ESN activity type can follow. (Its series is settled with the
 * idea and changed under Team → Events, not on the event: 2026-12-29.)
 */
export function SortingBar({ eventId, sorting, onCategory }: { eventId: string; sorting: Sorting; onCategory: (from: Category | undefined, to: Category | undefined) => void }) {
  const { run, pending, error } = useAction();
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState(sorting.categoryId ?? "");
  const [draft, setDraft] = useState(current);
  const categoryOf = (id: string) => sorting.categories.find((c) => c.id === id);

  function save() {
    run(updateEvent, { id: eventId, category_id: draft || null }, () => {
      if (draft !== current) onCategory(categoryOf(current), categoryOf(draft));
      setCurrent(draft);
      setEditing(false);
    }, "Category saved.");
  }

  if (editing) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm [&_select]:w-full" data-testid="sorting-bar">
        <CategorySelect aria-label="Category" categories={sorting.categories} value={draft} onChange={setDraft} className="h-8" />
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
        <dd className="mt-1">{current ? <CategoryBadge category={categoryOf(current)} /> : <span className="text-gray-500">None yet</span>}</dd>
      </div>
    </dl>
  );
}
