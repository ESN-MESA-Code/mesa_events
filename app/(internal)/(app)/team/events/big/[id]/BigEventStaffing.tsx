"use client";

import { useMemo, useState } from "react";
import { CalendarCheck, CalendarPlus, Check, Megaphone, Search, UserPlus, Users, X } from "lucide-react";
import { Alert, Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Field, Input, Label, Textarea } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { assign, unassign } from "@/app/actions/planning";
import {
  closeBigEventCall,
  decideBigEventAnswer,
  inviteToBigEvent,
  openBigEventCall,
  setBigEventDeadline,
  setBigEventStage,
} from "@/app/actions/bigEvents";
import { callOpen, WANTS_LABEL, type AnswerStatus, type BigCall, type CallAudience, type Wants } from "@/lib/bigEvents";
import { BUDGET_STATUS, type BudgetStatus } from "@/lib/eventPlanning";
import { cn } from "@/lib/utils";

interface Person {
  id: string;
  name: string;
  email: string;
}

interface Props {
  canEdit: boolean;
  now: number;
  event: {
    id: string;
    status: string;
    ocsNeeded: number;
    helpersNeeded: number;
    deadline: string;
    deadlineText: string | null;
    startsAt: string;
    chatUrl: string | null;
    budget: string | null;
  };
  team: { id: string; profileId: string; role: "oc" | "helper"; name: string }[];
  call: (BigCall & { closesInput: string; closesText: string | null }) | null;
  invites: { profileId: string; name: string }[];
  answers: { profileId: string; name: string; wants: Wants; note: string; status: AnswerStatus; when: string; decidedBy: string | null }[];
  people: Person[];
}

/**
 * The Events team runs a big event's staffing here (round 2026-12-20):
 * stage, deadline, the team, the call and the answers. Everything is an
 * existing action; the database checks again.
 */
