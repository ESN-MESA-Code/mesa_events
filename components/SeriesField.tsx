"use client";

import { Button, Field, Select } from "@/components/ui";
import { FormatSelect } from "@/components/Sorting";
import { similarSeries, type Category, type Format } from "@/lib/formats";
import type { EventType } from "@/lib/labels";
import { seriesFor, SERIES_CATEGORIES, SERIES_HINTS, suggestSeriesCategory, type SeriesCategory } from "@/lib/workspace";

export interface SeriesValue {
  formatId: string;
  /** Its place in Drive as picked; "": as suggested. */
  place: SeriesCategory | "";
}
export const NO_SERIES: SeriesValue = { formatId: "", place: "" };

/**
 * What happens without a pick (2026-12-29): the event joins the series of its name, or starts its own. One that only looks
 * alike is asked about, never taken by itself: the wrong one would bring the wrong checklist and folder.
 */
export function SeriesHint({ title, category, formats, onPick }: { title: string; /** Its likely place in Drive. */ category: string; formats: Format[]; onPick: (id: string) => void }) {
  if (!title.trim()) return null;
  const { series: same, name } = seriesFor(title, category, formats);
  if (same) return <p className="text-sm text-gray-600" data-testid="series-hint">Joins the series {same.name}.</p>;
  const near = similarSeries(title, formats);
  return (
    <div className="space-y-1.5 text-sm text-gray-600" data-testid="series-hint">
      {near.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-gray-900">
          Is it one of these?
          {near.map((f) => (
            <Button key={f.id} type="button" size="sm" variant="outline" onClick={() => onPick(f.id)}>
              {f.name}
            </Button>
          ))}
        </div>
      )}
      <p>{near.length ? `If not, it starts the new series “${name}”.` : `Starts the new series “${name}”.`}</p>
    </div>
  );
}

/** For the actions that make an event (lib/actions/series.ts). */
export const seriesInput = (v: SeriesValue) => ({ format_id: v.formatId || null, drive_category: v.place || undefined });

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
  const suggested = suggestSeriesCategory({ title: event.title, type: event.type, audience: "everyone", startsAt: event.startsAt, endsAt: event.endsAt || null, category: categories.find((c) => c.id === event.categoryId)?.name ?? null });
  const place = value.place || suggested;
  const joins = format ?? seriesFor(event.title, suggested, formats).series;
  const asksPlace = (!!format || !!event.title.trim()) && !joins?.place;
  return (
    <div className="space-y-2">
      <Field label="Series" htmlFor={id} hint={format ? undefined : "Did it run before? The series brings its text, checklist and notes."}>
        <FormatSelect id={id} formats={formats} categories={categories} value={value.formatId} like={event.title} onChange={(formatId) => onChange({ ...value, formatId, place: "" })} />
      </Field>
      {!format && <SeriesHint title={event.title} category={suggested} formats={formats} onPick={(formatId) => onChange({ ...value, formatId, place: "" })} />}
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
