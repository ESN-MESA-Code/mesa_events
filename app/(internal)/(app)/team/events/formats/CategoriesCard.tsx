"use client";

import { useState } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, Field, Input, Select, Textarea } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import {
  addEventCategory,
  setEventCategoryActive,
  updateEventCategory,
} from "@/app/actions/formats";
import { ESN_TYPES } from "@/lib/description/template";
import { sortedCategories, type Category } from "@/lib/formats";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

// ── Categories ──────────────────────────────────────────────────────────────

function CategoryForm({ initial, onDone }: { initial?: Category; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const [v, setV] = useState({ name: initial?.name ?? "", emoji: initial?.emoji ?? "", esn_type: initial?.esn_type ?? "", keywords: initial?.keywords ?? "", sort: initial?.sort ?? 100 });
  const id = initial?.id ?? "new";
  return (
    <form
      className="grid gap-3 rounded-lg border border-dashed border-gray-300 p-3 sm:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)_6rem]"
      onSubmit={(e) => {
        e.preventDefault();
        const input = { name: v.name, emoji: v.emoji, esn_type: v.esn_type || null, keywords: v.keywords };
        if (initial) run(updateEventCategory, { id: initial.id, ...input, sort: Number(v.sort) }, onDone, "Category saved.");
        else run(addEventCategory, input, onDone, "Category added.");
      }}
    >
      <Field label="Emoji" htmlFor={`cat-emoji-${id}`}>
        <Input id={`cat-emoji-${id}`} value={v.emoji} onChange={(e) => setV({ ...v, emoji: e.target.value })} maxLength={16} />
      </Field>
      <Field label="Name" htmlFor={`cat-name-${id}`}>
        <Input id={`cat-name-${id}`} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required maxLength={60} />
      </Field>
      <Field label="ESN activity type" htmlFor={`cat-esn-${id}`} hint="Prefilled in new descriptions">
        <Select id={`cat-esn-${id}`} value={v.esn_type} onChange={(e) => setV({ ...v, esn_type: e.target.value })}>
          <option value="">None</option>
          {ESN_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      {initial ? (
        <Field label="Order" htmlFor={`cat-sort-${id}`}>
          <Input id={`cat-sort-${id}`} type="number" min={0} max={32000} value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} />
        </Field>
      ) : (
        <span />
      )}
      <div className="sm:col-span-4">
        <Field label="Keywords" htmlFor={`cat-kw-${id}`} hint="Words in a title that suggest this category. Up to 4 letters they match whole words, longer ones the start of a word. The first category in the order wins.">
          <Textarea id={`cat-kw-${id}`} rows={2} value={v.keywords} onChange={(e) => setV({ ...v, keywords: e.target.value })} maxLength={2000} />
        </Field>
      </div>
      <div className="flex items-center gap-2 sm:col-span-4">
        <Button size="sm" disabled={pending}>
          {initial ? "Save" : "Add category"}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {error && <span className="text-xs text-red-600">{error}</span>}
      </div>
    </form>
  );
}

/** The categories in their order (the suggestion's too); never deleted, only hidden. */
export function CategoriesCard({ categories, canEdit }: { categories: Array<Category & { events: number }>; canEdit: boolean }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const esnLabel = new Map(ESN_TYPES.map((t) => [t.id as string, t.label as string]));
  return (
    <Card data-testid="categories">
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <span className="text-xs text-gray-500">{plural(categories.filter((c) => c.active).length, "category", "categories")}</span>
      </CardHeader>
      <CardContent className="space-y-3">
        {canEdit && !adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            + New category
          </Button>
        )}
        {adding && <CategoryForm onDone={() => setAdding(false)} />}
        <ul className="divide-y divide-gray-100" data-testid="category-list">
          {sortedCategories(categories, true).map((c) =>
            editing === c.id ? (
              <li key={c.id} className="py-3">
                <CategoryForm initial={c} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-esn/[0.06] text-lg", !c.active && "opacity-50")} aria-hidden="true">
                  {c.emoji || "📌"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={c.active ? "font-semibold text-gray-900" : "font-semibold text-gray-400 line-through"}>{c.name}</p>
                  <p className="text-xs text-gray-500">{[plural(c.events, "event"), c.esn_type && `ESN: ${esnLabel.get(c.esn_type) ?? c.esn_type}`].filter(Boolean).join(" · ")}</p>
                  {c.keywords && (
                    <p className="truncate text-xs text-gray-500" title={c.keywords}>
                      Keywords: {c.keywords}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <span className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c.id)}>
                      Edit
                    </Button>
                    <ActionButton action={setEventCategoryActive} input={{ id: c.id, active: !c.active }} variant="ghost" done={c.active ? `${c.name} hidden.` : `${c.name} shown again.`}>
                      {c.active ? "Hide" : "Show"}
                    </ActionButton>
                  </span>
                )}
              </li>
            )
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
