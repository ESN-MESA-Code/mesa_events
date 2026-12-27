"use client";

import { useEffect, useId, useState } from "react";
import { useAction } from "@/components/ActionButton";
import { FormatSelect } from "@/components/Sorting";
import { chooseEventSeries } from "@/app/actions/playbook";
import { Button, Field, Input, Select } from "@/components/ui";
import { SERIES_CATEGORIES, SERIES_HINTS, type SeriesCategory } from "@/lib/workspace";
import type { SeriesChoice } from "@/lib/playbook";

type Kind = "known" | "new" | "once";

/**
 * Which series the event is a run of (2026-12-27): one there is, a new one, or none. Its place in Drive comes with it,
 * so that all runs lie next to each other; it is asked for only where nobody has said it yet.
 */
export function SeriesPicker({
  eventId,
  choice,
  mayChange,
  folder,
}: {
  eventId: string;
  choice: SeriesChoice;
  /** The OC and the Events team, while the event is ahead (or has no folder yet). Helpers say it only the first time. */
  mayChange: boolean;
  /** There is a folder in Drive, which moves along. */
  folder: boolean;
}) {
  const { place, seriesId, suggestedId, unsure, category: likely, name: likelyName, formats, categories } = choice;
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(!place);
  const [kind, setKind] = useState<Kind>(suggestedId || unsure ? "known" : place && !seriesId ? "once" : "new");
  const [picked, setPicked] = useState(suggestedId ?? "");
  const [category, setCategory] = useState<SeriesCategory>(likely);
  const [name, setName] = useState(likelyName);
  const id = useId();
  useEffect(() => {
    function reveal() {
      if (location.hash !== "#series") return;
      const form = document.getElementById("series");
      if (!form) return;

      const panel = form.closest("details");
      if (panel) panel.open = true;
      form.scrollIntoView({ block: "start" });
      form.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  const current = formats.find((f) => f.id === seriesId);
  const chosen = formats.find((f) => f.id === picked);
  const target = kind === "known" ? (chosen ? (chosen.place ?? { category, name: chosen.name }) : null) : { category, name: name.trim() };
  const moves = folder && !!place && !!target?.name && (target.category !== place.category || target.name !== place.name);
  const asksPlace = kind !== "known" || (!!chosen && !chosen.place);

  if (!open && place) {
    return (
      <p id="series" className="scroll-mt-4 text-sm text-gray-600" data-testid="series">
        Event series · <span className="font-medium text-gray-900">{current?.name ?? "none, it happens once"}</span>{" "}
        {mayChange && (
          <button type="button" onClick={() => setOpen(true)} className="font-medium text-esn hover:underline">
            Change
          </button>
        )}
        <span className="block text-xs text-gray-500">
          In Drive: {place.category} / {place.name}
        </span>
      </p>
    );
  }
  return (
    <details open={!!place} className="group">
      <summary className="cursor-pointer py-1 text-sm font-semibold text-esn">
        {/* A series without a place in Drive is chosen all the same: only the place is missing (2026-12-27). */}
        {place ? "Change event series" : current ? `Event series: ${current.name}` : "Choose event series"}
        {!place && <span className="ml-2 font-normal text-gray-600">{current ? "Choose its place in Drive" : "Sets up the Drive workspace"}</span>}
      </summary>
      <form
        id="series"
        className="mt-3 scroll-mt-4 space-y-3"
        data-testid="series-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            chooseEventSeries,
            {
              event_id: eventId,
              ...(kind === "known" ? { series_id: picked, ...(asksPlace ? { category } : {}) } : { category, name, once: kind === "once" }),
            },
            () => setOpen(false),
            "Saved."
          );
        }}
      >
        {!place && (
          <p className="text-sm text-gray-600">
            Link a previous event to reuse its description and checklist. This also sets the location of your Drive workspace.
          </p>
        )}
        <fieldset className="space-y-1.5 text-sm text-gray-800">
          <legend className="mb-1.5 font-semibold text-gray-900">Did this event run before?</legend>
          {(
            [
              ["known", "Yes, it is a run of …"],
              ["new", "No, but it may come again"],
              ["once", "No, it happens only once"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="radio" name={`${id}-kind`} checked={kind === k} onChange={() => setKind(k)} /> {label}
            </label>
          ))}
        </fieldset>
        {kind === "known" ? (
          <Field
            label="Series"
            htmlFor={`${id}-s`}
            hint={
              chosen?.place ? `In Drive: ${chosen.place.category} / ${chosen.place.name}` : "Brings the last description, the lessons and the folder in Drive"
            }
          >
            <FormatSelect id={`${id}-s`} formats={formats} categories={categories} value={picked} onChange={setPicked} empty="Please choose …" />
          </Field>
        ) : (
          <Field label={kind === "new" ? "Name of the series" : "Name in Drive"} htmlFor={`${id}-n`} hint="Without year or date: “Berlin”, “Pub Quiz”.">
            <Input id={`${id}-n`} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </Field>
        )}
        {asksPlace && (
          <Field
            label="Where in Drive?"
            htmlFor={`${id}-c`}
            hint={`${category}: ${SERIES_HINTS[category]}. The first that fits, from the top.${kind === "once" ? "" : " Asked only once per series."}`}
          >
            <Select id={`${id}-c`} value={category} onChange={(e) => setCategory(e.target.value as SeriesCategory)}>
              {SERIES_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
        )}
        {moves && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="series-moves">
            The event&apos;s folder in Drive moves from {place!.category} / {place!.name} to {target!.category} / {target!.name}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={pending || (kind === "known" ? !picked || (!!place && picked === seriesId) : !name.trim())}>
            {pending ? "Saving…" : "Save series"}
          </Button>
          {place && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          )}
          {error && (
            <span role="alert" className="text-xs text-red-600">
              {error}
            </span>
          )}
        </div>
      </form>
    </details>
  );
}
