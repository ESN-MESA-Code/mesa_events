"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Button, EmptyState, Input, Select } from "@/components/ui";
import { useAction } from "@/components/ActionButton";
import { acceptSuggestions, bookPayment, bookPayments, ignorePayments, unbookPayment } from "@/app/actions/payments";
import { formatCents, formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";

export interface Option {
  id: string;
  label: string;
  day: string;
}

export interface InboxPayment {
  id: string;
  source: "paypal" | "bank";
  externalId: string;
  day: string;
  type: string;
  name: string;
  email: string;
  gross: number;
  fee: number;
  text: string;
  status: "open" | "booked" | "ignored";
  suggestion: string;
  /** `aside`: why it is probably not new income or spending. */
  suggested: { aside: string; linkId: string | null; categoryId: string | null; eventId: string | null; internalEventId: string | null };
  booked: { category: string; target: string | null; description: string; by: string | null } | null;
  ignoreReason: string;
}

interface Category {
  id: string;
  name: string;
  direction: "income" | "expense";
  active: boolean;
}

interface LinkOption {
  id: string;
  label: string;
  categoryId: string;
  eventId: string | null;
  internalEventId: string | null;
  amount: number | null;
  active: boolean;
}

const IGNORE_REASONS = ["Transfer between MESA's own accounts", "Reimbursement of a claim", "Already in the ledger", "Private payment by mistake (sent back)", "Listed twice", "Not MESA's money (passed on)"];

/** "event:<id>" / "internal:<id>" / "" */
type Target = string;
const targetOf = (eventId: string | null, internalId: string | null): Target => (eventId ? `event:${eventId}` : internalId ? `internal:${internalId}` : "");
const splitTarget = (t: Target) => ({ event_id: t.startsWith("event:") ? t.slice(6) : null, internal_event_id: t.startsWith("internal:") ? t.slice(9) : null });

function TargetSelect({ value, onChange, events, internals, day, id }: { value: Target; onChange: (v: Target) => void; events: Option[]; internals: Option[]; day?: string; id: string }) {
  // Events around the payment's day first.
  const near = (o: Option) => (day ? Math.abs(Date.parse(o.day) - Date.parse(day)) : 0);
  const ev = [...events].sort((a, b) => near(a) - near(b)).slice(0, 40);
  const ie = [...internals].sort((a, b) => near(a) - near(b)).slice(0, 30);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Event or office hour">
      <option value="">– no event –</option>
      <optgroup label="Events (nearest first)">
        {ev.map((o) => (
          <option key={o.id} value={`event:${o.id}`}>
            {o.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Office hours and internal events">
        {ie.map((o) => (
          <option key={o.id} value={`internal:${o.id}`}>
            {o.label}
          </option>
        ))}
      </optgroup>
    </Select>
  );
}

function LabelForm({ p, categories, events, internals, links, onDone }: { p: InboxPayment; categories: Category[]; events: Option[]; internals: Option[]; links: LinkOption[]; onDone: () => void }) {
  const { run, pending, error } = useAction();
  const dir = p.gross > 0 ? "income" : "expense";
  const choices = categories.filter((c) => c.direction === dir && (c.active || c.id === p.suggested.categoryId));
  const [category, setCategory] = useState(p.suggested.categoryId && choices.some((c) => c.id === p.suggested.categoryId) ? p.suggested.categoryId : "");
  const [target, setTarget] = useState<Target>(targetOf(p.suggested.eventId, p.suggested.internalEventId));
  const [link, setLink] = useState(dir === "income" ? (p.suggested.linkId ?? "") : "");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState(IGNORE_REASONS[0]);
  const usable = links.filter((l) => l.active || l.id === link);
  const field = "block space-y-1 text-xs text-gray-600";
  return (
    <div className="mt-3 rounded-lg bg-gray-50 p-4" data-testid={`label-form-${p.id}`}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(bookPayment, { id: p.id, category_id: category, ...splitTarget(target), link_id: link || null, description, suggested: false }, onDone, "Payment booked.");
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>
            <span>What was it for?</span>
            <Select value={category} onChange={(e) => setCategory(e.target.value)} required>
              <option value="">Choose…</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label className={field}>
            <span>Event (optional)</span>
            <TargetSelect id={`target-${p.id}`} value={target} onChange={setTarget} events={events} internals={internals} day={p.day} />
          </label>
          <label className={field}>
            <span>Text in the ledger (optional)</span>
            <Input placeholder={p.text.slice(0, 60)} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
          </label>
          {dir === "income" && (
            <label className={field}>
              <span>PayPal QR code (optional)</span>
              <Select
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  const l = links.find((x) => x.id === e.target.value);
                  if (l) {
                    setCategory(l.categoryId);
                    setTarget(targetOf(l.eventId, l.internalEventId));
                  }
                }}
              >
                <option value="">– none –</option>
                {usable.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                    {l.amount ? ` (${formatCents(l.amount)})` : ""}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <Button size="sm" disabled={pending || !category}>
          Book
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3 text-sm text-gray-600">
        <span>Not new income or spending?</span>
        <Select aria-label="Why to set it aside" className="h-8 w-auto max-w-full py-1" value={reason} onChange={(e) => setReason(e.target.value)}>
          {IGNORE_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(ignorePayments, { ids: [p.id], reason }, onDone, "Payment set aside.")}>
          Set aside
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}

const suggests = (p: InboxPayment) => !!(p.suggested.categoryId || p.suggested.aside);
const accepted = (d: { booked: number; aside: number }) => [d.booked && `${d.booked} booked`, d.aside && `${d.aside} set aside`].filter(Boolean).join(", ") + ".";
const BOOKED_BY: Record<string, string> = { reference: "Booked by its reference", pretix: "Booked by its pretix order", suggestion: "Suggestion accepted", manual: "Labelled by hand" };

interface RowProps {
  p: InboxPayment;
  selected: boolean;
  onSelect: (v: boolean) => void;
  canAct: boolean;
  categories: Category[];
  events: Option[];
  internals: Option[];
  links: LinkOption[];
}

/** One payment on one line: who and what for, when and where, how much, what to do. */
function Row({ p, selected, onSelect, canAct, categories, events, internals, links }: RowProps) {
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);
  const incoming = p.gross > 0;
  const catName = categories.find((c) => c.id === p.suggested.categoryId)?.name;
  const target = p.suggested.eventId
    ? events.find((e) => e.id === p.suggested.eventId)?.label
    : p.suggested.internalEventId
      ? internals.find((e) => e.id === p.suggested.internalEventId)?.label
      : null;
  const isOpen = p.status === "open";
  const who = p.name || p.email;
  return (
    <li className={cn("px-5 py-3 text-sm", selected && "bg-blue-50/50")} data-testid={`payment-${p.externalId}`}>
      <div className="flex items-start gap-3">
        {canAct && isOpen && <input type="checkbox" className="mt-1" checked={selected} onChange={(e) => onSelect(e.target.checked)} aria-label={`Select payment from ${who || p.text}`} />}
        <div className={cn("grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5", canAct ? "md:grid-cols-[minmax(0,1fr)_7.5rem_7rem_10.5rem]" : "md:grid-cols-[minmax(0,1fr)_7.5rem_7rem]")}>
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900" title={[p.name, p.email].filter(Boolean).join(", ")}>
              {who || p.text || "No name given"}
            </p>
            {who && p.text && (
              <p className="truncate text-xs text-gray-500" title={p.text}>
                {p.text}
              </p>
            )}
            {isOpen && p.suggestion && (
              <p className={cn("mt-1 text-xs", p.suggestion.startsWith("Could not") ? "text-red-700" : "text-violet-800")} data-testid="suggestion">
                {catName && (
                  <strong className="font-semibold">
                    {catName}
                    {target ? `, ${target}` : ""}:{" "}
                  </strong>
                )}
                {p.suggested.aside && <strong className="font-semibold">Set aside: </strong>}
                {p.suggestion}
              </p>
            )}
            {p.status === "booked" && p.booked && (
              <p className="mt-1 text-xs text-emerald-700" title={BOOKED_BY[p.booked.by ?? ""]}>
                {p.booked.category}
                {p.booked.target ? `, ${p.booked.target}` : ""}
              </p>
            )}
            {p.status === "ignored" && <p className="mt-1 text-xs text-gray-600">{p.ignoreReason}</p>}
          </div>
          <div className="text-right md:order-3">
            <p className={cn("font-semibold tabular-nums", incoming ? "text-emerald-700" : "text-gray-900")}>
              {incoming ? "+" : "−"}
              {formatCents(Math.abs(p.gross))}
            </p>
            {p.fee !== 0 && <p className="text-xs tabular-nums text-gray-500">fee {formatCents(Math.abs(p.fee))}</p>}
          </div>
          <div className="self-center text-xs text-gray-500 md:order-2 md:self-start md:pt-0.5" title={p.type}>
            <span className="md:block">{formatDate(p.day)}</span>
            <span className="md:hidden"> · </span>
            <span>{p.source === "bank" ? "Bank" : "PayPal"}</span>
          </div>
          {canAct && (
            <div className="flex items-center justify-end gap-1 md:order-4">
              {isOpen ? (
                <>
                  <Button size="sm" variant={suggests(p) || open ? "ghost" : "outline"} aria-expanded={open} onClick={() => setOpen(!open)}>
                    {open ? "Close" : suggests(p) ? "Change" : "Label"}
                  </Button>
                  {suggests(p) && (
                    <Button size="sm" variant="success" disabled={pending} onClick={() => run(acceptSuggestions, { ids: [p.id] }, undefined, p.suggested.aside ? "Set aside." : "Booked as suggested.")}>
                      Accept
                    </Button>
                  )}
                </>
              ) : (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(unbookPayment, { id: p.id }, undefined, "Open again.")}>
                  <Undo2 className="mr-1 h-4 w-4" aria-hidden="true" /> Undo
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-right text-xs text-red-600">{error}</p>}
      {open && <LabelForm p={p} categories={categories} events={events} internals={internals} links={links} onDone={() => setOpen(false)} />}
    </li>
  );
}

function BulkBar({ ids, rows, categories, events, internals, onDone }: { ids: string[]; rows: InboxPayment[]; categories: Category[]; events: Option[]; internals: Option[]; onDone: () => void }) {
  const { run, pending, error, toast } = useAction();
  const chosen = rows.filter((r) => ids.includes(r.id));
  const dirs = new Set(chosen.map((r) => (r.gross > 0 ? "income" : "expense")));
  const dir = dirs.size === 1 ? [...dirs][0] : null;
  const choices = categories.filter((c) => c.active && c.direction === dir);
  const [category, setCategory] = useState("");
  const [target, setTarget] = useState<Target>("");
  const withSuggestion = chosen.filter(suggests).length;
  const total = chosen.reduce((s, r) => s + r.gross, 0);
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2 text-sm" data-testid="bulk-bar">
      <span className="font-medium">
        {chosen.length} selected · {formatCents(total)}
      </span>
      {withSuggestion > 0 && (
        <Button size="sm" variant="success" disabled={pending} onClick={() => run(acceptSuggestions, { ids }, onDone, accepted)}>
          Accept {plural(withSuggestion, "suggestion")}
        </Button>
      )}
      {dir ? (
        <span className="flex flex-wrap items-center gap-1.5">
          <Select aria-label="Category for the selected" className="h-8 py-1 w-48" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Category…</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <span className="w-56">
            <TargetSelect id="bulk-target" value={target} onChange={setTarget} events={events} internals={internals} day={chosen[0]?.day} />
          </span>
          <Button
            size="sm"
            disabled={pending || !category}
            onClick={() =>
              run(bookPayments, { ids, category_id: category, ...splitTarget(target) }, (d: { booked: number; errors: string[] }) => {
                if (d.errors.length) toast(`Some could not be booked: ${d.errors[0]}`);
                onDone();
              }, (d: { booked: number }) => `${d.booked} booked.`)
            }
          >
            Book selected
          </Button>
        </span>
      ) : (
        <span className="text-xs text-gray-600">Income and spending mixed – select one kind to book them together.</span>
      )}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(ignorePayments, { ids, reason: IGNORE_REASONS[0] }, onDone, "Set aside as transfers.")}>
        Set aside as transfers
      </Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function InboxList({
  rows,
  show,
  canAct,
  categories,
  events,
  internals,
  links,
  emptyHint,
}: {
  rows: InboxPayment[];
  show: "open" | "booked" | "ignored";
  canAct: boolean;
  categories: Category[];
  events: Option[];
  internals: Option[];
  links: LinkOption[];
  emptyHint: React.ReactNode;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const { run, pending } = useAction();
  if (!rows.length) return <EmptyState>{emptyHint}</EmptyState>;
  const bulk = canAct && show === "open";
  const groups =
    show === "open"
      ? [
          { key: "suggested", title: "With a suggestion", rows: rows.filter(suggests) },
          { key: "label", title: "Needs a label", rows: rows.filter((r) => !suggests(r)) },
        ].filter((g) => g.rows.length)
      : [{ key: "all", title: "", rows }];
  const toggle = (ids: string[], on: boolean) => setSelected((s) => (on ? [...new Set([...s, ...ids])] : s.filter((x) => !ids.includes(x))));
  return (
    <div className={cn(!groups[0].title && "border-t border-gray-100")}>
      {bulk && selected.length > 0 && <BulkBar ids={selected} rows={rows} categories={categories} events={events} internals={internals} onDone={() => setSelected([])} />}
      {groups.map((g) => (
        <section key={g.key} aria-label={g.title || undefined} data-testid={`payments-${g.key}`}>
          {g.title && (
            <div className="flex min-h-12 items-center gap-3 border-y border-gray-100 bg-gray-50 px-5 py-2 text-sm">
              {bulk && (
                <input
                  type="checkbox"
                  aria-label={`Select all: ${g.title}`}
                  checked={g.rows.every((r) => selected.includes(r.id))}
                  onChange={(e) =>
                    toggle(
                      g.rows.map((r) => r.id),
                      e.target.checked
                    )
                  }
                />
              )}
              <h2 className="font-semibold text-gray-900">
                {g.title} <span className="ml-1 font-normal tabular-nums text-gray-500">{g.rows.length}</span>
              </h2>
              {bulk && g.key === "suggested" && g.rows.length > 1 && !selected.length && (
                <Button size="sm" variant="outline" className="ml-auto" disabled={pending} onClick={() => run(acceptSuggestions, { ids: g.rows.map((r) => r.id) }, undefined, accepted)}>
                  Accept all {g.rows.length}
                </Button>
              )}
            </div>
          )}
          <ul className="divide-y divide-gray-100">
            {g.rows.map((p) => (
              <Row key={p.id} p={p} selected={selected.includes(p.id)} onSelect={(v) => toggle([p.id], v)} canAct={canAct} categories={categories} events={events} internals={internals} links={links} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
