"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { SeriesHint } from "@/components/SeriesField";
import { FormatSelect } from "@/components/Sorting";
import { TitleSearch } from "@/components/TitleSearch";
import { earlierEvents } from "@/lib/inspiration";
import { usePastEvents } from "@/components/useBackground";
import type { Category, Format } from "@/lib/formats";
import { createInternalEvent } from "@/app/actions/bigEvents";

/**
 * A new internal event (round 2026-12-21): an event for MESA members only –
 * what, when, where, how many people it needs and when the description is
 * due. It starts as a draft only the team sees, like a big event; from there
 * it has the whole event workflow (description, pricing for Finance, a
 * private pretix page, Chat space, attendance, hand-in, Playbook).
 */
export function NewInternalEventForm({ categories, formats }: { categories: Category[]; formats: Format[] }) {
  const past = usePastEvents();
  const earlier = useMemo(() => (past ? earlierEvents(past, formats) : []), [past, formats]);
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", type: "standard", starts: "", ends: "", location: "", ocs: "1", helpers: "2", capacity: "", deadline: "", series: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const pickSeries = (id: string) => {
    const s = formats.find((x) => x.id === id);
    setF((x) => (s ? { ...x, series: id, title: x.title || s.name, type: s.type, location: x.location || s.location || "" } : { ...x, series: "" }));
  };
  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} data-testid="new-internal-event">
        <Plus className="h-4 w-4" aria-hidden="true" /> New internal event
      </Button>
    );
  }
  return (
    <form
      className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6"
      data-testid="new-internal-event-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          createInternalEvent,
          {
            title: f.title,
            format_id: f.series || null,
            type: f.type,
            starts_at: f.starts,
            ends_at: f.ends || null,
            location: f.location,
            ocs_needed: Number(f.ocs),
            helpers_needed: Number(f.helpers),
            capacity: f.capacity ? Number(f.capacity) : null,
            description_deadline: f.deadline || null,
          },
          (data) => router.push(`/team/internal/events/${(data as { id: string }).id}`),
          "Saved as a draft – only the team sees it until you put it on the calendar."
        );
      }}
    >
      <h2 className="text-lg font-semibold">New internal event</h2>
      <Field label="Series" htmlFor="ie-series" hint="Is it a run of an earlier event? Brings its last description, the lessons and the place in Drive">
        <FormatSelect
          id="ie-series"
          formats={formats}
          categories={categories}
          value={f.series}
          like={f.title}
          onChange={pickSeries}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field label="Name" htmlFor="ie-title">
          <TitleSearch
            id="ie-title"
            field={{ value: f.title, onChange: set("title"), required: true }}
            text={f.title}
            options={earlier}
            categories={categories}
            placeholder="Members' Christmas party"
            onPick={(g) => {
              setF((x) => ({ ...x, title: g.name }));
              pickSeries(g.format?.id ?? "");
            }}
          />
        </Field>
        <Field label="Kind" htmlFor="ie-type" hint="Decides which reimbursement rules apply">
          <Select id="ie-type" value={f.type} onChange={set("type")}>
            <option value="standard">Evening or afternoon</option>
            <option value="special">Big party or gala</option>
            <option value="day_trip">Day trip</option>
            <option value="weekend_trip">Weekend away</option>
          </Select>
        </Field>
      </div>
      {!f.series && <SeriesHint title={f.title} category="Internal Events" formats={formats} onPick={pickSeries} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" htmlFor="ie-starts">
          <Input id="ie-starts" type="datetime-local" value={f.starts} onChange={set("starts")} required />
        </Field>
        <Field label="Ends" htmlFor="ie-ends" hint="Optional">
          <Input id="ie-ends" type="datetime-local" value={f.ends} onChange={set("ends")} />
        </Field>
      </div>
      <Field label="Where" htmlFor="ie-location" hint="Optional – the OC can add the address later">
        <Input id="ie-location" value={f.location} onChange={set("location")} placeholder="MESA office / Backstage Werk" />
      </Field>
      <div className="grid grid-cols-3 gap-4">
        <Field label="OCs" htmlFor="ie-ocs">
          <Input id="ie-ocs" type="number" min={1} max={10} value={f.ocs} onChange={set("ocs")} />
        </Field>
        <Field label="Helpers" htmlFor="ie-helpers">
          <Input id="ie-helpers" type="number" min={0} max={50} value={f.helpers} onChange={set("helpers")} />
        </Field>
        <Field label="Participants" htmlFor="ie-capacity">
          <Input id="ie-capacity" type="number" min={1} value={f.capacity} onChange={set("capacity")} placeholder="60" />
        </Field>
      </div>
      <Field label="Description due" htmlFor="ie-deadline" hint="Optional – when the OC's description (and pricing) should be in">
        <Input id="ie-deadline" type="datetime-local" value={f.deadline} onChange={set("deadline")} />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button disabled={pending || !f.title.trim() || !f.starts} data-testid="create-internal-event">
          Create draft
        </Button>
      </div>
    </form>
  );
}
