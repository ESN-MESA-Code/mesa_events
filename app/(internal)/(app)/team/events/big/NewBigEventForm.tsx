"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { NO_SERIES, SeriesField, seriesInput } from "@/components/SeriesField";
import { TitleSearch } from "@/components/TitleSearch";
import { earlierEvents } from "@/lib/inspiration";
import { usePastEvents } from "@/components/useBackground";
import type { EventType } from "@/lib/labels";
import type { Category, Format } from "@/lib/formats";
import { createBigEvent } from "@/app/actions/bigEvents";

/**
 * A weekend trip or special event, made outside the month's schedule
 * (round 2026-12-20): what, when, where, how many people it needs and when
 * the description is due. It starts as a draft only the team sees.
 */
export function NewBigEventForm({ categories, formats }: { categories: Category[]; formats: Format[] }) {
  const past = usePastEvents();
  const earlier = useMemo(() => (past ? earlierEvents(past, formats) : []), [past, formats]);
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", type: "weekend_trip", starts: "", ends: "", location: "", ocs: "2", helpers: "2", capacity: "", deadline: "" });
  const [series, setSeries] = useState(NO_SERIES);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const pickSeries = (next: typeof NO_SERIES) => {
    const s = next.formatId !== series.formatId ? formats.find((x) => x.id === next.formatId) : undefined;
    setSeries(next);
    if (s) setF((x) => ({ ...x, title: x.title || s.name, type: ["weekend_trip", "special"].includes(s.type) ? s.type : x.type, location: x.location || s.location || "" }));
  };

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} data-testid="new-big-event">
        <Plus className="h-4 w-4" aria-hidden="true" /> New big event
      </Button>
    );
  }
  return (
    <form
      className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6"
      data-testid="new-big-event-form"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          createBigEvent,
          {
            title: f.title,
            ...seriesInput(series),
            type: f.type,
            starts_at: f.starts,
            ends_at: f.ends || null,
            location: f.location,
            ocs_needed: Number(f.ocs),
            helpers_needed: Number(f.helpers),
            capacity: f.capacity ? Number(f.capacity) : null,
            description_deadline: f.deadline || null,
          },
          (data) => router.push(`/team/events/big/${(data as { id: string }).id}`),
          "Saved as a draft – only the team sees it until you put it on the calendar."
        );
      }}
    >
      <h2 className="text-lg font-semibold">New big event</h2>
      <SeriesField
        id="be-series"
        formats={formats}
        categories={categories}
        value={series}
        event={{ title: f.title, type: f.type as EventType, startsAt: f.starts, endsAt: f.ends, categoryId: "" }}
        onChange={pickSeries}
      />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field label="Name" htmlFor="be-title">
          <TitleSearch
            id="be-title"
            field={{ value: f.title, onChange: set("title"), required: true }}
            text={f.title}
            options={earlier}
            categories={categories}
            placeholder="Weekend in Prague"
            onPick={(g) => {
              setF((x) => ({ ...x, title: g.name }));
              pickSeries({ formatId: g.format?.id ?? "", place: "" });
            }}
          />
        </Field>
        <Field label="Kind" htmlFor="be-type">
          <Select id="be-type" value={f.type} onChange={set("type")}>
            <option value="weekend_trip">Weekend trip</option>
            <option value="special">Special event (party, gala …)</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" htmlFor="be-starts">
          <Input id="be-starts" type="datetime-local" value={f.starts} onChange={set("starts")} required />
        </Field>
        <Field label="Ends" htmlFor="be-ends" hint="Optional – the trip's last day">
          <Input id="be-ends" type="datetime-local" value={f.ends} onChange={set("ends")} />
        </Field>
      </div>
      <Field label="Where" htmlFor="be-location" hint="Optional – the OC can add the address later">
        <Input id="be-location" value={f.location} onChange={set("location")} placeholder="Prague / Backstage Werk" />
      </Field>
      <div className="grid grid-cols-3 gap-4">
        <Field label="OCs" htmlFor="be-ocs">
          <Input id="be-ocs" type="number" min={1} max={10} value={f.ocs} onChange={set("ocs")} />
        </Field>
        <Field label="Helpers" htmlFor="be-helpers">
          <Input id="be-helpers" type="number" min={0} max={50} value={f.helpers} onChange={set("helpers")} />
        </Field>
        <Field label="Participants" htmlFor="be-capacity">
          <Input id="be-capacity" type="number" min={1} value={f.capacity} onChange={set("capacity")} placeholder="40" />
        </Field>
      </div>
      <Field label="Description due" htmlFor="be-deadline" hint="Big events are advertised early – usually some weeks before">
        <Input id="be-deadline" type="datetime-local" value={f.deadline} onChange={set("deadline")} />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button disabled={pending || !f.title.trim() || !f.starts} data-testid="create-big-event">
          Create draft
        </Button>
      </div>
    </form>
  );
}
