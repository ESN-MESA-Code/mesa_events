"use client";

import { useState } from "react";
import { ChevronRight, MessageSquareText } from "lucide-react";
import { Alert, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { saveEventReport } from "@/app/actions/esn";
import type { EventReport } from "@/lib/esn/formData";
import { VERDICTS, type Verdict } from "@/lib/playbook";
import { cn } from "@/lib/utils";

/**
 * The report and the debrief after the event, one form – the hand-in's last
 * step (2026-12-21, later; the debrief was on the Playbook tab). The first
 * part is what ESN Activities asks about the outcome (brief 2026-10-29, B):
 * participants (the signed-off attendance list) and organisers (OC and
 * helpers) are counted by the database (round 2026-12-20), the goal set in
 * the description is shown with "reached". The second part is for the next
 * team that runs the event: they read it on the Playbook.
 */
export function EventReportForm({
  eventId,
  report,
  signedOff,
  goal,
  comments = [],
  helpersNeeded,
}: {
  eventId: string;
  report: EventReport | null;
  /** Whether the attendance list is signed off: the participants come from it. */
  signedOff: boolean;
  /** The goal from the description's ESN Activities stage; empty = none written. */
  goal: string;
  /** "What could be better?" from participants (the OC and the Board only). */
  comments?: string[];
  helpersNeeded: number;
}) {
  const { run, pending, error, setError } = useAction();
  const [saved, setSaved] = useState(false);
  const [usedComments, setUsedComments] = useState<number[]>([]);
  const [v, setV] = useState({
    reached: report?.goals_reached ?? true,
    wentWell: report?.went_well ?? "",
    better: report?.could_be_better ?? "",
    accessNeeds: report?.access_needs ?? false,
    accessNote: report?.access_note ?? "",
    verdict: (VERDICTS.some((o) => o.value === report?.verdict) ? report!.verdict : null) as Verdict | null,
    recommendations: report?.recommendations ?? "",
    helpers: report?.helpers_recommended ?? null,
    contacts: report?.contacts ?? "",
    money: report?.money_note ?? "",
  });
  type Text = "wentWell" | "better" | "accessNote" | "recommendations" | "contacts" | "money";
  const set = (k: Text) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const flip = (k: "reached" | "accessNeeds") => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.checked }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const problems = [
      !signedOff && "Sign off the attendance list first – the participants come from it.",
      !v.wentWell.trim() && "Tell us in 1–2 sentences what went well.",
    ].filter(Boolean);
    if (problems.length) return setError(problems.join(" "));
    run(
      saveEventReport,
      {
        event_id: eventId,
        goals_reached: v.reached,
        went_well: v.wentWell,
        could_be_better: v.better,
        access_needs: v.accessNeeds,
        access_note: v.accessNeeds ? v.accessNote : "",
        verdict: v.verdict,
        recommendations: v.recommendations,
        helpers_recommended: v.helpers,
        contacts: v.contacts,
        money_note: v.money,
      },
      () => setSaved(true)
    );
  }

  const unused = comments.map((c, i) => ({ c, i })).filter(({ i }) => !usedComments.includes(i));

  const extras = v.helpers !== null || !!v.contacts.trim() || !!v.money.trim();

  return (
    <form className="space-y-8" onSubmit={submit} data-testid="event-report-form">
      {!signedOff && (
        <Alert tone="warning" data-testid="report-needs-list">
          Sign off the attendance list first – the participants come from it.
        </Alert>
      )}

      <div role="group" aria-labelledby="rep-part-1" className="space-y-4">
        <Section id="rep-part-1" n={1} title="How it went" sub="For ESN Activities – with the participants from the attendance list and the team." />
        <div className="space-y-2" data-testid="report-goal">
          {goal.trim() && (
            <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
              <span className="block text-xs font-medium text-gray-500">The goal of the event (from the description)</span>“{goal.trim()}”
            </p>
          )}
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" className="h-4 w-4 accent-[#303783]" checked={v.reached} onChange={flip("reached")} /> {goal.trim() ? "This goal was reached" : "The goals of the event were reached"}
          </label>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="What went well?" htmlFor="rep-well" hint="1–2 sentences – shown publicly on ESN Activities.">
            <Textarea id="rep-well" rows={3} value={v.wentWell} onChange={set("wentWell")} maxLength={1000} required />
          </Field>
          <Field label="What went wrong or could be better?" htmlFor="rep-better" hint="Optional · only the team reads it: late bookings, too few helpers, no-shows …">
            <Textarea id="rep-better" rows={3} value={v.better} onChange={set("better")} maxLength={2000} />
          </Field>
        </div>
        {unused.length > 0 && (
          <div className="rounded-xl bg-gray-50 p-3" data-testid="participant-comments">
            <p className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
              <MessageSquareText className="h-3.5 w-3.5 text-esn" aria-hidden="true" />
              Participants said (only you and the Board see these) – add a point to “could be better”:
            </p>
            <ul className="mt-2 space-y-1.5">
              {unused.slice(0, 8).map(({ c, i }) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="min-w-0 flex-1 whitespace-pre-line break-words text-gray-800">“{c}”</span>
                  <button
                    type="button"
                    className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-esn hover:bg-esn/10"
                    onClick={() => {
                      setUsedComments((u) => [...u, i]);
                      setV((x) => ({ ...x, better: [x.better.trim(), `Participants: ${c.trim()}`].filter(Boolean).join("\n") }));
                    }}
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-800">
            <input type="checkbox" className="h-4 w-4 accent-[#303783]" checked={v.accessNeeds} onChange={flip("accessNeeds")} /> People with accessibility needs took part
          </label>
          {v.accessNeeds && (
            <Field label="How many, and what did you do for them?" htmlFor="rep-access" hint="No names or health details.">
              <Input id="rep-access" value={v.accessNote} onChange={set("accessNote")} maxLength={1000} />
            </Field>
          )}
        </div>
      </div>

      <div role="group" aria-labelledby="rep-part-2" className="space-y-4 border-t border-gray-100 pt-6" data-testid="debrief">
        <Section id="rep-part-2" n={2} title="For the next team" sub="Whoever runs this event again reads it first, on the Playbook. Honest and concrete – no participant names." />
        <div>
          <p className="mb-2 text-sm font-medium text-gray-800" id="rep-verdict">
            Would you run it again?
          </p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="rep-verdict">
            {VERDICTS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={v.verdict === o.value}
                onClick={() => setV((x) => ({ ...x, verdict: x.verdict === o.value ? null : o.value }))}
                className={cn("rounded-lg border px-3 py-2 text-sm font-medium transition-colors", v.verdict === o.value ? "border-esn bg-esn text-white" : "border-gray-200 bg-white text-gray-700 hover:border-esn/40")}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <Field label="What should the next team do differently?" htmlFor="rep-rec" hint="The most useful part: what to book earlier, what to change, what to skip.">
          <Textarea id="rep-rec" rows={3} value={v.recommendations} onChange={set("recommendations")} maxLength={2000} />
        </Field>
        <details className="group rounded-xl border border-gray-200" open={extras} data-testid="debrief-more">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-sm font-medium text-gray-800 [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-90" aria-hidden="true" />
            Team size, contacts and money
            <span className="font-normal text-gray-500">· optional</span>
          </summary>
          <div className="grid gap-4 border-t border-gray-100 p-4 md:grid-cols-3">
            <Field label="Helpers it takes" htmlFor="rep-helpers" hint={`Planned this time: ${helpersNeeded}.`}>
              <Input
                id="rep-helpers"
                type="number"
                min={0}
                max={50}
                placeholder="–"
                value={v.helpers ?? ""}
                onChange={(e) => setV((x) => ({ ...x, helpers: e.target.value === "" ? null : Math.max(0, Math.min(50, Math.round(Number(e.target.value)))) }))}
              />
            </Field>
            <Field label="Contacts & bookings" htmlFor="rep-contacts" hint="Who to ask at the venue, how to book, how early.">
              <Textarea id="rep-contacts" rows={2} value={v.contacts} onChange={set("contacts")} maxLength={1000} />
            </Field>
            <Field label="Money" htmlFor="rep-money" hint="Deposits, group prices, what was too expensive.">
              <Textarea id="rep-money" rows={2} value={v.money} onChange={set("money")} maxLength={1000} />
            </Field>
          </div>
        </details>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-5">
        <Button disabled={pending || !signedOff}>{pending ? "Saving…" : report ? "Update the report" : "Save the report"}</Button>
        {saved && !error && <span className="text-sm text-emerald-700">Thanks! Report and debrief saved.</span>}
        {error && (
          <Alert tone="error" className="basis-full">
            {error}
          </Alert>
        )}
      </div>
    </form>
  );
}

/** A numbered part of the form: the same look for both. */
function Section({ id, n, title, sub }: { id: string; n: number; title: string; sub: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-esn/10 text-xs font-bold text-esn" aria-hidden="true">
        {n}
      </span>
      <span>
        <span id={id} className="block font-semibold text-gray-900">
          {title}
        </span>
        <span className="block text-xs text-gray-500">{sub}</span>
      </span>
    </div>
  );
}
