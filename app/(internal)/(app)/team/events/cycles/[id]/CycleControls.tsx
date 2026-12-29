"use client";

import { createContext, useContext, useId, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { Tip } from "@/components/Tip";
import type { CycleStatus } from "@/lib/labels";
import { closeForm, confirmAllocation, openForm, runAllocation } from "@/app/actions/planning";
import { setDescriptionDeadline } from "@/app/actions/descriptions";
import { plural } from "@/lib/plural";

/** Volunteer form page: open (with its deadline), close early, reopen. */
export function FormControls({
  cycleId,
  month,
  answers,
  status,
  formLatest,
  standard,
}: {
  cycleId: string;
  /** "December 2026" and the answers so far – named in the confirm dialog. */
  month: string;
  answers: number;
  status: CycleStatus;
  /** The latest allowed deadline (review 2026-10-29 A5): Berlin input value and label. */
  formLatest: { input: string; label: string };
  /** The timeline's closing day (round 2026-11-02) while still ahead: the field starts with it. */
  standard: { input: string; label: string } | null;
}) {
  const { run, pending, error } = useAction();
  const [closes, setCloses] = useState(standard?.input ?? "");
  return (
    <div className="space-y-3">
      {(status === "planning" || status === "form_closed") && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(openForm, { cycle_id: cycleId, closes_at: closes }, undefined, `The volunteer form for ${month} is open – members see it on Home.`);
          }}
        >
          <Field label="Form deadline" htmlFor="form-deadline" hint={`${standard ? `Standard: ${standard.label}. ` : ""}At the latest ${formLatest.label} (the month's first day)`}>
            <Input id="form-deadline" type="datetime-local" value={closes} max={formLatest.input} onChange={(e) => setCloses(e.target.value)} required />
          </Field>
          <Button disabled={pending || !closes}>{status === "planning" ? "Open volunteer form" : "Reopen form"}</Button>
          <OffStandard value={closes} standard={standard} what="Members expect sign-up to close" />
        </form>
      )}
      {status === "form_open" && (
        <ActionButton
          action={closeForm}
          input={{ cycle_id: cycleId }}
          variant="outline"
          size="default"
          confirm={{
            title: `Close the volunteer form for ${month} now?`,
            body: `${plural(answers, "member")} answered so far. Nobody can answer after closing; you can reopen it until the allocation runs.`,
            confirmLabel: "Close the form",
          }}
          done="Volunteer form closed – the allocation is next."
        >
          Close form now
        </ActionButton>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/** What is still open on the roster, in words, for the confirm dialog (lib/rosterBoard.ts rosterGaps). */
export interface Gaps {
  /** Events nobody is on: confirming drops them. */
  dropped: string[];
  /** Events that miss an OC or helpers, and what they miss. */
  short: Array<{ event: string; misses: string }>;
  /** People on two events at the same time. */
  clashes: Array<{ name: string; events: string }>;
}

const AllocationSummary = createContext<[string | null, (summary: string | null) => void]>([null, () => {}]);

/**
 * Keeps what the allocation did: its first run replaces the card with the button by the board, which has the controls
 * in another place, and the message would go with the card.
 */
export function AllocationSummaryProvider({ children }: { children: React.ReactNode }) {
  const state = useState<string | null>(null);
  return <AllocationSummary.Provider value={state}>{children}</AllocationSummary.Provider>;
}

/**
 * Roster page (inside AllocationSummaryProvider): run (or re-run) the allocation, confirm the roster. Confirming
 * with gaps is allowed, as on the server; the button and its dialog say what
 * is open. The messages take a line of their own in the row they are in.
 */
export function AllocationControls({ cycleId, month, status, gaps, byHand = 0 }: { cycleId: string; month: string; status: CycleStatus; gaps?: Gaps; /** Places the Events team filled: a new run loses them. */ byHand?: number }) {
  const { run, pending, error, confirm } = useAction();
  const [summary, setSummary] = useContext(AllocationSummary);
  const tip = useId();
  if (status !== "form_closed" && status !== "allocated") return null;
  const incomplete = !!gaps && gaps.dropped.length + gaps.short.length > 0;
  const blocked = incomplete || !!gaps?.clashes.length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="group/tip relative inline-flex">
          <Button
            variant={status === "form_closed" ? "default" : "outline"}
            size={status === "form_closed" ? "default" : "sm"}
            disabled={pending}
            aria-describedby={status === "allocated" ? tip : undefined}
            onClick={async () => {
              if (
                status === "allocated" &&
                !(await confirm({
                  title: `Run the allocation for ${month} again?`,
                  body: (
                    <>
                      <p>It starts from scratch: it does not only fill the empty places, it places everyone anew from the volunteer form. Only those who brought an idea keep their place on it.</p>
                      <p className="font-semibold text-gray-900">
                        {byHand > 0 ? `${plural(byHand, "place")} you filled by hand ${byHand === 1 ? "is" : "are"} lost, and people you removed can be back.` : "Changes made by hand are lost: people you removed can be back."} This cannot be undone.
                      </p>
                    </>
                  ),
                  confirmLabel: "Re-run allocation",
                  danger: true,
                }))
              )
                return;
              run(runAllocation, { cycle_id: cycleId }, (d) => {
                const r = d as { assignments: number; events: Record<string, { status: string }>; issues: unknown[]; unplaced: number; blocked: number; topChoices: { wished: number; met: number } };
                const st = Object.values(r.events).map((e) => e.status);
                setSummary(
                  [
                    `${r.assignments} assignments`,
                    `${st.filter((s) => s === "staffed").length} staffed`,
                    `${st.filter((s) => s === "understaffed" || s === "no_oc").length} short`,
                    `${st.filter((s) => s === "dropped").length} dropped`,
                    r.topChoices.wished > 0 && `${r.topChoices.met} of ${r.topChoices.wished} top choices met`,
                    `${plural(r.unplaced, "volunteer")} without an event`,
                    r.blocked > 0 && `${plural(r.blocked, "person", "people")} on the blacklist left out – add them by hand to non-crucial events`,
                    r.issues.length > 0 && `${plural(r.issues.length, "person", "people")} from an idea on two overlapping events – place them by hand`,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                );
              });
            }}
          >
            {status === "form_closed" ? "Run allocation" : "Re-run allocation"}
          </Button>
          {status === "allocated" && (
            <Tip id={tip} below end>
              Places everyone anew from the volunteer form. Replaces changes made by hand; asks first.
            </Tip>
          )}
        </span>
        {status === "allocated" && (
          <ActionButton
            action={confirmAllocation}
            input={{ cycle_id: cycleId }}
            size="sm"
            variant={blocked ? "outline" : "success"}
            className={blocked ? "border-amber-500 bg-amber-50 text-amber-900 hover:border-amber-600 hover:bg-amber-100" : undefined}
            confirm={{
              title: blocked ? `Confirm the roster for ${month} as it is?` : `Confirm the roster for ${month}?`,
              body: (
                <>
                  {blocked && gaps && <GapList gaps={gaps} />}
                  <p>Chat spaces are created and everyone sees the roster. Changes afterwards are announced in the Chat spaces.</p>
                </>
              ),
              confirmLabel: blocked ? "Confirm anyway" : "Confirm roster",
              cancelLabel: blocked ? "Back to the roster" : undefined,
              danger: blocked,
            }}
            done="Roster confirmed – Chat spaces are being created."
          >
            {blocked && <TriangleAlert className="h-4 w-4" aria-hidden="true" />}
            {incomplete ? "Confirm incomplete roster" : blocked ? "Confirm with double-bookings" : "Confirm roster"}
          </ActionButton>
        )}
      </div>
      {summary && (
        <Alert tone="success" className="basis-full">
          Allocation done: {summary}
        </Alert>
      )}
      {error && (
        <Alert tone="error" className="basis-full">
          {error}
        </Alert>
      )}
    </>
  );
}

function GapList({ gaps }: { gaps: Gaps }) {
  const part = (title: string, note: string, items: Array<[string, string?]>) =>
    items.length > 0 && (
      <section>
        <h3 className="font-semibold text-gray-900">
          {title} ({items.length})
        </h3>
        <p className="text-xs">{note}</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-gray-800">
          {items.map(([name, what]) => (
            <li key={`${name}${what}`}>
              {name}
              {what && <span className="text-gray-600"> – {what}</span>}
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <div tabIndex={0} role="region" aria-label="What is still open" className="max-h-[45vh] space-y-3 overflow-y-auto whitespace-normal rounded-lg border border-amber-300 bg-amber-50 p-3 focus-visible:outline-2">
      {part("Nobody is on it", "Confirming drops the event.", gaps.dropped.map((e) => [e]))}
      {part("Double-booked", "On two events at the same time; nothing changes that by itself.", gaps.clashes.map((c) => [c.name, c.events]))}
      {part("Still missing people", "The OC decides whether it runs, and members can take the open places.", gaps.short.map((e) => [e.event, e.misses]))}
    </div>
  );
}

/**
 * The month's description deadline while it is ahead: set once the roster
 * is confirmed (events whose description is not submitted by then are
 * cancelled). Once passed, the Descriptions tab shows it as a line.
 */
export function DeadlineControl({
  cycleId,
  status,
  deadline,
  deadlineLabel,
  latest,
  standard,
  canEdit,
}: {
  cycleId: string;
  status: CycleStatus;
  /** Berlin input value ("" when not set). */
  deadline: string;
  deadlineLabel: string | null;
  latest: { input: string; label: string } | null;
  /** The timeline's description day (round 2026-11-02) while still ahead: the field starts with it when no deadline is set. */
  standard: { input: string; label: string } | null;
  canEdit: boolean;
}) {
  const { run, pending, error } = useAction();
  const [value, setValue] = useState(deadline || standard?.input || "");
  if (status !== "confirmed") {
    return (
      <p className="text-sm text-gray-600" data-testid="deadline-not-yet">
        The description deadline is set once the roster is confirmed.
      </p>
    );
  }
  if (!canEdit) return <p className="text-sm text-gray-700">{deadlineLabel ? `Deadline: ${deadlineLabel}` : "No deadline set yet."}</p>;
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(setDescriptionDeadline, { cycle_id: cycleId, deadline: value || null }, undefined, value ? "Description deadline saved." : "Description deadline removed.");
      }}
    >
      <Field
        label="Description deadline (all events of the month)"
        htmlFor="desc-deadline"
        hint={`${standard ? `Standard: ${standard.label}. ` : ""}${latest ? `At the latest ${latest.label} (when the next event starts). ` : ""}Descriptions not submitted by then show as late; you decide whether those events still run. The deadline can be moved later.`}
      >
        <Input id="desc-deadline" type="datetime-local" value={value} max={latest?.input} onChange={(e) => setValue(e.target.value)} />
      </Field>
      <Button variant="outline" disabled={pending}>
        Save deadline
      </Button>
      <OffStandard value={value} standard={standard} what="OCs expect the descriptions to be due" />
      {error && <Alert tone="error" className="w-full">{error}</Alert>}
    </form>
  );
}

/** A note when a deadline field differs from the timeline's standard date (round 2026-11-02). */
function OffStandard({ value, standard, what }: { value: string; standard: { input: string; label: string } | null; what: string }) {
  if (!standard || !value || value === standard.input) return null;
  return (
    <p className="w-full text-xs text-amber-800" data-testid="off-standard">
      Not the standard date – {what.charAt(0).toLowerCase()}{what.slice(1)} on {standard.label}.
    </p>
  );
}
