"use client";

// Reimbursements in three steps (round 2026-12-20; before: four cards by
// status, the paper receipt and the check as separate clicks in separate
// cards, a monthly batch paid all at once, "Pay early" that deleted the bank
// details before the transfer). The claims are grouped by member – Finance
// takes a person's receipts and pays a person, not a list of rows.
//   1. Check  – is the paper receipt in, is the amount right? One click when
//               the receipt comes in now ("Receipt in & approve").
//   2. Pay    – one transfer per person: where to, how much, a reference to
//               copy; "Mark paid" once sent (the details are deleted then).
//   3. Done   – paid and rejected, by month, searchable.
import { useMemo, useState } from "react";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Banknote, Check, CheckCircle2, ChevronDown, ClipboardCheck, Copy, FileCheck2, History, Receipt, Search } from "lucide-react";
import { Button, Card, EmptyState, Input } from "@/components/ui";
import { ActionButton, useAction } from "@/components/ActionButton";
import { checkReimbursement, markBelegReceived, payClaims, rejectReimbursement } from "@/app/actions/handin";
import { claimKindLabel, FLAG_LABELS, type Flag } from "@/lib/reimbursement";
import { formatCents, monthLabel, parseEuroToCents } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { cn } from "@/lib/utils";

export type Step = "check" | "pay" | "done";

export interface ClaimRow {
  id: string;
  status: string;
  claimantId: string;
  claimant: string;
  email: string;
  /** OC or helper; null for an expense outside any event. */
  role: string | null;
  /** Empty for an expense outside any event. */
  event: string;
  eventId: string;
  eventDate: string;
  kind: string;
  /** What an expense outside any event was for. */
  note: string;
  vendor: string;
  purchasedOn: string;
  amount: number;
  suggested: number;
  approved: number | null;
  flags: string[];
  /** "Helper: 50 %, max € 8.00" – why a claim may be capped. */
  rule: string | null;
  /** When the paper receipt came in, and who took it. */
  paperIn: string | null;
  /** Where the money goes (Finance only, until paid). */
  payout: { method: "bank" | "paypal"; holder: string | null; iban: string | null; paypal: string | null } | null;
  hasPayout: boolean;
  checked: string | null;
  paidAt: string | null;
  /** "Fri, 18 Dec 2026, 14:02 · priya@…" once paid. */
  paidLabel: string | null;
  /** Paid in the last 7 days: part of the payout run that is going on. */
  paidRecently: boolean;
  paidMonth: string | null;
  rejectedReason: string | null;
}

const OPEN = ["not_submitted", "beleg_received"];
const pay = (r: ClaimRow) => r.approved ?? r.suggested;

interface Person {
  id: string;
  name: string;
  email: string;
  claims: ClaimRow[];
  total: number;
}

function byPerson(rows: ClaimRow[]): Person[] {
  const m = new Map<string, Person>();
  for (const r of rows) {
    const p = m.get(r.claimantId) ?? { id: r.claimantId, name: r.claimant, email: r.email, claims: [], total: 0 };
    p.claims.push(r);
    p.total += pay(r);
    m.set(r.claimantId, p);
  }
  return [...m.values()];
}

