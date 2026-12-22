"use client";

import { useState } from "react";
import { ChevronDown, Plus, Send, Trash2, Users } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Textarea } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { saveEventBudget } from "@/app/actions/budgets";
import { formatCents, formatDateTime, formatShortDate } from "@/lib/dates";
import { BUDGET_STATUS, COVERED_KINDS, COVERS_LABEL, breakEven, budgetPriceText, centsToInput, costTotal, parseEuro, postPriceFields, type CoveredKind, type EventBudget } from "@/lib/eventPlanning";
import { cn } from "@/lib/utils";
import { BudgetReview } from "./BudgetReview";

interface Line {
  label: string;
  amount: string;
  /** By when it is paid (big events): YYYY-MM-DD or "". */
  due: string;
  /** What the team claims back from it (weekend trips): a kind or "". */
  covers: CoveredKind | "";
}

const EMPTY_LINE: Line = { label: "", amount: "", due: "", covers: "" };

/**
 * The description's Pricing stage (round 2026-12-20): what the event costs
 * participants and why, sent to Finance as the event's budget – before, a
 * separate panel on the overview. An event is free or has a normal price and
 * (optionally) a lower ESNcard price. The participants are the event's
 * capacity from Basics, so nobody types the number twice; the expected
 * return starts from participants × the price most of them pay. Costs are
 * optional detail for Finance. Saving also writes the post's price line.
 * On a weekend trip a cost line can be money the team spends and claims
 * back (social activities, attractions): once Finance approves the
 * pricing, that line is the budget those claims are paid from – no
 * separate trip budget or pre-approval (round 2026-12-21).
 */
