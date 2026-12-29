"use client";

import { useState } from "react";
import Link from "@/components/Link";
import { Bus, Check, Mail, PartyPopper } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Textarea } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { answerBigEventCall, withdrawBigEventAnswer } from "@/app/actions/bigEvents";
import { callOpen, WANTS_LABEL, type OpenCallForMe, type Wants } from "@/lib/bigEvents";
import { cn } from "@/lib/utils";

/** One call: the event, what the Events team looks for, and the member's answer. */
export function BigCallCard({ c, now, when, closes }: { c: OpenCallForMe; now: number; when: string; closes: string | null }) {
  const open = callOpen(c.call, now);
  const answered = c.myAnswer && c.myAnswer.status !== "withdrawn" ? c.myAnswer : null;
  const [editing, setEditing] = useState(false);
  const [wants, setWants] = useState<Wants>(answered?.wants ?? "either");
  const [note, setNote] = useState(answered?.note ?? "");
  const { run, pending, error } = useAction();
  const Icon = c.event.type === "weekend_trip" ? Bus : PartyPopper;

  return (
    <Card className="overflow-hidden" data-testid="big-call-card">
      <div className="flex gap-4 p-5 sm:p-6">
        <span className={cn("hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl sm:flex", c.event.type === "weekend_trip" ? "bg-esn/[0.07] text-esn" : "bg-fuchsia-50 text-fuchsia-700")} aria-hidden="true">
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/events/${c.event.id}`} className="text-lg font-semibold text-gray-900 hover:text-esn">
                {c.event.title}
              </Link>
              {c.invited && (
                <Badge tone="purple">
                  <Mail className="h-3 w-3" aria-hidden="true" /> You&apos;re invited
                </Badge>
              )}
            </div>
            <p className="text-sm text-gray-500">
              {when}
              {c.event.location && ` · ${c.event.location}`}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Needs {c.event.ocs_needed} {c.event.ocs_needed === 1 ? "OC" : "OCs"} and {c.event.helpers_needed} {c.event.helpers_needed === 1 ? "helper" : "helpers"}
              {open && closes ? ` · answers until ${closes}` : ""}
            </p>
          </div>
          {c.call.message && <p className="whitespace-pre-line rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700">{c.call.message}</p>}

          {c.onTeam ? (
            <Alert tone="success">
              <Check className="mr-1 inline h-4 w-4" aria-hidden="true" />
              You&apos;re on the team – see you there!
            </Alert>
          ) : answered?.status === "not_picked" ? (
            <p className="text-sm text-gray-600">The Events team picked others this time – thank you for offering!</p>
          ) : answered && !editing ? (
            <div className="flex flex-wrap items-center gap-2" data-testid="big-call-answered">
              <Badge tone="blue">You offered to help {WANTS_LABEL[answered.wants]}</Badge>
              <span className="text-xs text-gray-500">The Events team will let you know.</span>
              {open && (
                <span className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                    Change
                  </Button>
                  <ActionButton action={withdrawBigEventAnswer} input={{ event_id: c.event.id }} variant="ghost" done="Withdrawn." confirm="Take back your offer to help?">
                    Withdraw
                  </ActionButton>
                </span>
              )}
            </div>
          ) : open ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(answerBigEventCall, { event_id: c.event.id, wants, note }, () => setEditing(false), "Thanks! The Events team sees your offer.");
              }}
            >
              <div className="flex flex-wrap gap-1 rounded-lg bg-gray-200/70 p-0.5 text-sm sm:inline-flex" role="radiogroup" aria-label="I'd like to help">
                {(["either", "oc", "helper"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    role="radio"
                    aria-checked={wants === w}
                    onClick={() => setWants(w)}
                    className={cn("flex-1 rounded-md px-3 py-1.5 font-medium whitespace-nowrap", wants === w ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700")}
                    data-testid={`big-wants-${w}`}
                  >
                    {w === "either" ? "Either" : w === "oc" ? "As OC" : "As helper"}
                  </button>
                ))}
              </div>
              <Field label="A note for the organisers" htmlFor={`note-${c.event.id}`} hint="Optional – why you, what you bring (languages, a driving licence …)">
                <Textarea id={`note-${c.event.id}`} rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
              </Field>
              {error && <Alert tone="error">{error}</Alert>}
              <div className="flex gap-2">
                <Button disabled={pending} data-testid="big-call-answer">
                  I&apos;d like to help
                </Button>
                {editing && (
                  <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <p className="text-sm text-gray-500">The call has closed.</p>
          )}
        </div>
      </div>
    </Card>
  );
}