export function Reimbursements({ rows, readOnly = false, step }: { rows: ClaimRow[]; readOnly?: boolean; step: Step | null }) {
  const router = useRouter();
  const toCheck = rows.filter((r) => OPEN.includes(r.status));
  const toPay = rows.filter((r) => r.status === "checked");
  const done = rows.filter((r) => r.status === "paid" || r.status === "rejected");
  const checkPeople = byPerson(toCheck).sort((a, b) => ready(b) - ready(a) || a.name.localeCompare(b.name));
  const payPeople = byPerson(toPay).sort((a, b) => Number(payable(b)) - Number(payable(a)) || a.name.localeCompare(b.name));
  // Open the step with work in it, unless one was asked for.
  const current: Step = step ?? (toCheck.some((r) => r.status === "beleg_received") ? "check" : payPeople.some(payable) ? "pay" : toCheck.length ? "check" : "done");
  const steps: { id: Step; n: number; label: string; icon: typeof Receipt; count: string; amount: number | null }[] = [
    { id: "check", n: 1, label: "Check", icon: ClipboardCheck, count: plural(toCheck.length, "claim"), amount: toCheck.reduce((s, r) => s + r.suggested, 0) },
    { id: "pay", n: 2, label: "Pay", icon: Banknote, count: plural(payPeople.length, "transfer"), amount: toPay.reduce((s, r) => s + pay(r), 0) },
    { id: "done", n: 3, label: "Done", icon: History, count: plural(done.length, "claim"), amount: null },
  ];

  return (
    <div className="space-y-5" data-testid="claims">
      <nav aria-label="Reimbursement steps" className="grid grid-cols-3 gap-2 sm:gap-3" data-testid="claim-steps">
        {steps.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => router.replace(`/team/finance/claims?step=${s.id}`, { scroll: false })}
            aria-current={current === s.id ? "step" : undefined}
            className={cn(
              "rounded-2xl border bg-white p-3 text-left shadow-card transition-colors sm:p-4",
              current === s.id ? "border-esn/50 ring-2 ring-esn/15" : "border-gray-200 hover:border-gray-300"
            )}
            data-testid={`claim-step-${s.id}`}
          >
            <span className="flex items-center gap-2">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", current === s.id ? "bg-esn text-white" : "bg-gray-100 text-gray-600")}>{s.n}</span>
              <span className="font-semibold text-gray-900">{s.label}</span>
            </span>
            <span className="mt-1.5 block text-sm text-gray-600">{s.count}</span>
            {s.amount !== null && s.amount > 0 && <span className="block text-xs tabular-nums text-gray-500">{formatCents(s.amount)}</span>}
          </button>
        ))}
      </nav>

      {current === "check" && (
        <section aria-label="Check" className="space-y-3" data-testid="claims-check">
          <p className="text-sm text-gray-600">Is the paper receipt in, and is the amount right? The suggestion follows the rules; change it or reject with a reason the member sees.</p>
          {checkPeople.length ? checkPeople.map((p) => <CheckPerson key={p.id} p={p} readOnly={readOnly} />) : <EmptyState icon={CheckCircle2} title="Nothing to check">New claims show here as members hand them in.</EmptyState>}
        </section>
      )}
      {current === "pay" && (
        <PayRun people={payPeople} sent={byPerson(done.filter((r) => r.status === "paid" && r.paidRecently))} readOnly={readOnly} />
      )}
      {current === "done" && <Done rows={done} />}
    </div>
  );
}

/** How many of a person's claims can be decided now (receipt in). */
const ready = (p: Person) => p.claims.filter((c) => c.status === "beleg_received").length;
const payable = (p: Person) => p.claims.every((c) => !!c.payout);

function CheckPerson({ p, readOnly }: { p: Person; readOnly: boolean }) {
  const waiting = p.claims.filter((c) => c.status === "not_submitted").length;
  return (
    <Card className="overflow-hidden" data-testid="check-person">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-gray-100 px-5 py-3">
        <h3 className="font-semibold text-gray-900">{p.name}</h3>
        <span className="text-sm text-gray-500">
          {plural(p.claims.length, "claim")}
          {waiting > 0 && ` · ${waiting} without paper receipt`}
        </span>
        <span className="ml-auto text-sm font-semibold tabular-nums text-gray-900">{formatCents(p.total)}</span>
      </div>
      <ul className="divide-y divide-gray-100">
        {p.claims.map((c) => (
          <CheckRow key={c.id} c={c} readOnly={readOnly} />
        ))}
      </ul>
    </Card>
  );
}

function ClaimInfo({ c }: { c: ClaimRow }) {
  const warnings = c.flags.filter((f) => f !== "capped");
  return (
    <div className="min-w-0 flex-1">
      <p className="font-medium text-gray-900">
        {c.vendor || claimKindLabel(c.kind)}
        <span className="font-normal text-gray-500"> · {claimKindLabel(c.kind)}</span>
      </p>
      <p className="text-xs text-gray-500">
        {c.eventId ? (
          <Link href={`/events/${c.eventId}/hand-in?from=finance`} className="hover:text-esn">
            {c.role === "oc" ? "OC" : "Helper"} at {c.event} ({c.eventDate})
          </Link>
        ) : (
          <>Not for an event{c.note ? ` – ${c.note}` : ""}</>
        )}
        {c.purchasedOn && ` · bought ${c.purchasedOn}`}
      </p>
      {warnings.length > 0 && (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-800" title={c.rule ?? undefined}>
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {warnings.map((f) => FLAG_LABELS[f as Flag] ?? f.replace(/_/g, " ")).join(", ")}
        </p>
      )}
    </div>
  );
}

function Amount({ c }: { c: ClaimRow }) {
  const shown = pay(c);
  return (
    <div className="text-right">
      <p className="font-semibold tabular-nums text-gray-900">{formatCents(shown)}</p>
      {shown !== c.amount && (
        <p className="text-xs tabular-nums text-gray-500" title={c.rule ?? undefined}>
          of {formatCents(c.amount)}
          {c.flags.includes("capped") ? " · capped" : ""}
        </p>
      )}
    </div>
  );
}

