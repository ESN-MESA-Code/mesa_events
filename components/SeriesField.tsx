"use client";

import { Field, Select } from "@/components/ui";
import { FormatSelect } from "@/components/Sorting";
import type { Category, Format } from "@/lib/formats";
import type { EventType } from "@/lib/labels";
import { SERIES_CATEGORIES, SERIES_HINTS, suggestSeriesCategory, type SeriesCategory } from "@/lib/workspace";

export interface SeriesValue {
  formatId: string;
  /** Nothing to run again yet, but it may come back: a new series with the event's name. */
  again: boolean;
  /** Its place in Drive as picked; "": as suggested. */
  place: SeriesCategory | "";
}
export const NO_SERIES: SeriesValue = { formatId: "", again: false, place: "" };

/** For the actions that make an event (lib/actions/series.ts). */
export const seriesInput = (v: SeriesValue) => ({ format_id: v.formatId || null, comes_back: !v.formatId && v.again, drive_category: v.place || undefined });

/**
 * The event's series, said where the event is made (2026-12-27; it used to be asked on the Description tab, by the OC,
 * with the place in Drive). Only a series without a place asks where it goes; the app suggests that from the event.
 */
export function SeriesField({
  id,
  value,
  onChange,
  formats,
  categories,
  event,
}: {
  id: string;
  value: SeriesValue;
  onChange: (v: SeriesValue) => void;
  formats: Format[];
  categories: Category[];
  event: { title: string; type: EventType; startsAt: string; endsAt?: string | null; categoryId: string };
}) {
  const format = formats.find((f) => f.id === value.formatId);
  const asksPlace = format ? !format.place : value.again;
  const suggested = suggestSeriesCategory({ title: event.title, type: event.type, audience: "everyone", startsAt: event.startsAt, endsAt: event.endsAt || null, category: categories.find((c) => c.id === event.categoryId)?.name ?? null });
  const place = value.place || suggested;
  return (
    <div className="space-y-2">
      <Field label="Series" htmlFor={id} hint={format ? undefined : "Is it a run of an earlier event? It brings its text and lessons."}>
        <FormatSelect id={id} formats={formats} categories={categories} value={value.formatId} empty="None – something new" onChange={(formatId) => onChange({ ...value, formatId, place: "" })} />
      </Field>
      {!format && (
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={value.again} onChange={(e) => onChange({ ...value, again: e.target.checked })} /> It may come again: start a new series
        </label>
      )}
      {asksPlace && (
        <Field label="Where in Drive?" htmlFor={`${id}-place`} hint={SERIES_HINTS[place]}>
          <Select id={`${id}-place`} value={place} onChange={(e) => onChange({ ...value, place: e.target.value as SeriesCategory })}>
            {SERIES_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  );
}