export function BigEventStaffing({ canEdit, now, event, team, call, invites, answers, people }: Props) {
  const onTeam = new Set(team.map((t) => t.profileId));
  const ocs = team.filter((t) => t.role === "oc");
  const helpers = team.filter((t) => t.role === "helper");
  const waiting = answers.filter((a) => a.status === "applied");
  const decided = answers.filter((a) => a.status !== "applied");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <StageCard canEdit={canEdit} event={event} ocCount={ocs.length} />

        <Card data-testid="big-answers">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-gray-400" aria-hidden="true" />
              Who would like to help
              {waiting.length > 0 && <Badge tone="blue">{waiting.length} to decide</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!waiting.length ? (
              <EmptyState title={call ? "No new answers" : "No call yet"}>
                {call ? "Answers to the call show here – pick people as OC or helper." : "Open a call (on the right) or add people to the team directly."}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-gray-100">
                {waiting.map((a) => (
                  <li key={a.profileId} className="flex flex-wrap items-start gap-3 py-3 first:pt-0" data-testid="big-answer">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900">
                        {a.name} <span className="font-normal text-gray-500">would help {WANTS_LABEL[a.wants]}</span>
                      </p>
                      {a.note && <p className="mt-0.5 whitespace-pre-line text-sm text-gray-700">“{a.note}”</p>}
                      <p className="mt-0.5 text-xs text-gray-400">{a.when}</p>
                    </div>
                    {canEdit && (
                      <div className="flex flex-wrap gap-1.5">
                        {a.wants !== "helper" && (
                          <ActionButton action={decideBigEventAnswer} input={{ event_id: event.id, profile_id: a.profileId, decision: "oc" }} size="sm" done={`${a.name} is OC.`}>
                            Pick as OC
                          </ActionButton>
                        )}
                        {a.wants !== "oc" && (
                          <ActionButton
                            action={decideBigEventAnswer}
                            input={{ event_id: event.id, profile_id: a.profileId, decision: "helper" }}
                            size="sm"
                            variant={a.wants === "helper" ? "default" : "outline"}
                            done={`${a.name} is helping.`}
                          >
                            Pick as helper
                          </ActionButton>
                        )}
                        <ActionButton action={decideBigEventAnswer} input={{ event_id: event.id, profile_id: a.profileId, decision: "not_picked" }} size="sm" variant="ghost" done="Noted.">
                          Not this time
                        </ActionButton>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {decided.length > 0 && (
              <details className="mt-4 border-t border-gray-100 pt-3">
                <summary className="cursor-pointer text-sm font-semibold text-gray-600">Decided ({decided.length})</summary>
                <ul className="mt-2 space-y-1 text-sm">
                  {decided.map((a) => (
                    <li key={a.profileId} className="flex items-center justify-between gap-2">
                      <span>{a.name}</span>
                      <Badge tone={a.status === "picked" ? "green" : "gray"}>{a.status === "picked" ? "Picked" : a.status === "withdrawn" ? "Withdrew" : "Not this time"}</Badge>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </CardContent>
        </Card>

        <Card data-testid="big-team">
          <CardHeader>
            <CardTitle>The team</CardTitle>
            <span className="text-sm tabular-nums text-gray-500">
              {ocs.length}/{event.ocsNeeded} OCs · {helpers.length}/{event.helpersNeeded} helpers
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TeamList title="OCs" people={ocs} needed={event.ocsNeeded} canEdit={canEdit} />
              <TeamList title="Helpers" people={helpers} needed={event.helpersNeeded} canEdit={canEdit} />
            </div>
            {canEdit && <AddToTeam eventId={event.id} people={people.filter((p) => !onTeam.has(p.id))} />}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <CallCard canEdit={canEdit} eventId={event.id} status={event.status} call={call} now={now} />
        {call?.audience === "invited" && <InvitesCard canEdit={canEdit} eventId={event.id} invites={invites} people={people.filter((p) => !onTeam.has(p.id) && !invites.some((i) => i.profileId === p.id))} />}
        <DeadlineCard canEdit={canEdit} event={event} />
      </div>
    </div>
  );
}

function StageCard({ canEdit, event, ocCount }: { canEdit: boolean; event: Props["event"]; ocCount: number }) {
  const steps = [
    { id: "draft", label: "Draft", hint: "Only the team sees it" },
    { id: "scheduled", label: "On the calendar", hint: "Members see it; the call can open" },
    { id: "confirmed", label: "Team complete", hint: "The Chat space is made" },
  ];
  const at = event.status === "understaffed" ? 1 : Math.max(0, steps.findIndex((s) => s.id === event.status));
  const budget = event.budget as BudgetStatus | null;
  return (
    <Card data-testid="big-stage">
      <CardContent className="space-y-4 pt-5 sm:pt-6">
        <ol className="grid grid-cols-3 gap-2">
          {steps.map((s, i) => (
            <li key={s.id} className={cn("rounded-xl border px-3 py-2", i === at ? "border-esn/40 bg-esn/[0.04]" : i < at ? "border-emerald-200 bg-emerald-50/60" : "border-gray-200")}>
              <p className={cn("flex items-center gap-1.5 text-sm font-semibold", i < at ? "text-emerald-800" : i === at ? "text-esn" : "text-gray-500")}>
                {i < at && <Check className="h-4 w-4" aria-hidden="true" />}
                {s.label}
              </p>
              <p className="hidden text-xs text-gray-500 sm:block">{s.hint}</p>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && event.status === "draft" && (
            <ActionButton action={setBigEventStage} input={{ event_id: event.id, stage: "scheduled" }} size="default" done="On the calendar – members see it now." testId="big-schedule">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Put it on the calendar
            </ActionButton>
          )}
          {canEdit && (event.status === "scheduled" || event.status === "understaffed") && (
            <ActionButton
              action={setBigEventStage}
              input={{ event_id: event.id, stage: "confirmed" }}
              size="default"
              disabled={!ocCount}
              confirm="The team is complete? The Chat space is made with everyone on it."
              done="Confirmed – the Chat space is on its way."
              testId="big-confirm"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" /> The team is complete
            </ActionButton>
          )}
          {canEdit && !ocCount && event.status !== "draft" && event.status !== "confirmed" && <span className="text-xs text-gray-500">Pick an OC first.</span>}
          <span className="ml-auto text-sm text-gray-500">
            Budget:{" "}
            <a href={`/events/${event.id}/description?stage=pricing`} className="font-medium text-esn hover:underline">
              {budget ? BUDGET_STATUS[budget].label : "not proposed yet"}
            </a>
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function TeamList({ title, people, needed, canEdit }: { title: string; people: Props["team"]; needed: number; canEdit: boolean }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <ul className="space-y-1.5">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
            <span className="font-medium">{p.name}</span>
            {canEdit && (
              <ActionButton action={unassign} input={{ assignment_id: p.id }} size="sm" variant="ghost" confirm={`Take ${p.name} off the team?`} done="Taken off the team." aria-label={`Take ${p.name} off the team`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </ActionButton>
            )}
          </li>
        ))}
        {Array.from({ length: Math.max(0, needed - people.length) }, (_, i) => (
          <li key={`open-${i}`} className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-400">
            Open
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Search the members by name or address. */
function PersonSearch({ people, onPick, label, testId }: { people: Person[]; onPick: (p: Person) => void; label: string; testId: string }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return people.filter((p) => p.name.toLowerCase().includes(t) || p.email.toLowerCase().includes(t)).slice(0, 6);
  }, [q, people]);
  return (
    <div className="relative">
      <Label htmlFor={`${testId}-q`} className="sr-only">
        {label}
      </Label>
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" aria-hidden="true" />
      <Input id={`${testId}-q`} className="pl-9" placeholder={label} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" data-testid={testId} />
      {hits.length > 0 && (
        <ul className="mt-1 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white" role="listbox" aria-label="Members">
          {hits.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected="false"
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50"
                onClick={() => {
                  onPick(p);
                  setQ("");
                }}
              >
                <span className="font-medium">{p.name}</span>
                <span className="truncate text-xs text-gray-500">{p.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddToTeam({ eventId, people }: { eventId: string; people: Person[] }) {
  const [role, setRole] = useState<"oc" | "helper">("helper");
  const { run, pending, error } = useAction();
  return (
    <div className="space-y-2 rounded-xl border border-gray-200 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-700">
        <UserPlus className="h-4 w-4" aria-hidden="true" /> Add someone directly
      </p>
      <div className="flex gap-1 rounded-lg bg-gray-200/70 p-0.5 text-sm" role="radiogroup" aria-label="As">
        {(["oc", "helper"] as const).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} className={cn("flex-1 rounded-md px-2 py-1 font-medium", role === r ? "bg-white text-gray-900 shadow-sm" : "text-gray-500")}>
            as {r === "oc" ? "OC" : "helper"}
          </button>
        ))}
      </div>
      <PersonSearch
        people={people}
        label="Search a member by name"
        testId="big-add-person"
        onPick={(p) => !pending && run(assign, { event_id: eventId, profile_id: p.id, role }, undefined, `${p.name} added as ${role === "oc" ? "OC" : "helper"}.`)}
      />
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

function CallCard({ canEdit, eventId, status, call, now }: { canEdit: boolean; eventId: string; status: string; call: Props["call"]; now: number }) {
  const open = callOpen(call, now);
  const [editing, setEditing] = useState(false);
  const [audience, setAudience] = useState<CallAudience>(call?.audience ?? "everyone");
  const [message, setMessage] = useState(call?.message ?? "");
  const [closes, setCloses] = useState(call?.closesInput ?? "");
  const { run, pending, error } = useAction();
  const form = (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(openBigEventCall, { event_id: eventId, audience, message, closes_at: closes || null }, () => setEditing(false), audience === "everyone" ? "The call is open – members see it on Volunteer and Home." : "The call is open to the people you invite.");
      }}
    >
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Who may answer?</legend>
        <div className="grid gap-2">
          {(
            [
              ["everyone", "Every member", "It shows on everyone's Volunteer page and Home."],
              ["invited", "Only people I invite", "You pick who sees it; nobody else does."],
            ] as const
          ).map(([id, label, hint]) => (
            <label key={id} className={cn("flex cursor-pointer gap-2 rounded-xl border px-3 py-2", audience === id ? "border-esn/40 bg-esn/[0.04]" : "border-gray-200")}>
              <input type="radio" name="audience" className="mt-1" checked={audience === id} onChange={() => setAudience(id)} data-testid={`call-audience-${id}`} />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-gray-500">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Message" htmlFor="call-message" hint="What you look for – languages, a driving licence, experience …">
        <Textarea id="call-message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <Field label="Answers until" htmlFor="call-closes" hint="Empty: until you close it">
        <Input id="call-closes" type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button disabled={pending} data-testid="call-open">
          <Megaphone className="h-4 w-4" aria-hidden="true" /> {call && open ? "Save the call" : "Open the call"}
        </Button>
        {editing && (
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
  return (
    <Card data-testid="big-call">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-gray-400" aria-hidden="true" /> Call for OCs and helpers
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {status === "draft" ? (
          <p className="text-gray-500">Put the event on the calendar first – then open the call (or invite people).</p>
        ) : open && !editing ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">Open</Badge>
              <span className="text-gray-600">{call!.audience === "everyone" ? "to every member" : "to the people you invite"}</span>
            </div>
            {call!.message && <p className="whitespace-pre-line text-gray-700">“{call!.message}”</p>}
            <p className="text-xs text-gray-500">{call!.closesText ? `Answers until ${call!.closesText}` : "Open until you close it"}</p>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  Change
                </Button>
                <ActionButton action={closeBigEventCall} input={{ event_id: eventId }} size="sm" variant="ghost" confirm="Close the call? Nobody can answer any more." done="The call is closed.">
                  Close the call
                </ActionButton>
              </div>
            )}
          </>
        ) : canEdit ? (
          <>
            {call && !editing && <p className="text-gray-500">The call is closed. Open it again to take more answers.</p>}
            {form}
          </>
        ) : (
          <p className="text-gray-500">{call ? "The call is closed." : "No call yet."}</p>
        )}
      </CardContent>
    </Card>
  );
}

function InvitesCard({ canEdit, eventId, invites, people }: { canEdit: boolean; eventId: string; invites: Props["invites"]; people: Person[] }) {
  const { run, pending, error } = useAction();
  return (
    <Card data-testid="big-invites">
      <CardHeader>
        <CardTitle>Invited</CardTitle>
        <span className="text-sm text-gray-500">{invites.length}</span>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-gray-500">Only they see the call – on Volunteer and on Home.</p>
        <ul className="space-y-1.5">
          {invites.map((i) => (
            <li key={i.profileId} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-1.5">
              <span>{i.name}</span>
              {canEdit && (
                <ActionButton action={inviteToBigEvent} input={{ event_id: eventId, profile_id: i.profileId, invited: false }} size="sm" variant="ghost" done="Invitation taken back." aria-label={`Take back ${i.name}'s invitation`}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
        {canEdit && <PersonSearch people={people} label="Invite a member" testId="big-invite-person" onPick={(p) => !pending && run(inviteToBigEvent, { event_id: eventId, profile_id: p.id, invited: true }, undefined, `${p.name} is invited.`)} />}
        {error && <Alert tone="error">{error}</Alert>}
      </CardContent>
    </Card>
  );
}

function DeadlineCard({ canEdit, event }: { canEdit: boolean; event: Props["event"] }) {
  const [value, setValue] = useState(event.deadline);
  const { run, pending, error } = useAction();
  return (
    <Card data-testid="big-deadline">
      <CardHeader>
        <CardTitle>Description due</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="text-xs text-gray-500">This event&apos;s own deadline – not the month&apos;s. The OC gets the usual reminders before it.</p>
        {canEdit ? (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(setBigEventDeadline, { event_id: event.id, deadline: value || null }, undefined, value ? "Deadline saved." : "Deadline removed.");
            }}
          >
            <Input type="datetime-local" aria-label="Description due" className="min-w-0 flex-1" value={value} max={event.startsAt} onChange={(e) => setValue(e.target.value)} data-testid="big-deadline-input" />
            <Button variant="outline" disabled={pending || value === event.deadline}>
              Save
            </Button>
          </form>
        ) : (
          <p>{event.deadlineText ?? "Not set"}</p>
        )}
        {error && <Alert tone="error">{error}</Alert>}
      </CardContent>
    </Card>
  );
}
