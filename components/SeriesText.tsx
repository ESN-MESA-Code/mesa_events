"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { saveSeriesText } from "@/app/actions/formats";
import { CONFIG, openGaps, seriesText, type DescriptionFields, type SeriesText } from "@/lib/description/template";
import { plural } from "@/lib/plural";

const AREAS: Array<{ key: "intro" | "program" | "bring" | "important"; label: string; hint?: string; rows: number }> = [
  { key: "intro", label: "Intro", hint: "2–4 sentences", rows: 4 },
  { key: "program", label: "What will happen?", hint: "One point per line", rows: 4 },
  { key: "bring", label: "What should people bring?", hint: "One item per line, with an emoji", rows: 4 },
  { key: "important", label: "Important information", hint: "One point per line; may stay empty", rows: 3 },
];

/**
 * The text a series keeps for new runs (2026-12-27), as a form: opened on the series list, and by "Save as the text for
 * …" on an event's description with that event's words. What is new each time becomes a gap, "[fill in: train time]".
 */
export function SeriesTextForm({ series, initial, exists, removable = false, onDone }: { series: { id: string; name: string }; initial: DescriptionFields; exists: boolean; removable?: boolean; onDone: () => void }) {
  const { run, pending, error, confirm } = useAction();
  const [v, setV] = useState<SeriesText>(() => seriesText(initial));
  const set = (key: keyof SeriesText, value: string | boolean) => setV((x) => ({ ...x, [key]: value }));
  const gaps = Object.values(v).flatMap((x) => openGaps(x));
  const id = `series-text-${series.id}`;
  return (
    <form
      className="space-y-4"
      data-testid="series-text-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(saveSeriesText, { format_id: series.id, fields: v }, onDone, `New ${series.name} events start from this text.`);
      }}
    >
      <p className="rounded-xl bg-esn/[0.05] px-3 py-2 text-sm text-gray-700">
        Date, time, place and price are left out: they come from each event. For anything else that is new each time, write a gap such as{" "}
        <code className="whitespace-nowrap rounded bg-white px-1 py-0.5 text-xs">[fill in: train time]</code>. A description with an open gap cannot be submitted.
      </p>
      <Field label="Are you ready for …?" htmlFor={`${id}-hook`}>
        <Input id={`${id}-hook`} value={v.hook} onChange={(e) => set("hook", e.target.value)} required maxLength={300} />
      </Field>
      {AREAS.map((a) => (
        <Field key={a.key} label={a.label} htmlFor={`${id}-${a.key}`} hint={a.hint}>
          <Textarea id={`${id}-${a.key}`} rows={a.rows} value={v[a.key]} onChange={(e) => set(a.key, e.target.value)} required={a.key === "intro" || a.key === "program"} maxLength={CONFIG.MAX_CHARS} />
        </Field>
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="We can’t wait to …" htmlFor={`${id}-closing`}>
          <Input id={`${id}-closing`} value={v.closing} onChange={(e) => set("closing", e.target.value)} maxLength={300} />
        </Field>
        <Field label="Note after the price" htmlFor={`${id}-note`} hint="e.g. with Deutschlandticket">
          <Input id={`${id}-note`} value={v.priceNote} onChange={(e) => set("priceNote", e.target.value)} maxLength={300} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={v.weather} onChange={(e) => set("weather", e.target.checked)} /> Depends on the weather
      </label>
      <p className="text-xs text-gray-500" data-testid="series-text-gaps">
        {gaps.length ? `${plural(gaps.length, "gap")} for the next organisers: ${gaps.join(", ")}` : "No gaps: the next organisers can use it as it is."}
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={pending}>
          {exists ? "Replace the text" : "Save the text"}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        {removable && exists && (
          <Button
            size="sm"
            type="button"
            variant="ghost"
            className="ml-auto text-red-700"
            disabled={pending}
            onClick={async () => {
              if (await confirm({ title: `Remove the text of ${series.name}?`, body: "New events of this series start from the last published description again. Published descriptions stay as they are.", confirmLabel: "Remove", danger: true }))
                run(saveSeriesText, { format_id: series.id, fields: null }, onDone, "Text removed.");
            }}
          >
            Remove
          </Button>
        )}
      </div>
    </form>
  );
}

/** On an event's description: its words as the text for the next runs. */
export function SeriesTextDialog({ series, fields }: { series: { id: string; name: string; text: DescriptionFields | null; updated: string | null }; fields: DescriptionFields }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The form starts anew from the description each time it opens.
  const [open, setOpen] = useState(0);
  const oldGaps = series.text ? Object.values(seriesText(series.text)).flatMap((x) => openGaps(x)) : [];
  const close = () => {
    dialog.current?.close();
    setOpen(0);
  };
  return (
    <>
      <button
        type="button"
        className="mt-1.5 rounded text-left text-xs font-semibold text-esn hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((n) => n + 1);
          dialog.current?.showModal();
        }}
        data-testid="series-text-open"
      >
        Save as the text for this series
      </button>
      <span className="block text-xs text-gray-500">{series.updated ? `Its text is from ${series.updated}` : "It has no text yet"}</span>
      <dialog
        ref={dialog}
        aria-labelledby="series-text-title"
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-gray-950/40 backdrop:backdrop-blur-[2px]"
        onClose={() => setOpen(0)}
        data-testid="series-text-dialog"
      >
        {open > 0 && (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 id="series-text-title" className="text-lg font-bold tracking-tight">
                  The text for {series.name}
                </h2>
                <p className="text-sm text-gray-500">New events of this series start from it. {series.text ? "It replaces the text there now." : ""}</p>
                {oldGaps.length > 0 && <p className="mt-1 text-sm text-amber-800" data-testid="series-text-old-gaps">The text there now leaves open: {oldGaps.join(", ")}. This event has its own answers in those places – make them gaps again.</p>}
              </div>
              <button type="button" onClick={close} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <SeriesTextForm key={open} series={series} initial={fields} exists={!!series.text} onDone={close} />
          </div>
        )}
      </dialog>
    </>
  );
}