export function PricingPanel({
  eventId,
  budget,
  canEdit,
  canReview,
  chatUrl,
  participants,
  onEditParticipants,
  onPostPrice,
  big = false,
  trip = false,
}: {
  eventId: string;
  budget: EventBudget | null;
  canEdit: boolean;
  canReview: boolean;
  chatUrl: string | null;
  /** The event's capacity (set in Basics); null = not set. */
  participants: number | null;
  onEditParticipants: () => void;
  /** The post's prices, from the saved pricing. */
  onPostPrice: (price: string, esncardPrice: string) => void;
  /** A weekend trip or special event (round 2026-12-20): costs required, with when they are paid. */
  big?: boolean;
  /** A weekend trip: a cost line may be what the team claims back (round 2026-12-21). */
  trip?: boolean;
}) {
  const status = budget?.status ?? null;
  const [editing, setEditing] = useState(canEdit && (!budget || status === "draft" || status === "declined"));
  const [free, setFree] = useState(budget?.priceCents === 0);
  const [price, setPrice] = useState(budget?.priceCents ? centsToInput(budget.priceCents) : "");
  const [card, setCard] = useState(centsToInput(budget?.esncardPriceCents ?? null));
  const [income, setIncome] = useState(budget && budget.priceCents ? centsToInput(budget.expectedIncomeCents) : "");
  const [lines, setLines] = useState<Line[]>(budget?.costs.length ? budget.costs.map((c) => ({ label: c.label, amount: centsToInput(c.amount_cents), due: c.due_on ?? "", covers: c.covers ?? "" })) : [EMPTY_LINE]);
  const [showCosts, setShowCosts] = useState(big || !!budget?.costs.length);
  const [reason, setReason] = useState(budget?.reason ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const { run, pending, error } = useAction();

  const priceCents = free ? 0 : parseEuro(price);
  const cardCents = free ? null : parseEuro(card);
  // Most participants hold an ESNcard: the return starts from that price.
  const perHead = cardCents !== null && Number.isFinite(cardCents) ? cardCents : priceCents;
  const suggested = participants !== null && perHead !== null && Number.isFinite(perHead) ? perHead * participants : null;
  const incomeCents = free ? 0 : income.trim() ? parseEuro(income) : suggested;
  const costs = lines
    .filter((l) => l.label.trim() || l.amount.trim())
    .map((l) => ({
      label: l.label.trim(),
      amount_cents: parseEuro(l.amount) ?? Number.NaN,
      ...(big && l.due ? { due_on: l.due } : {}),
      ...(trip && l.covers ? { covers: l.covers } : {}),
    }));
  const total = costTotal(costs.filter((c) => Number.isFinite(c.amount_cents)));

  function save(submit: boolean) {
    setProblem(null);
    if (!free && priceCents === null && submit) return setProblem("Enter the price – or tick “This event is free”.");
    if (priceCents !== null && !Number.isFinite(priceCents)) return setProblem("The price is not an amount (e.g. 12.50).");
    if (cardCents !== null && !Number.isFinite(cardCents)) return setProblem("The ESNcard price is not an amount (e.g. 9.50).");
    if (cardCents !== null && priceCents !== null && cardCents > priceCents) return setProblem("The ESNcard price is higher than the normal price.");
    if (incomeCents !== null && !Number.isFinite(incomeCents)) return setProblem("The expected return is not an amount.");
    if (costs.some((c) => !c.label || !Number.isFinite(c.amount_cents))) return setProblem("Each cost needs a name and an amount.");
    if (big && submit && !costs.length) return setProblem("List what the trip or event costs (bus, hostel, venue …) – Finance decides on it.");
    if (submit && !reason.trim()) return setProblem(free ? "Say briefly why it is free (and what MESA pays, if anything)." : "Say briefly why this price.");
    run(
      saveEventBudget,
      {
        event_id: eventId,
        price_cents: priceCents,
        esncard_price_cents: cardCents,
        expected_participants: participants,
        expected_income_cents: incomeCents ?? 0,
        costs,
        reason,
        submit,
      },
      () => {
        if (priceCents !== null) {
          const post = postPriceFields(priceCents, cardCents);
          onPostPrice(post.price, post.esncardPrice);
        }
        if (submit) setEditing(false);
      },
      submit ? "Sent to Finance – you'll see their answer here and in the Chat space." : "Saved."
    );
  }

  return (
    <div className="space-y-3 text-sm" data-testid="pricing-panel">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={budget ? BUDGET_STATUS[budget.status].tone : "gray"} data-testid="budget-status">
          {budget ? BUDGET_STATUS[budget.status].label : "Not proposed yet"}
        </Badge>
        {budget?.reviewedBy && budget.reviewedAt && budget.status !== "submitted" && (
          <span className="text-xs text-gray-500">
            {budget.reviewedBy}, {formatDateTime(budget.reviewedAt)}
          </span>
        )}
      </div>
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

      {!editing && budget && <PricingSummary budget={budget} big={big} />}
      {!editing && canEdit && (
        <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
          {budget ? "Change the pricing" : "Set the pricing"}
        </Button>
      )}
      {!budget && !canEdit && <p className="text-gray-500">The OC has not set the pricing yet.</p>}

      {editing && (
        <div className="space-y-4">
          {!budget && !big && <p className="text-gray-600">Finance approves every event&apos;s pricing before Comms publishes the description.</p>}
          {big && (
            <p className="rounded-lg bg-esn/[0.05] px-3 py-2 text-gray-700" data-testid="big-budget-note">
              A weekend trip or special event: list every cost and, for deposits, when it has to be paid. Finance approves the budget.
              {trip && " Money the team spends itself and claims back (dinners, games, museums) is a cost too: mark it, and claims are paid within it – no separate request."}
            </p>
          )}

          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} data-testid="pricing-free" />
            This event is free
          </label>

          {!free && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Normal price (€)" htmlFor="p-price">
                <Input id="p-price" inputMode="decimal" value={price} placeholder="12.50" onChange={(e) => setPrice(e.target.value)} />
              </Field>
              <Field label="ESNcard price (€)" htmlFor="p-card" hint="Empty: the same for everyone">
                <Input id="p-card" inputMode="decimal" value={card} placeholder="9.50" onChange={(e) => setCard(e.target.value)} />
              </Field>
            </div>
          )}

          <div className={cn("flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2", participants === null ? "border-amber-200 bg-amber-50 text-amber-900" : "border-gray-200 bg-gray-50")}>
            <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{participants === null ? "No number of participants yet – it is set in Basics." : <>Up to <strong>{participants}</strong> participants (from Basics)</>}</span>
            <button type="button" className="text-xs font-semibold text-esn hover:underline" onClick={onEditParticipants}>
              {participants === null ? "Set it" : "Change"}
            </button>
          </div>

          {!free && (
            <Field
              label="Expected return (€)"
              htmlFor="p-income"
              hint={suggested !== null && !income.trim() ? `${participants} × ${formatCents(perHead ?? 0)} = ${formatCents(suggested)} – type to change` : "What comes in from tickets (and anything else)"}
            >
              <Input id="p-income" inputMode="decimal" value={income} placeholder={suggested !== null ? centsToInput(suggested) : "0.00"} onChange={(e) => setIncome(e.target.value)} />
            </Field>
          )}

          <Field label={free ? "Why is it free?" : "Why this price?"} htmlFor="p-reason" hint={free ? "And what MESA pays for, if anything – for Finance" : "What the money pays for – a few sentences for Finance"}>
            <Textarea id="p-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>

          <div className="rounded-lg border border-gray-200">
            <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-gray-700" onClick={() => setShowCosts((v) => !v)} aria-expanded={showCosts}>
              <ChevronDown className={cn("h-4 w-4 transition-transform", showCosts && "rotate-180")} aria-hidden="true" />
              {big ? "Costs" : "Costs (optional)"}
              {total > 0 && <span className="ml-auto text-xs tabular-nums text-gray-600">{formatCents(total)}</span>}
            </button>
            {showCosts && (
              <fieldset className="space-y-2 border-t border-gray-100 p-3">
                <legend className="sr-only">Costs</legend>
                {lines.map((l, i) => (
                  <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
                    <Input aria-label={`Cost ${i + 1}: what`} className="min-w-0 flex-1 basis-full sm:basis-auto" value={l.label} placeholder={big ? "Bus, hostel, venue, DJ …" : "Bus, entry tickets, snacks …"} onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                    <Input aria-label={`Cost ${i + 1}: amount (€)`} className="w-28" inputMode="decimal" value={l.amount} placeholder="0.00" onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    {big && (
                      <Input
                        type="date"
                        aria-label={`Cost ${i + 1}: pay by (optional)`}
                        title="Pay by – for deposits (optional)"
                        className="w-40"
                        value={l.due}
                        onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))}
                      />
                    )}
                    {trip && (
                      <select
                        aria-label={`Cost ${i + 1}: claimed back by the team?`}
                        className="h-9 w-48 rounded-md border border-gray-300 bg-white px-2 text-xs"
                        value={l.covers}
                        onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, covers: e.target.value as Line["covers"] } : x)))}
                      >
                        <option value="">Paid by MESA</option>
                        {COVERED_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {COVERS_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button size="sm" variant="ghost" aria-label={`Remove cost ${i + 1}`} onClick={() => setLines((xs) => (xs.length > 1 ? xs.filter((_, j) => j !== i) : [EMPTY_LINE]))}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setLines((xs) => [...xs, EMPTY_LINE])}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add a cost
                  </Button>
                  <span className="text-xs tabular-nums text-gray-600" data-testid="budget-totals">
                    Return {formatCents(incomeCents && Number.isFinite(incomeCents) ? incomeCents : 0)} − costs {formatCents(total)} = {formatCents((incomeCents && Number.isFinite(incomeCents) ? incomeCents : 0) - total)}
                  </span>
                </div>
                {big && (() => {
                  const even = priceCents !== null && Number.isFinite(priceCents) ? breakEven({ priceCents, esncardPriceCents: cardCents !== null && Number.isFinite(cardCents) ? cardCents : null, costs: costs.filter((c) => Number.isFinite(c.amount_cents)) }) : null;
                  return even !== null && total > 0 ? (
                    <p className={cn("text-xs", participants !== null && even > participants ? "font-medium text-red-700" : "text-gray-600")} data-testid="break-even">
                      Pays for itself from <strong>{even}</strong> participants{participants !== null ? ` (of up to ${participants})` : ""}.
                    </p>
                  ) : null;
                })()}
              </fieldset>
            )}
          </div>

          {(problem || error) && <Alert tone="error">{problem ?? error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => save(true)} data-testid="pricing-send">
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
          {budget?.status === "approved" && <p className="text-xs text-amber-800">Changing the prices, return or costs of approved pricing sends it to Finance again.</p>}
        </div>
      )}

      {canReview && budget && budget.status !== "draft" && <BudgetReview eventId={eventId} status={budget.status} />}
    </div>
  );
}

