"use client";

// MESA Academy's calculator: what MESA pays back, by the reimbursement rules
// in force (lib/reimbursement.ts). It saves nothing.
import { useState } from "react";
import { FlaskConical, Info } from "lucide-react";
import { EXPENSE_KIND_LABELS, FLAG_LABELS, findRule, kindsFor, ruleText, suggestAmount, type ExpenseKind, type Rule } from "@/lib/reimbursement";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { Button, Field, Input, Select } from "@/components/ui";

function StudioFrame({ title, intro, children, testId }: { title: string; intro: React.ReactNode; children: React.ReactNode; testId: string }) {
  return (
    <section className="rounded-2xl border-2 border-dashed border-emerald-300 bg-white p-4 sm:p-5" aria-label={title} data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-emerald-800">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          For practice · nothing is saved or sent
        </span>
      </div>
      <h3 className="mt-3 text-base font-bold text-gray-900">{title}</h3>
      <div className="mt-1 text-sm text-gray-600">{intro}</div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

type TripType = "standard" | "special" | "day_trip" | "weekend_trip";
const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

export function ReceiptStudio({ rules, source }: { rules: Rule[]; source: string }) {
  const [type, setType] = useState<TripType>("standard");
  const kinds = kindsFor(rules, type);
  const [kind, setKind] = useState<ExpenseKind>("ticket");
  const [role, setRole] = useState<"oc" | "helper">("helper");
  const [amount, setAmount] = useState("14.50");
  const [days, setDays] = useState("1");
  const [pre, setPre] = useState(false);
  const [budget, setBudget] = useState("");
  const k = kinds.includes(kind) ? kind : kinds[0];
  const rule = k ? findRule(rules, type, k) : null;
  const cents = Math.round(Number(amount.replace(",", ".")) * 100);
  const valid = Number.isFinite(cents) && cents > 0;
  const budgetCents = budget.trim() ? Math.round(Number(budget.replace(",", ".")) * 100) : null;
  const s = rule && valid ? suggestAmount({ rule, role, amountCents: cents, days: Number(days) || 1, preapproved: pre, budgetRemainingCents: budgetCents }) : null;
  const preset = (t: TripType, kd: ExpenseKind, r: "oc" | "helper", a: string, dd = "1", p = false) => {
    setType(t);
    setKind(kd);
    setRole(r);
    setAmount(a);
    setDays(dd);
    setPre(p);
  };
  return (
    <StudioFrame
      testId="studio-receipt"
      title="Calculator: what does MESA pay back?"
      intro={
        <>
          Uses the reimbursement rules {source}. Same calculation as the suggested reimbursement on an event’s Hand-in tab; Finance confirms or adjusts the amount.
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => preset("standard", "ticket", "helper", "14.50")}>
          Helper: €14.50 bouldering ticket
        </Button>
        <Button size="sm" variant="outline" onClick={() => preset("day_trip", "food_allowance", "helper", "11.00")}>
          Helper: €11 lunch on a day trip
        </Button>
        <Button size="sm" variant="outline" onClick={() => preset("weekend_trip", "further_expenses", "helper", "18.00")}>
          Museum on a weekend trip
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Field label="Event type" htmlFor="rs-type">
            <Select id="rs-type" value={type} onChange={(e) => setType(e.target.value as TripType)}>
              {(Object.keys(EVENT_TYPE_LABELS) as TripType[]).map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="You were" htmlFor="rs-role">
            <Select id="rs-role" value={role} onChange={(e) => setRole(e.target.value as "oc" | "helper")}>
              <option value="oc">OC</option>
              <option value="helper">Helper</option>
            </Select>
          </Field>
          <Field label="What for" htmlFor="rs-kind">
            <Select id="rs-kind" value={k} onChange={(e) => setKind(e.target.value as ExpenseKind)}>
              {kinds.map((x) => (
                <option key={x} value={x}>
                  {EXPENSE_KIND_LABELS[x]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount paid (€)" htmlFor="rs-amount">
            <Input id="rs-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          {rule?.per_day && (
            <Field label="Days" htmlFor="rs-days">
              <Input id="rs-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
            </Field>
          )}
          {rule?.requires_preapproval && (
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-800 sm:col-span-2">
              <input type="checkbox" checked={pre} onChange={(e) => setPre(e.target.checked)} className="h-4 w-4 accent-esn" />
              In the approved budget, or Finance pre-approved it before I bought it
            </label>
          )}
          {rule?.within_trip_budget && (
            <Field label="Left of the approved budget's line (€), if it has one" htmlFor="rs-budget">
              <Input id="rs-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="not set" />
            </Field>
          )}
        </div>
        <div aria-live="polite" className="space-y-3" data-testid="receipt-result">
          {!rule ? (
            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700">Not reimbursed for this event type.</p>
          ) : !valid ? (
            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700">Enter the amount you paid, e.g. 12.50.</p>
          ) : (
            s && (
              <div className="rounded-xl bg-esn/[0.05] p-4">
                <p className="text-sm text-gray-600">Suggested reimbursement</p>
                <p className="text-3xl font-bold tabular-nums text-esn">{euro(s.suggestedCents)}</p>
                <p className="mt-1 text-sm text-gray-700">
                  Rule: {ruleText(rule, role)}
                  {rule.condition_note ? ` · ${rule.condition_note}` : ""}
                </p>
                {s.flags.map((f) => (
                  <p key={f} className="mt-2 flex gap-1.5 text-sm text-[#7A3E05]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {FLAG_LABELS[f]}
                  </p>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </StudioFrame>
  );
}
