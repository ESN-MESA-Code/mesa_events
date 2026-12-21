"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, Check, ClipboardCheck, Lightbulb, MessageSquareText, Package, Plus, Sparkles, ThumbsDown, ThumbsUp, Timer, Trash2 } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { savePlaybook } from "@/app/actions/playbook";
import { LEAD_TIMES, VERDICTS, leadLabel, prepDueDate, prepState, type Material, type Playbook, type PrepStep, type PrepState } from "@/lib/playbook";
import { cn } from "@/lib/utils";

type Props = {
  eventId: string;
  startsAt: string;
  /** Today in Berlin ("2026-12-21"). */
  today: string;
  /** Before the start: the prep list first. After: the debrief first. */
  phase: "before" | "after";
  canEdit: boolean;
  initial: Playbook;
  exists: boolean;
  lastEditedBy: string | null;
  /** The hand-in report, to start the debrief from. */
  report: { went_well: string; could_be_better: string } | null;
  /** "What could be better?" from participants (the OC and the Board only). */
  comments: string[];
  /** Purchases from the receipts not on the materials list yet. */
  suggestions: { name: string; note: string }[];
  /** An earlier run whose lists can be taken over (only while this run has none). */
  source: { eventId: string; label: string; materials: Material[]; prep: PrepStep[] } | null;
  helpersNeeded: number;
};