/** The pricing as Finance and the overview see it. */
export function PricingSummary({ budget, big = false }: { budget: EventBudget; big?: boolean }) {
  const even = big ? breakEven(budget) : null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm" data-testid="pricing-summary">
      <dt className="text-gray-500">Price</dt>
      <dd className="text-right tabular-nums">{budgetPriceText(budget, formatCents)}</dd>
      <dt className="text-gray-500">Participants</dt>
      <dd className="text-right tabular-nums">{budget.expectedParticipants ?? "–"}</dd>
      {budget.priceCents !== 0 && (
        <>
          <dt className="text-gray-500">Expected return</dt>
          <dd className="text-right tabular-nums">{formatCents(budget.expectedIncomeCents)}</dd>
        </>
      )}
      {budget.costs.length > 0 && (
        <>
          <dt className="text-gray-500">Costs</dt>
          <dd className="text-right tabular-nums">{formatCents(costTotal(budget.costs))}</dd>
          {budget.costs.map((c, i) => (
            <dd key={i} className="col-span-2 flex justify-between gap-2 pl-3 text-xs text-gray-600">
              <span>
                {c.label}
                {c.due_on && <span className="text-amber-800"> · pay by {formatShortDate(`${c.due_on}T12:00:00Z`)}</span>}
                {c.covers && <span className="text-esn"> · {COVERS_LABEL[c.covers]}</span>}
              </span>
              <span className="tabular-nums">{formatCents(c.amount_cents)}</span>
            </dd>
          ))}
        </>
      )}
      {even !== null && budget.costs.length > 0 && (
        <>
          <dt className="text-gray-500">Break-even</dt>
          <dd className="text-right tabular-nums">{even} participants</dd>
        </>
      )}
      {budget.reason && <dd className="col-span-2 whitespace-pre-line pt-1 text-gray-700">“{budget.reason}”</dd>}
    </dl>
  );
}
