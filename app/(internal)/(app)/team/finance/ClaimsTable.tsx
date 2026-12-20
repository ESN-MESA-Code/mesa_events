"use client";

// Finance's claims (2026-12-14: by what has to be done, instead of one wide
// table): to check, ready to pay, waiting for the paper receipt, and – folded
// – what is finished. One line per claim with one main button.
import { useState } from "react";
import Link from "next/link";
import { Button, Card, Input } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { checkReimbursement, markBelegReceived, payEarly, rejectReimbursement } from "@/app/actions/handin";
import { claimKindLabel, FLAG_LABELS, mayPayEarly, type Flag } from "@/lib/reimbursement";
import { formatCents, parseEuroToCents } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

export interface ClaimRow {
  id: string;
  status: string;
  claimant: string;
  /** OC or helper; null for an expense outside any event (round 2026-12-20). */
  role: string | null;
  /** Empty for an expense outside any event. */
  event: string;
  eventId: string;
  eventDate: string;
  kind: string;
  /** What an expense outside any event was for. */
  note: string;
  vendor: string;
  amount: number;
  suggested: number;
  approved: number | null;
  flags: string[];
  /** "Helper: 50 %, max € 8.00" – why a claim may be capped. */
  rule: string | null;
  payoutMethod: string | null;
  /** When the paper receipt came in, and who took it. */
  beleg: string | null;
}

/** A month's payout that is not paid yet. */
export interface OpenPayout {
  id: string;
  month: string;
  claims: number;
  cents: number;
}

/**
 * Approve the suggested amount in one click; another amount or a rejection
 * with a reason behind "Other…" (usability review #22: the verb says what
 * happens, rejecting looks dangerous).
 */
function Check({ row }: { row: ClaimRow }) {
  const { run, pending, error, setError } = useAction();
  const [amount, setAmount] = useState((row.suggested / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const ready = !!row.payoutMethod;
  const approve = (cents: number) =>
    run(checkReimbursement, { claim_id: row.id, approved_cents: cents }, undefined, `Approved ${formatCents(cents)} for ${row.claimant} – it joins the month's payout.`);
  const cents = parseEuroToCents(amount);
  return (
    <>
      <span className="flex items-center justify-end gap-1">
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Other…"}
        </Button>
        <Button size="sm" variant="success" className="min-w-24" disabled={pending || !ready} aria-label={`Approve ${formatCents(row.suggested)}`} onClick={() => approve(row.suggested)}>
          Approve
        </Button>
      </span>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg bg-gray-50 p-3 text-left">
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (cents === null) return setError("Enter an amount.");
              approve(cents);
            }}
          >
            <Input aria-label="Amount to pay" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8 min-w-0 flex-1" />
            <Button size="sm" variant="outline" disabled={pending || !ready || cents === null}>
              Approve this
            </Button>
          </form>
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              run(rejectReimbursement, { claim_id: row.id, reason }, undefined, `Rejected – ${row.claimant} sees your reason.`);
            }}
          >
            <Input aria-label="Reason for rejecting" placeholder="Reason (the member sees it)" value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 min-w-0 flex-1" required />
            <Button size="sm" variant="outline" className="text-red-700" disabled={pending || !reason.trim()}>
              Reject
            </Button>
          </form>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </>
  );
}

function Row({ r, readOnly }: { r: ClaimRow; readOnly: boolean }) {
  const done = r.status === "paid" || r.status === "rejected";
  const cents = r.status === "rejected" ? r.amount : (r.approved ?? r.suggested);
  const capped = r.flags.includes("capped") && r.approved === null;
  const warnings = r.approved === null && !done ? r.flags.filter((f) => f !== "capped") : [];
  return (
    <li
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 px-5 py-3 text-sm md:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_7rem_minmax(0,6fr)]"
      data-testid={`claim-${r.vendor}`}
    >
      <div className="min-w-0">
        <p className="truncate font-medium text-gray-900">{r.claimant}</p>
        {r.eventId ? (
          <a href={`/events/${r.eventId}/hand-in?from=finance`} className="block truncate text-xs text-gray-500 hover:text-esn" title={`${r.event}, ${r.eventDate}`}>
            {r.role === "oc" ? "OC" : "Helper"} · {r.event}
          </a>
        ) : (
          <p className="truncate text-xs text-gray-500">Not for an event</p>
        )}
      </div>
      <div className="text-right md:order-3">
        <p className="font-semibold tabular-nums text-gray-900">{formatCents(cents)}</p>
        {cents !== r.amount && (
          <p className="text-xs tabular-nums text-gray-500" title={r.rule ?? undefined}>
            of {formatCents(r.amount)}
            {capped ? ", capped" : ""}
          </p>
        )}
      </div>
      <div className="min-w-0 md:order-2" title={r.beleg ? `Paper receipt ${r.beleg}` : undefined}>
        <p className="truncate text-gray-700">{r.vendor}</p>
        <p className="truncate text-xs text-gray-500">{claimKindLabel(r.kind)}</p>
        {r.note && (
          <p className="line-clamp-2 text-xs text-gray-700" title={r.note}>
            {r.note}
          </p>
        )}
        {warnings.length > 0 && (
          <p className="text-xs text-amber-700" title={r.rule ?? undefined}>
            {warnings.map((f) => FLAG_LABELS[f as Flag] ?? f.replace(/_/g, " ")).join(", ")}
          </p>
        )}
      </div>
      <div className="col-span-2 text-right md:order-4 md:col-span-1">
        {!readOnly && r.status === "beleg_received" && <Check row={r} />}
        {!readOnly && r.status === "not_submitted" && (
          <ActionButton action={markBelegReceived} input={{ claim_id: r.id }} variant="outline" done={`Paper receipt from ${r.claimant} received.`}>
            Paper receipt received
          </ActionButton>
        )}
        {!readOnly && r.status === "checked" && mayPayEarly(r.approved) && (
          <ActionButton
            action={payEarly}
            input={{ claim_id: r.id }}
            variant="outline"
            confirm={{
              title: `Pay ${formatCents(r.approved)} to ${r.claimant} now?`,
              body: "Outside the monthly batch. Mark it paid once the transfer is done; the bank details are deleted afterwards.",
              confirmLabel: "Pay early",
            }}
          >
            Pay early
          </ActionButton>
        )}
        {done && <span className={cn("text-xs", r.status === "paid" ? "text-emerald-700" : "text-gray-500")}>{r.status === "paid" ? "Paid" : "Rejected"}</span>}
        {!done && !r.payoutMethod && <p className="mt-1 text-xs text-amber-700">No bank or PayPal details yet</p>}
      </div>
    </li>
  );
}

