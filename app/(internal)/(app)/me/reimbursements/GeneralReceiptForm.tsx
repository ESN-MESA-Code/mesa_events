"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { registerGeneralReceipt } from "@/app/actions/handin";
import { parseEuroToCents } from "@/lib/dates";

/**
 * An expense outside any event (round 2026-12-20): pens for the office, a
 * cable for the projector. Folded until opened, so the page stays about the
 * open claims. No rule applies: Finance checks and approves the amount.
 */
export function GeneralReceiptForm({ today, hasPayout }: { today: string; hasPayout: boolean }) {
  const { run, pending, error, setError } = useAction();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [done, setDone] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone(false);
    const cents = parseEuroToCents(amount);
    if (cents === null || cents <= 0) return setError("Enter the amount you paid, e.g. 12.50.");
    run(registerGeneralReceipt, { description, vendor, amount_cents: cents, purchased_on: date }, () => {
      setDescription("");
      setVendor("");
      setAmount("");
      setDate(today);
      setDone(true);
      setOpen(false);
    });
  }

  if (!open)
    return (
      <div className="space-y-2">
        {done && <Alert tone="success">Registered. Now hand the paper receipt to Finance.</Alert>}
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setOpen(true);
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-3 text-left text-sm hover:border-esn/40 hover:bg-esn/[0.03] sm:px-5"
          data-testid="general-receipt-open"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-esn/5 text-esn" aria-hidden="true">
            <Plus className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-gray-900">Expense not for an event</span>
            <span className="block text-gray-600">Bought something for MESA outside an event – pens for the office, a cable for the projector?</span>
          </span>
        </button>
      </div>
    );

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" data-testid="general-receipt-form">
      <div>
        <h3 className="font-semibold text-gray-900">Expense not for an event</h3>
        <p className="text-sm text-gray-600">For things MESA needs outside an event. Expenses for an event go on that event&apos;s Hand-in tab.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="What for" htmlFor="g-desc" hint="What you bought and why, so Finance can approve it.">
            <Input id="g-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Pens and sticky notes for the office" minLength={3} maxLength={500} required />
          </Field>
        </div>
        <Field label="Amount paid (€)" htmlFor="g-amount">
          <Input id="g-amount" inputMode="decimal" placeholder="12.50" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="Date of purchase" htmlFor="g-date">
          <Input id="g-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Paid to (shop)" htmlFor="g-vendor">
            <Input id="g-vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} maxLength={200} required />
          </Field>
        </div>
      </div>
      <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
        No reimbursement rule applies: Finance checks it and approves the amount.{" "}
        {hasPayout ? "It is paid to your saved payout details." : "Add your IBAN or PayPal under Payout details so Finance can pay you."}
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending}>{pending ? "Saving…" : "Register receipt"}</Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