function CheckRow({ c, readOnly }: { c: ClaimRow; readOnly: boolean }) {
  const { run, pending, error, setError } = useAction();
  const [other, setOther] = useState(false);
  const [amount, setAmount] = useState((c.suggested / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const paperIn = c.status === "beleg_received";
  const cents = parseEuroToCents(amount);
  const approve = (value: number) =>
    run(checkReimbursement, { claim_id: c.id, approved_cents: value }, () => setOther(false), `Approved ${formatCents(value)} for ${c.claimant} – it is in Pay now.`);

  return (
    <li className="px-5 py-3 text-sm" data-testid={`claim-${c.vendor}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <ClaimInfo c={c} />
        <Amount c={c} />
        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          <span
            className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", paperIn ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600")}
            title={c.paperIn ? `Paper receipt in: ${c.paperIn}` : undefined}
            data-testid="paper-status"
          >
            {paperIn ? <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Receipt className="h-3.5 w-3.5" aria-hidden="true" />}
            {paperIn ? "Receipt in" : "No paper receipt yet"}
          </span>
          {!readOnly && (
            <>
              <Button size="sm" variant="ghost" aria-expanded={other} onClick={() => setOther(!other)}>
                {other ? "Close" : "Other…"}
              </Button>
              {!paperIn && (
                <ActionButton action={markBelegReceived} input={{ claim_id: c.id }} variant="outline" done={`Paper receipt from ${c.claimant} is in.`}>
                  Receipt in
                </ActionButton>
              )}
              <Button size="sm" variant="success" disabled={pending} onClick={() => approve(c.suggested)} aria-label={`${paperIn ? "Approve" : "Receipt in and approve"} ${formatCents(c.suggested)}`} data-testid="claim-approve">
                <Check className="h-4 w-4" aria-hidden="true" />
                {paperIn ? `Approve ${formatCents(c.suggested)}` : "Receipt in & approve"}
              </Button>
            </>
          )}
        </div>
      </div>
      {other && (
        <div className="mt-3 grid gap-2 rounded-xl bg-gray-50 p-3 sm:grid-cols-2">
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (cents === null) return setError("Enter an amount.");
              approve(cents);
            }}
          >
            <Input aria-label="Amount to pay" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-8 min-w-0 flex-1" />
            <Button size="sm" variant="outline" disabled={pending || cents === null}>
              Approve this amount
            </Button>
          </form>
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              run(rejectReimbursement, { claim_id: c.id, reason }, undefined, `Rejected – ${c.claimant} sees your reason.`);
            }}
          >
            <Input aria-label="Reason for rejecting" placeholder="Reason (the member sees it)" value={reason} onChange={(e) => setReason(e.target.value)} className="h-8 min-w-0 flex-1" required />
            <Button size="sm" variant="outline" className="text-red-700" disabled={pending || !reason.trim()}>
              Reject
            </Button>
          </form>
          {c.rule && <p className="text-xs text-gray-500 sm:col-span-2">Rule: {c.rule}</p>}
        </div>
      )}
      {error && (
        <p className="mt-1 text-right text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="flex items-center gap-1.5">
        <span className="truncate font-mono text-sm text-gray-900">{value}</span>
        <button
          type="button"
          className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          aria-label={`Copy ${label}`}
          onClick={() => {
            void navigator.clipboard?.writeText(value.replace(/\s/g, label === "IBAN" ? "" : " ").trim());
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </dd>
    </div>
  );
}

/**
 * Paying is a run through a list (round 2026-12-20, after feedback): one
 * person after the other, each marked paid when sent, so it is clear how far
 * the run got – and a run left half-done is simply picked up next time: the
 * people still to pay stay in the queue, the ones sent in the last 7 days are
 * ticked off below it and counted in the progress.
 */
const CLOSED = "closed";

function PayRun({ people, sent, readOnly }: { people: Person[]; sent: Person[]; readOnly: boolean }) {
  const queue = people.filter(payable);
  const waiting = people.filter((p) => !payable(p));
  const [openId, setOpenId] = useState<string | null>(null);
  // The first in the queue is open unless another was opened.
  const open = openId === CLOSED ? null : (queue.find((p) => p.id === openId)?.id ?? queue[0]?.id ?? null);
  const sentSum = sent.reduce((s, p) => s + p.total, 0);
  const leftSum = queue.reduce((s, p) => s + p.total, 0);
  const all = queue.length + sent.length;
  const lastSent = sent.flatMap((p) => p.claims).sort((x, y) => (y.paidAt ?? "").localeCompare(x.paidAt ?? ""))[0];

  if (!all && !waiting.length) {
    return (
      <section aria-label="Pay" data-testid="claims-pay">
        <EmptyState icon={CheckCircle2} title="Nothing to pay">
          Approved claims show here, one transfer per person.
        </EmptyState>
      </section>
    );
  }
  return (
    <section aria-label="Pay" className="space-y-3" data-testid="claims-pay">
      {all > 0 && (
        <Card className="px-5 py-4" data-testid="pay-progress">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-semibold text-gray-900">{queue.length ? `${plural(queue.length, "transfer")} to send` : "All sent"}</h3>
            <span className="text-sm text-gray-500" data-testid="pay-progress-count">
              {sent.length} of {all} sent{sent.length ? " (last 7 days)" : ""}
            </span>
            <span className="ml-auto text-sm tabular-nums text-gray-700">
              {formatCents(sentSum)} sent · <strong className="font-semibold text-gray-900">{formatCents(leftSum)} left</strong>
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-label="Transfers sent" aria-valuemin={0} aria-valuemax={all} aria-valuenow={sent.length}>
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${all ? (sent.length / all) * 100 : 0}%` }} />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {lastSent?.paidLabel ? `Last sent ${lastSent.paidLabel}. ` : ""}
            Send each transfer from MESA&apos;s account, then mark it paid – the next one opens. Stop any time: what is left stays here.
          </p>
        </Card>
      )}

      {queue.length > 0 && (
        <ol className="space-y-2" data-testid="pay-queue">
          {queue.map((p, i) => (
            <QueueRow key={p.id} p={p} n={i + 1} open={p.id === open} readOnly={readOnly} onToggle={() => setOpenId(p.id === open ? CLOSED : p.id)} onPaid={() => setOpenId(queue[i + 1]?.id ?? null)} />
          ))}
        </ol>
      )}

      {waiting.length > 0 && (
        <Card className="overflow-hidden" data-testid="pay-waiting">
          <div className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3">
            <h3 className="font-semibold text-gray-900">Waiting for bank details</h3>
            <span className="text-sm text-gray-500">{plural(waiting.length, "person", "people")}</span>
          </div>
          <ul className="divide-y divide-gray-100">
            {waiting.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm" data-testid="transfer">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span className="font-medium text-gray-900">{p.name}</span>
                <span className="text-gray-500">{plural(p.claims.length, "approved claim")} · they see a reminder on their Expenses page</span>
                <span className="ml-auto flex items-center gap-3">
                  {p.email && !readOnly && (
                    <a href={`mailto:${p.email}?subject=${encodeURIComponent("Your ESN MESA reimbursement")}`} className="text-sm font-semibold text-esn hover:underline">
                      Email
                    </a>
                  )}
                  <span className="font-semibold tabular-nums text-gray-900">{formatCents(p.total)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {sent.length > 0 && (
        <Card className="overflow-hidden" data-testid="pay-sent">
          <div className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3">
            <h3 className="font-semibold text-gray-900">Sent</h3>
            <span className="text-sm text-gray-500">last 7 days</span>
          </div>
          <ul className="divide-y divide-gray-100">
            {sent.map((p) => {
              const last = p.claims.map((c) => c.paidLabel).filter(Boolean).sort().at(-1);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm" data-testid="sent-row">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="font-medium text-gray-700">{p.name}</span>
                  <span className="text-xs text-gray-500">{last}</span>
                  <span className="ml-auto tabular-nums text-gray-700">{formatCents(p.total)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}

function QueueRow({ p, n, open, readOnly, onToggle, onPaid }: { p: Person; n: number; open: boolean; readOnly: boolean; onToggle: () => void; onPaid: () => void }) {
  const { run, pending, error, confirm } = useAction();
  const details = p.claims.find((c) => c.payout)?.payout ?? null;
  const iban = details?.iban ? details.iban.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim() : null;
  const events = [...new Set(p.claims.map((c) => c.event).filter(Boolean))];
  const reference = `ESN MESA reimbursement${events.length ? ` – ${events.slice(0, 2).join(", ")}${events.length > 2 ? " …" : ""}` : ""}`;
  const markPaid = async () => {
    const ok = await confirm({
      title: `Did you send ${formatCents(p.total)} to ${p.name}?`,
      body: "Their claims are marked paid and the bank or PayPal details are deleted.",
      confirmLabel: "Yes, it's sent",
    });
    if (ok) run(payClaims, { claim_ids: p.claims.map((c) => c.id) }, onPaid, `${p.name}: marked paid.`);
  };
  return (
    <li className={cn("overflow-hidden rounded-2xl border bg-white shadow-card", open ? "border-esn/40 ring-2 ring-esn/10" : "border-gray-200")} data-testid="transfer">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-3 text-left">
        <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold", open ? "bg-esn text-white" : "bg-gray-100 text-gray-600")}>{n}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-900">{p.name}</span>
          <span className="block text-xs text-gray-500">
            {details?.method === "paypal" ? "PayPal" : "Bank transfer"} · {plural(p.claims.length, "claim")}
          </span>
        </span>
        <span className="text-lg font-bold tabular-nums text-gray-900" data-testid="transfer-total">
          {formatCents(p.total)}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-400 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div className="border-t border-gray-100">
          {details && !readOnly ? (
            <dl className="mx-5 mt-4 grid gap-3 rounded-xl bg-gray-50 p-3 sm:grid-cols-3">
              {details.method === "paypal" ? (
                <CopyField label="PayPal" value={details.paypal ?? "–"} />
              ) : (
                <>
                  <CopyField label="Account holder" value={details.holder ?? p.name} />
                  <CopyField label="IBAN" value={iban ?? "–"} />
                </>
              )}
              <CopyField label="Reference" value={reference} />
            </dl>
          ) : (
            <p className="mx-5 mt-4 text-xs text-gray-500">Bank details: Finance only.</p>
          )}
          <ul className="mt-2 divide-y divide-gray-100">
            {p.claims.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start gap-4 px-5 py-2.5 text-sm">
                <ClaimInfo c={c} />
                <Amount c={c} />
              </li>
            ))}
          </ul>
          {!readOnly && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-100 bg-gray-50/60 px-5 py-3">
              {error && (
                <p className="mr-auto text-xs text-red-600" role="alert">
                  {error}
                </p>
              )}
              <span className="text-xs text-gray-500">Sent {formatCents(p.total)}?</span>
              <Button variant="success" disabled={pending} onClick={markPaid} data-testid="transfer-paid">
                <Check className="h-4 w-4" aria-hidden="true" /> Mark paid
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const DONE_SHOWN = 60;

function Done({ rows }: { rows: ClaimRow[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const found = useMemo(() => (needle ? rows.filter((r) => `${r.claimant} ${r.event} ${r.vendor} ${r.note}`.toLowerCase().includes(needle)) : rows), [rows, needle]);
  const months = useMemo(() => {
    const m = new Map<string, ClaimRow[]>();
    for (const r of found.slice(0, DONE_SHOWN)) {
      const key = r.status === "paid" && r.paidMonth ? r.paidMonth : "rejected";
      m.set(key, [...(m.get(key) ?? []), r]);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "rejected" ? 1 : b === "rejected" ? -1 : b.localeCompare(a)));
  }, [found]);
  return (
    <section aria-label="Done" className="space-y-3" data-testid="claims-done">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" aria-hidden="true" />
        <Input aria-label="Search claims" type="search" placeholder="Search by name, event or shop" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
      </div>
      {!months.length && <EmptyState title={needle ? "Nothing found" : "Nothing done yet"}>{needle ? "Try another name, event or shop." : "Paid and rejected claims show here."}</EmptyState>}
      {months.map(([month, list]) => (
        <Card key={month} className="overflow-hidden">
          <div className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3">
            <h3 className="font-semibold text-gray-900">{month === "rejected" ? "Rejected" : `Paid in ${monthLabel(`${month}-01`)}`}</h3>
            <span className="text-sm text-gray-500">{plural(list.length, "claim")}</span>
            {month !== "rejected" && <span className="ml-auto text-sm font-semibold tabular-nums">{formatCents(list.reduce((s, r) => s + pay(r), 0))}</span>}
          </div>
          <ul className="divide-y divide-gray-100">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start gap-4 px-5 py-2.5 text-sm">
                <div className="w-full sm:w-40">
                  <p className="font-medium text-gray-900">{r.claimant}</p>
                </div>
                <ClaimInfo c={r} />
                <div className="text-right">
                  <p className={cn("tabular-nums", r.status === "rejected" ? "text-gray-500 line-through" : "font-semibold text-gray-900")}>{formatCents(r.status === "rejected" ? r.amount : pay(r))}</p>
                  {r.status === "rejected" && r.rejectedReason && <p className="max-w-[14rem] text-xs text-gray-500">{r.rejectedReason}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {found.length > DONE_SHOWN && <p className="text-xs text-gray-500">The newest {DONE_SHOWN}. Search to find older ones.</p>}
    </section>
  );
}