function Section({ id, title, hint, rows, readOnly, empty, children }: { id: string; title: string; hint: string; rows: ClaimRow[]; readOnly: boolean; empty: string; children?: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-4 overflow-hidden" data-testid={`claims-${id}`}>
      <div className="flex items-baseline gap-2 px-5 pb-3 pt-4">
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        {rows.length > 0 && <span className="text-sm tabular-nums text-gray-500">{rows.length}</span>}
        <span className="hidden text-xs text-gray-500 sm:inline">{hint}</span>
        {rows.length > 0 && <span className="ml-auto text-sm tabular-nums text-gray-600">{formatCents(rows.reduce((s, r) => s + (r.approved ?? r.suggested), 0))}</span>}
      </div>
      {children}
      {rows.length ? (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {rows.map((r) => (
            <Row key={r.id} r={r} readOnly={readOnly} />
          ))}
        </ul>
      ) : (
        <p className="border-t border-gray-100 px-5 py-3 text-sm text-gray-500">{empty}</p>
      )}
    </Card>
  );
}

const DONE_SHOWN = 50;

export function Claims({ rows, payouts, readOnly = false }: { rows: ClaimRow[]; payouts: OpenPayout[]; readOnly?: boolean }) {
  const [search, setSearch] = useState("");
  const [showDone, setShowDone] = useState(false);
  const needle = search.trim().toLowerCase();
  const found = needle ? rows.filter((r) => `${r.claimant} ${r.event} ${r.vendor} ${r.note}`.toLowerCase().includes(needle)) : rows;
  const of = (status: string) => found.filter((r) => r.status === status);
  const done = found.filter((r) => r.status === "paid" || r.status === "rejected");
  const none = needle ? "Nothing found." : null;
  return (
    <div className="space-y-4" data-testid="claims">
      <Section id="to-check" title="To check" hint="The paper receipt is in. Is the amount right?" rows={of("beleg_received")} readOnly={readOnly} empty={none ?? "Nothing to check."} />
      <Section id="to-pay" title="Ready to pay" hint="Approved, goes out with the month's payout." rows={of("checked")} readOnly={readOnly} empty={none ?? "Nothing to pay."}>
        {payouts.map((p) => (
          <Link key={p.id} href={`/team/finance/batches/${p.id}`} className="mx-5 mb-4 flex flex-wrap items-center gap-x-2 rounded-lg bg-esn/5 px-4 py-2.5 text-sm hover:bg-esn/10">
            <span className="font-medium text-esn">Payout {p.month}</span>
            <span className="text-gray-600">
              {plural(p.claims, "claim")}, {formatCents(p.cents)}
            </span>
            <span className="ml-auto font-medium text-esn">{readOnly ? "Open →" : "Pay out →"}</span>
          </Link>
        ))}
      </Section>
      <Section id="waiting" title="Waiting for the paper receipt" hint="Click when the member has handed it in." rows={of("not_submitted")} readOnly={readOnly} empty={none ?? "No receipt is missing."} />
      <Card className="overflow-hidden" data-testid="claims-done">
        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
          <button type="button" aria-expanded={showDone || !!needle} onClick={() => setShowDone(!showDone)} className="text-base font-semibold text-gray-900 hover:text-esn">
            <span aria-hidden="true" className="mr-2 inline-block w-3 text-esn">
              {showDone || needle ? "−" : "＋"}
            </span>
            Finished <span className="ml-1 text-sm font-normal tabular-nums text-gray-500">{done.length}</span>
          </button>
          <Input aria-label="Search claims" type="search" placeholder="Search all claims" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full sm:ml-auto sm:w-64" />
        </div>
        {(showDone || !!needle) && done.length > 0 && (
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {done.slice(0, DONE_SHOWN).map((r) => (
              <Row key={r.id} r={r} readOnly />
            ))}
          </ul>
        )}
        {(showDone || !!needle) && done.length > DONE_SHOWN && <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">The newest {DONE_SHOWN}. Search to find older ones.</p>}
      </Card>
    </div>
  );
}
