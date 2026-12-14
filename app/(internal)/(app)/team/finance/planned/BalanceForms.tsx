"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { addBalance, deleteBalance } from "@/app/actions/payments";
import { parseEuroToCents } from "@/lib/dates";

/** A balance read off the statement or the app of the bank. */
export function BalanceForm({ today }: { today: string }) {
  const { run, pending, error, setError } = useAction();
  const [f, setF] = useState({ account: "bank" as "bank" | "paypal" | "other", as_of: today, amount: "", note: "" });
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      data-testid="balance-form"
      onSubmit={(e) => {
        e.preventDefault();
        const neg = f.amount.trim().startsWith("-");
        const cents = parseEuroToCents(f.amount.replace(/^-/, ""));
        if (cents === null) return setError("Enter the balance.");
        run(addBalance, { account: f.account, as_of: f.as_of, cents: neg ? -cents : cents, note: f.note }, () => setF({ ...f, amount: "", note: "" }), "Balance noted.");
      }}
    >
      <Field label="Account" htmlFor="bal-acc">
        <Select id="bal-acc" className="w-44" value={f.account} onChange={(e) => setF({ ...f, account: e.target.value as typeof f.account })}>
          <option value="bank">Bank account</option>
          <option value="paypal">PayPal</option>
          <option value="other">Other</option>
        </Select>
      </Field>
      <Field label="On" htmlFor="bal-day">
        <Input id="bal-day" type="date" value={f.as_of} onChange={(e) => setF({ ...f, as_of: e.target.value })} />
      </Field>
      <Field label="Balance (€)" htmlFor="bal-amount">
        <Input id="bal-amount" className="w-32" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="4250.00" autoComplete="off" />
      </Field>
      <Field label="Note" htmlFor="bal-note">
        <Input id="bal-note" className="w-44" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} placeholder="statement no. …" />
      </Field>
      <Button size="sm" disabled={pending}>
        Note balance
      </Button>
      {error && <p className="w-full text-xs text-red-600">{error}</p>}
    </form>
  );
}

export function DeleteBalance({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <button type="button" className="text-xs text-gray-400 hover:text-red-600" disabled={pending} onClick={() => run(deleteBalance, { id }, undefined, "Removed.")} aria-label="Remove this balance">
      ✕
    </button>
  );
}
