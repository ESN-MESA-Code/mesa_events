"use client";

import { useState } from "react";
import { Calculator, Plus, Send, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { saveEventBudget } from "@/app/actions/budgets";
import { formatCents, formatDateTime } from "@/lib/dates";
import { BUDGET_STATUS, centsToInput, costTotal, parseEuro, type EventBudget } from "@/lib/eventPlanning";
import { BudgetReview } from "./BudgetReview";

interface Line {
  label: string;
  amount: string;
}

/**
 * The event's budget (round 2026-12-19): the OC proposes the ticket price,
 * how many people they expect, what comes in and what it costs, with a
 * reason, and sends it to Finance. Finance approves, declines with remarks
 * or opens a discussion in the event's Chat space. Comms approves the
 * description only once the budget is approved.
 */
export function BudgetPanel({ eventId, budget, canEdit, canReview, chatUrl }: { eventId: string; budget: EventBudget | null; canEdit: boolean; canReview: boolean; chatUrl: string | null }) {
  const status = budget?.status ?? null;
  const [editing, setEditing] = useState(canEdit && (!budget || status === "draft" || status === "declined"));
  const [price, setPrice] = useState(centsToInput(budget?.priceCents));
  const [people, setPeople] = useState(budget?.expectedParticipants?.toString() ?? "");
  const [income, setIncome] = useState(centsToInput(budget?.expectedIncomeCents ?? null));
  const [lines, setLines] = useState<Line[]>(budget?.costs.length ? budget.costs.map((c) => ({ label: c.label, amount: centsToInput(c.amount_cents) })) : [{ label: "", amount: "" }]);
  const [reason, setReason] = useState(budget?.reason ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const { run, pending, error } = useAction();

  const priceCents = parseEuro(price);
  const peopleN = people.trim() ? Number(people) : null;
  // The expected income: what the OC typed, else price × people.
  const incomeCents = income.trim() ? parseEuro(income) : priceCents !== null && peopleN !== null && Number.isFinite(priceCents) ? priceCents * peopleN : 0;
  const costs = lines.filter((l) => l.label.trim() || l.amount.trim()).map((l) => ({ label: l.label.trim(), amount_cents: parseEuro(l.amount) ?? Number.NaN }));
  const total = costTotal(costs.filter((c) => Number.isFinite(c.amount_cents)));

  function save(submit: boolean) {
    setProblem(null);
    if (priceCents !== null && !Number.isFinite(priceCents)) return setProblem("The price is not an amount (e.g. 12.50).");
    if (incomeCents !== null && !Number.isFinite(incomeCents)) return setProblem("The expected income is not an amount.");
    if (peopleN !== null && (!Number.isInteger(peopleN) || peopleN < 0)) return setProblem("How many people: a whole number.");
    if (costs.some((c) => !c.label || !Number.isFinite(c.amount_cents))) return setProblem("Each cost needs a name and an amount.");
    if (submit && !reason.trim()) return setProblem("Say briefly what the money is for.");
    run(
      saveEventBudget,
      { event_id: eventId, price_cents: priceCents, expected_participants: peopleN, expected_income_cents: incomeCents ?? 0, costs, reason, submit },
      () => submit && setEditing(false),
      submit ? "Sent to Finance – you'll see their answer here and in the Chat space." : "Saved."
    );
  }

  return (
    <div className="space-y-3 text-sm" data-testid="budget-panel">
      {budget && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={BUDGET_STATUS[budget.status].tone} data-testid="budget-status">
            {BUDGET_STATUS[budget.status].label}
          </Badge>
          {budget.reviewedBy && budget.reviewedAt && budget.status !== "submitted" && (
            <span className="text-xs text-gray-500">
              {budget.reviewedBy}, {formatDateTime(budget.reviewedAt)}
            </span>
          )}
        </div>
      )}
      {budget?.remarks && budget.status !== "submitted" && (
        <Alert tone={budget.status === "approved" ? "success" : "warning"} data-testid="budget-remarks">
          <strong>Finance:</strong> {budget.remarks}
          {budget.status === "discussing" && chatUrl && (
            <>
              {" "}
              <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                Talk in the Chat space
              </a>
            </>
          )}
        </Alert>
      )}

      {!editing && budget && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
          <dt className="text-gray-500">Ticket price</dt>
          <dd className="tabular-nums">{budget.priceCents === null ? "free" : formatCents(budget.priceCents)}</dd>
          <dt className="text-gray-500">Expected people</dt>
          <dd className="tabular-nums">{budget.expectedParticipants ?? "–"}</dd>
          <dt className="text-gray-500">Expected income</dt>
          <dd className="tabular-nums">{formatCents(budget.expectedIncomeCents)}</dd>
          <dt className="text-gray-500">Costs</dt>
          <dd className="tabular-nums">{formatCents(costTotal(budget.costs))}</dd>
          {budget.costs.map((c, i) => (
            <dd key={i} className="col-span-2 flex justify-between pl-3 text-xs text-gray-600">
              <span>{c.label}</span>
              <span className="tabular-nums">{formatCents(c.amount_cents)}</span>
            </dd>
          ))}
          {budget.reason && <dd className="col-span-2 whitespace-pre-line pt-1 text-gray-700">“{budget.reason}”</dd>}
        </dl>
      )}
      {!editing && canEdit && (
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
          {budget ? "Change the budget" : "Propose the budget"}
        </Button>
      )}
      {!budget && !canEdit && <p className="text-gray-500">The OC has not proposed a budget yet.</p>}

      {editing && (
        <div className="space-y-3">
          {!budget && <p className="text-gray-600">Finance approves every event&apos;s budget before Comms publishes the description.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Ticket price (€)" htmlFor="b-price" hint="empty = free">
              <Input id="b-price" inputMode="decimal" value={price} placeholder="12.50" onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="Expected people" htmlFor="b-people">
              <Input id="b-people" inputMode="numeric" value={people} placeholder="30" onChange={(e) => setPeople(e.target.value)} />
            </Field>
            <Field label="Expected income (€)" htmlFor="b-income" hint={!income.trim() && incomeCents ? `price × people: ${formatCents(incomeCents)}` : undefined}>
              <Input id="b-income" inputMode="decimal" value={income} placeholder="ticket sales and other" onChange={(e) => setIncome(e.target.value)} />
            </Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700">What it costs</legend>
            {lines.map((l, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={`Cost ${i + 1}: what`} value={l.label} placeholder="Bus, entry tickets, snacks …" onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <Input aria-label={`Cost ${i + 1}: amount (€)`} className="w-28" inputMode="decimal" value={l.amount} placeholder="0.00" onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                <Button size="sm" variant="ghost" aria-label={`Remove cost ${i + 1}`} onClick={() => setLines((xs) => (xs.length > 1 ? xs.filter((_, j) => j !== i) : [{ label: "", amount: "" }]))}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
            <div className="flex items-center justify-between">
              <Button size="sm" variant="ghost" onClick={() => setLines((xs) => [...xs, { label: "", amount: "" }])}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Add a cost
              </Button>
              <span className="text-xs text-gray-600 tabular-nums" data-testid="budget-totals">
                Costs {formatCents(total)} · income {formatCents(incomeCents && Number.isFinite(incomeCents) ? incomeCents : 0)} · result{" "}
                {formatCents((incomeCents && Number.isFinite(incomeCents) ? incomeCents : 0) - total)}
              </span>
            </div>
          </fieldset>
          <Field label="Why this price and these costs?" htmlFor="b-reason" hint="A few sentences for Finance">
            <Textarea id="b-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {(problem || error) && <Alert tone="error">{problem ?? error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => save(true)}>
              <Send className="h-4 w-4" aria-hidden="true" /> Send to Finance
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => save(false)}>
              Save draft
            </Button>
            {budget && (
              <Button variant="ghost" disabled={pending} onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
          {budget?.status === "approved" && <p className="text-xs text-amber-800">Changing the money of an approved budget sends it to Finance again.</p>}
        </div>
      )}

      {canReview && budget && budget.status !== "draft" && <BudgetReview eventId={eventId} status={budget.status} />}
    </div>
  );
}

export const BUDGET_ICON = Calculator;