const STATE_STYLE: Record<PrepState, { chip: string; label: (due: string) => string }> = {
  done: { chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", label: () => "Done" },
  late: { chip: "bg-red-50 text-red-700 ring-red-200", label: (d) => `Was due ${d}` },
  now: { chip: "bg-amber-50 text-amber-900 ring-amber-200", label: (d) => `Due ${d}` },
  later: { chip: "bg-gray-50 text-gray-600 ring-gray-200", label: (d) => d },
};

/** "2026-12-01" → "Tue 1 Dec" (no time zone question: a plain day). */
function shortDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function PlaybookEditor(props: Props) {
  const { eventId, startsAt, today, phase, canEdit, initial, exists, report, comments, suggestions, source, helpersNeeded } = props;
  // A new debrief starts from the hand-in report (the OC wrote it days ago; no need to type it twice).
  const prefilled = phase === "after" && !initial.went_well && !initial.went_wrong && !!report && (!!report.went_well || !!report.could_be_better);
  const start: Playbook = prefilled ? { ...initial, went_well: report!.went_well, went_wrong: report!.could_be_better } : initial;
  const [v, setV] = useState<Playbook>(start);
  const [saved, setSaved] = useState<Playbook>(initial);
  const [usedSuggestions, setUsedSuggestions] = useState<string[]>([]);
  const [usedComments, setUsedComments] = useState<number[]>([]);
  const { run, pending, error } = useAction();
  const dirty = useMemo(() => JSON.stringify(v) !== JSON.stringify(saved), [v, saved]);

  function save(next: Playbook = v, done = "Playbook saved.") {
    run(
      savePlaybook,
      {
        event_id: eventId,
        verdict: next.verdict,
        went_well: next.went_well,
        went_wrong: next.went_wrong,
        recommendations: next.recommendations,
        materials: next.materials.filter((m) => m.name.trim()),
        prep: next.prep.filter((p) => p.task.trim()),
        helpers_recommended: next.helpers_recommended,
        contacts: next.contacts,
        money_note: next.money_note,
        copied_from: next.copied_from,
      },
      () => setSaved(next),
      done
    );
  }
  const set = <K extends keyof Playbook>(k: K, value: Playbook[K]) => setV((x) => ({ ...x, [k]: value }));
  // A tick saves at once (people tick on the go, often on a phone).
  function tick(next: Playbook) {
    setV(next);
    save(next, "");
  }

  const prepSorted = v.prep.map((p, i) => ({ p, i })).sort((a, b) => b.p.lead_days - a.p.lead_days || a.i - b.i);
  const prepDone = v.prep.filter((p) => p.done).length;
  const ready = v.materials.filter((m) => m.ready).length;

  const takeOver = source && canEdit && (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-esn/25 bg-esn/[0.04] px-4 py-3.5" data-testid="take-over">
      <ArrowDownToLine className="h-5 w-5 shrink-0 text-esn" aria-hidden="true" />
      <p className="min-w-[14rem] flex-1 text-sm text-gray-800">
        <span className="font-semibold text-gray-900">Start from the last run&apos;s lists?</span> {source.label} left {source.prep.length} prep steps and {source.materials.length} materials. They become this event&apos;s checklist – nothing ticked yet.
      </p>
      <Button
        size="sm"
        disabled={pending}
        onClick={() => {
          const next = { ...v, materials: source.materials.map((m) => ({ ...m, ready: false })), prep: source.prep.map((p) => ({ ...p, done: false })), copied_from: source.eventId };
          setV(next);
          save(next, "Lists taken over – tick them off as you go.");
        }}
      >
        Take over the lists
      </Button>
    </div>
  );

  const prepPanel = (
    <section aria-label="Prep work" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="prep">
      <header className="mb-3 flex flex-wrap items-baseline gap-x-2">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <Timer className="h-4 w-4 text-esn" aria-hidden="true" />
          Prep work
        </h2>
        {v.prep.length > 0 && (
          <span className="text-sm tabular-nums text-gray-500">
            {prepDone}/{v.prep.length} done
          </span>
        )}
        <span className="basis-full text-xs text-gray-500">
          {phase === "before" ? "Each step with how long before the event it starts – the dates follow this event's day." : "Fix what started too late, add what was missing – the next team gets this list."}
        </span>
      </header>
      {v.prep.length === 0 && <p className="py-3 text-sm text-gray-500">No steps yet. Booking a room, buying supplies, asking for a cash box – what has to happen before the day?</p>}
      <ul className="divide-y divide-gray-100">
        {prepSorted.map(({ p, i }) => {
          const due = prepDueDate(startsAt, p.lead_days);
          const state = phase === "before" ? prepState(p, startsAt, today) : null;
          return (
            <li key={i} className="flex flex-wrap items-center gap-2 py-2" data-testid="prep-step">
              {phase === "before" && (
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-[#303783]"
                  aria-label={`Done: ${p.task || "step"}`}
                  checked={p.done}
                  disabled={!canEdit || pending}
                  onChange={(e) => tick({ ...v, prep: v.prep.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)) })}
                />
              )}
              <Input
                aria-label="Step"
                value={p.task}
                disabled={!canEdit}
                maxLength={300}
                placeholder="e.g. Reserve the tables at the bar"
                onChange={(e) => set("prep", v.prep.map((x, j) => (j === i ? { ...x, task: e.target.value } : x)))}
                className={cn("min-w-[12rem] flex-1", p.done && phase === "before" && "text-gray-500 line-through")}
              />
              <Select
                aria-label="When"
                value={p.lead_days}
                disabled={!canEdit}
                onChange={(e) => set("prep", v.prep.map((x, j) => (j === i ? { ...x, lead_days: Number(e.target.value) } : x)))}
                className="w-40"
              >
                {[...LEAD_TIMES.map((l) => l.days), ...(LEAD_TIMES.some((l) => l.days === p.lead_days) ? [] : [p.lead_days])].map((d) => (
                  <option key={d} value={d}>
                    {leadLabel(d)}
                  </option>
                ))}
              </Select>
              {state && (
                <span className={cn("w-32 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium ring-1 ring-inset", STATE_STYLE[state].chip)}>
                  {STATE_STYLE[state].label(shortDay(due))}
                </span>
              )}
              {canEdit && (
                <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label={`Remove ${p.task || "step"}`} onClick={() => set("prep", v.prep.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => set("prep", [...v.prep, { task: "", lead_days: 7, done: false }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a step
        </Button>
      )}
    </section>
  );

  const materialsPanel = (
    <section aria-label="Materials" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="materials">
      <header className="mb-3 flex flex-wrap items-baseline gap-x-2">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <Package className="h-4 w-4 text-esn" aria-hidden="true" />
          Materials
        </h2>
        {v.materials.length > 0 && phase === "before" && (
          <span className="text-sm tabular-nums text-gray-500">
            {ready}/{v.materials.length} ready
          </span>
        )}
        <span className="basis-full text-xs text-gray-500">{phase === "before" ? "What to bring or buy. Tick it when it is packed." : "What you needed – and what you wish you had brought."}</span>
      </header>
      {v.materials.length === 0 && <p className="py-3 text-sm text-gray-500">Nothing listed yet.</p>}
      <ul className="divide-y divide-gray-100">
        {v.materials.map((m, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 py-2" data-testid="material">
            {phase === "before" && (
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-[#303783]"
                aria-label={`Ready: ${m.name || "item"}`}
                checked={m.ready}
                disabled={!canEdit || pending}
                onChange={(e) => tick({ ...v, materials: v.materials.map((x, j) => (j === i ? { ...x, ready: e.target.checked } : x)) })}
              />
            )}
            <Input aria-label="Amount" value={m.qty} disabled={!canEdit} maxLength={40} placeholder="Qty" onChange={(e) => set("materials", v.materials.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} className="w-16" />
            <Input
              aria-label="Material"
              value={m.name}
              disabled={!canEdit}
              maxLength={200}
              placeholder="e.g. Name tags"
              onChange={(e) => set("materials", v.materials.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              className={cn("min-w-[9rem] flex-1", m.ready && phase === "before" && "text-gray-500 line-through")}
            />
            <Input aria-label="Where from, note" value={m.note} disabled={!canEdit} maxLength={300} placeholder="Where from / note" onChange={(e) => set("materials", v.materials.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} className="min-w-[9rem] flex-1" />
            {canEdit && (
              <button type="button" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label={`Remove ${m.name || "item"}`} onClick={() => set("materials", v.materials.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => set("materials", [...v.materials, { name: "", qty: "", note: "", ready: false }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add a material
        </Button>
      )}
      {canEdit && suggestions.filter((s) => !usedSuggestions.includes(s.name)).length > 0 && (
        <div className="mt-3 rounded-xl bg-gray-50 p-3" data-testid="material-suggestions">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
            <Sparkles className="h-3.5 w-3.5 text-esn" aria-hidden="true" />
            From this event&apos;s receipts – add what the next team needs too:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {suggestions
              .filter((s) => !usedSuggestions.includes(s.name))
              .map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-800 hover:border-esn/40 hover:text-esn"
                  onClick={() => {
                    setUsedSuggestions((u) => [...u, s.name]);
                    set("materials", [...v.materials, { name: s.name, qty: "", note: s.note, ready: false }]);
                  }}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {s.name}
                </button>
              ))}
          </div>
        </div>
      )}
    </section>
  );

  const unusedComments = comments.map((c, i) => ({ c, i })).filter(({ i }) => !usedComments.includes(i));
  const debrief = (
    <section aria-label="Debrief" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="debrief">
      <header className="mb-4">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <ClipboardCheck className="h-4 w-4 text-esn" aria-hidden="true" />
          Debrief for the next team
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">Organisers who run this event again read this first. Be honest and concrete – no participant names.</p>
      </header>
      {prefilled && (
        <Alert tone="info" className="mb-4" data-testid="prefilled">
          Started from your hand-in report – add what only the team needs to know.
        </Alert>
      )}
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-gray-800">Would you run it again?</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {VERDICTS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={v.verdict === o.value}
                disabled={!canEdit}
                onClick={() => set("verdict", v.verdict === o.value ? null : o.value)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                  v.verdict === o.value ? "border-esn bg-esn text-white" : "border-gray-200 bg-white text-gray-700 hover:border-esn/40"
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="What went well?" htmlFor="pb-well" hint="Keep doing this.">
            <div className="relative">
              <ThumbsUp className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-emerald-600" aria-hidden="true" />
              <Textarea id="pb-well" rows={5} className="pl-9" value={v.went_well} disabled={!canEdit} maxLength={2000} onChange={(e) => set("went_well", e.target.value)} />
            </div>
          </Field>
          <Field label="What went wrong or could be better?" htmlFor="pb-wrong" hint="Late bookings, too few helpers, the wrong place, no-shows …">
            <div className="relative">
              <ThumbsDown className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-red-600" aria-hidden="true" />
              <Textarea id="pb-wrong" rows={5} className="pl-9" value={v.went_wrong} disabled={!canEdit} maxLength={2000} onChange={(e) => set("went_wrong", e.target.value)} />
            </div>
          </Field>
        </div>
        {canEdit && unusedComments.length > 0 && (
          <div className="rounded-xl bg-gray-50 p-3" data-testid="participant-comments">
            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
              <MessageSquareText className="h-3.5 w-3.5 text-esn" aria-hidden="true" />
              Participants said (only you and the Board see these) – add a point to the notes:
            </p>
            <ul className="mt-2 space-y-1.5">
              {unusedComments.slice(0, 8).map(({ c, i }) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="min-w-0 flex-1 whitespace-pre-line break-words text-gray-800">“{c}”</span>
                  <button
                    type="button"
                    className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-esn hover:bg-esn/10"
                    onClick={() => {
                      setUsedComments((u) => [...u, i]);
                      set("went_wrong", [v.went_wrong.trim(), `Participants: ${c.trim()}`].filter(Boolean).join("\n"));
                    }}
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Field label="What should the next team do differently?" htmlFor="pb-rec" hint="The most useful part: concrete tips – what to book earlier, what to change, what to skip.">
          <div className="relative">
            <Lightbulb className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-esn" aria-hidden="true" />
            <Textarea id="pb-rec" rows={4} className="pl-9" value={v.recommendations} disabled={!canEdit} maxLength={2000} onChange={(e) => set("recommendations", e.target.value)} />
          </div>
        </Field>
      </div>
    </section>
  );

  const more = (
    <section aria-label="Good to know" className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6" data-testid="more-notes">
      <h2 className="mb-3 font-semibold text-gray-900">Good to know</h2>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Helpers it takes" htmlFor="pb-helpers" hint={`Planned this time: ${helpersNeeded}.`}>
          <Input
            id="pb-helpers"
            type="number"
            min={0}
            max={50}
            value={v.helpers_recommended ?? ""}
            disabled={!canEdit}
            placeholder="–"
            onChange={(e) => set("helpers_recommended", e.target.value === "" ? null : Math.max(0, Math.min(50, Math.round(Number(e.target.value)))))}
          />
        </Field>
        <Field label="Contacts & bookings" htmlFor="pb-contacts" hint="Who to ask at the venue, how to book, how early.">
          <Textarea id="pb-contacts" rows={3} value={v.contacts} disabled={!canEdit} maxLength={1000} onChange={(e) => set("contacts", e.target.value)} />
        </Field>
        <Field label="Money" htmlFor="pb-money" hint="Deposits, group prices, what was too expensive.">
          <Textarea id="pb-money" rows={3} value={v.money_note} disabled={!canEdit} maxLength={1000} onChange={(e) => set("money_note", e.target.value)} />
        </Field>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      {phase === "before" ? (
        <>
          {takeOver}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {prepPanel}
            {materialsPanel}
          </div>
          {more}
        </>
      ) : (
        <>
          {debrief}
          {takeOver}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {prepPanel}
            {materialsPanel}
          </div>
          {more}
        </>
      )}
      {canEdit && (
        <div data-page-bottom-bar className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-card backdrop-blur" data-testid="playbook-save">
          <p className="min-w-0 flex-1 text-sm text-gray-600">
            {error ? (
              <span className="text-red-700">{error}</span>
            ) : dirty ? (
              "Unsaved changes."
            ) : exists || saved !== initial ? (
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Saved{props.lastEditedBy && saved === initial ? ` · last by ${props.lastEditedBy}` : ""}
              </span>
            ) : (
              "Nothing saved yet."
            )}
          </p>
          <Button disabled={pending || !dirty} onClick={() => save()}>
            {pending ? "Saving…" : "Save the playbook"}
          </Button>
        </div>
      )}
    </div>
  );
}
