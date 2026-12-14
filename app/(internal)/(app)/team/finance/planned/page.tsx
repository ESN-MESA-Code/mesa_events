import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, formatCents, formatDate, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { loadMoney } from "@/lib/financeBalance";
import { ACCOUNT_LABELS, EVENT_GRACE_DAYS, type AccountKey, type AccountNow } from "@/lib/financeMoney";
import { plural } from "@/lib/plural";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { Fold, FoldCard, RevealOnHash } from "@/components/Fold";
import { MoneySum } from "@/components/finance/MoneySum";
import { TripBudgetForm } from "../FinanceClient";
import { BalanceForm, DeleteBalance } from "./BalanceForms";

export const metadata: Metadata = { title: "Planned balance" };

function known(a: AccountNow): string {
  if (!a.known) return "No balance known yet.";
  const from = a.known.importId ? `Balance given with the import, ${formatDate(a.known.day)}` : `Noted for ${formatDate(a.known.day)}`;
  return a.since.count ? `${from}, then ${plural(a.since.count, "imported payment")} (${formatCents(a.since.cents)})` : from;
}

/** One kind of promised money: its sum, and what it is made of when unfolded. */
function Promised({ title, cents, hint, open = false, id, children }: { title: string; cents: number; hint: string; open?: boolean; id: string; children: React.ReactNode }) {
  return (
    <Fold defaultOpen={open} id={id} className="group scroll-mt-4" data-testid={`promised-${id}`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-xs text-gray-400 transition-transform group-open:rotate-90">
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-gray-900">{title}</span>
          <span className="block text-xs text-gray-500">{hint}</span>
        </span>
        <span className="text-sm font-semibold tabular-nums">{formatCents(cents)}</span>
      </summary>
      <div className="px-5 pb-4 pl-11 text-sm">{children}</div>
    </Fold>
  );
}

// The planned balance (round 2026-12-14): the money MESA has, what is
// promised already – each euro with where it comes from – and what is left.
// Balances are noted here, trip budgets are set here.
export default async function PlannedPage() {
  const viewer = await requirePageRole(["finance"], { executiveMayRead: true, page: "Finance" });
  const canAct = hasRole(viewer.roles, "finance");
  const supabase = await createSessionClient();
  const nowIso = new Date(nowMs()).toISOString();
  const today = berlinDate(nowIso);
  const [m, { data: noted }, { data: trips }] = await Promise.all([
    loadMoney(supabase, today),
    supabase.from("account_balances").select("id, account, as_of, cents, note, created_by").order("as_of", { ascending: false }).order("created_at", { ascending: false }).limit(12),
    supabase.from("events").select("id, title, starts_at, trip_budgets(amount_cents)").eq("type", "weekend_trip").not("status", "in", "(dropped,cancelled)").gte("starts_at", nowIso).order("starts_at"),
  ]);

  return (
    <>
      <PageHeader title="Finance" description="How much of MESA's money is still free once everything promised has been paid.">
        {!canAct && <Badge className="self-center">Read-only (executive)</Badge>}
      </PageHeader>
      <RevealOnHash />
      <FinanceTabs current="planned" />
      <div className="space-y-6">
        <MoneySum m={m} />

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Already promised</CardTitle>
            <span className="font-semibold tabular-nums">{formatCents(m.promised)}</span>
          </CardHeader>
          <div className="divide-y divide-gray-100 border-t border-gray-100">
            <Promised id="events" title="Planned for events" cents={m.sums.events} hint={`Trip budgets, approved pre-approvals and event budgets, less what was spent and claimed. An event leaves this list ${EVENT_GRACE_DAYS} days after it.`} open={m.sums.events > 0}>
              {!m.events.length ? (
                <p className="text-gray-500">No upcoming event has planned spending.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full" data-testid="planned-events">
                    <thead className="text-left text-xs text-gray-500">
                      <tr>
                        <th className="py-1.5 pr-3 font-medium">Event</th>
                        <th className="py-1.5 pr-3 text-right font-medium">Planned</th>
                        <th className="py-1.5 pr-3 text-right font-medium">Used up</th>
                        <th className="py-1.5 text-right font-medium">Still to come</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {m.events.map((e) => (
                        <tr key={e.id}>
                          <td className="py-1.5 pr-3">
                            <Link href={`/events/${e.id}`} className="hover:text-esn">
                              {e.title}
                            </Link>
                            <span className="block text-xs text-gray-500">
                              {formatDate(e.day)} ·{" "}
                              {[e.budget && `budget ${formatCents(e.budget)}`, e.tripBudget && `trip budget ${formatCents(e.tripBudget)}`, e.preapproved && `pre-approved ${formatCents(e.preapproved)}`].filter(Boolean).join(" + ")}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">{formatCents(e.planned)}</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-gray-500">{formatCents(e.used)}</td>
                          <td className="py-1.5 text-right font-medium tabular-nums">{formatCents(e.left)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Link href="/team/finance/budget#event-budgets" className="mt-2 inline-block text-esn hover:underline">
                Plan an event&apos;s spending →
              </Link>
            </Promised>

            <Promised id="claims" title="Open claims" cents={m.sums.claims} hint="Reimbursements that are not paid yet: the approved amount, or the suggested one before the check.">
              {!m.claims.length ? (
                <p className="text-gray-500">Every claim is paid.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {m.claims.slice(0, 15).map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {c.who} · {c.vendor}
                        <span className="block text-xs text-gray-500">
                          {c.event}
                          {c.approved ? "" : " · not checked yet"}
                        </span>
                      </span>
                      <span className="tabular-nums">{formatCents(c.cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/team/finance/claims" className="mt-2 inline-block text-esn hover:underline">
                {m.claims.length > 15 ? `All ${m.claims.length} claims →` : "Claims →"}
              </Link>
            </Promised>

            <Promised id="aside" title="Set aside in the budget" cents={m.sums.aside} hint="Spending lines of the semester budget marked “set aside”, less what was spent in their category without an event.">
              {!m.aside.length ? (
                <p className="text-gray-500">Nothing is set aside. Mark a spending line in the semester budget to take it off here.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {m.aside.map((a) => (
                    <li key={`${a.semester}:${a.categoryId}`} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {a.category}
                        {a.labels.length > 0 && `: ${a.labels.join(", ")}`}
                        <span className="block text-xs text-gray-500">
                          {formatCents(a.planned)} planned{a.used > 0 ? `, ${formatCents(a.used)} spent` : ""}
                        </span>
                      </span>
                      <span className="tabular-nums">{formatCents(a.left)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/team/finance/budget" className="mt-2 inline-block text-esn hover:underline">
                Semester budget →
              </Link>
            </Promised>

            <Promised id="on-the-way" title="Paid, not on a statement yet" cents={m.sums.onTheWay} hint="Claims marked as paid and spending booked by hand that the account balance above does not show yet.">
              {!m.onTheWay.length ? (
                <p className="text-gray-500">Every payment is in the account balances.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {m.onTheWay.slice(0, 20).map((o) => (
                    <li key={o.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        {o.label}
                        <span className="block text-xs text-gray-500">
                          {formatDate(o.day)} · {ACCOUNT_LABELS[o.account]}
                        </span>
                      </span>
                      <span className="tabular-nums">{formatCents(o.cents)}</span>
                    </li>
                  ))}
                  {m.onTheWay.length > 20 && <li className="py-1.5 text-xs text-gray-500">and {m.onTheWay.length - 20} more</li>}
                </ul>
              )}
              <Link href="/team/finance/import" className="mt-2 inline-block text-esn hover:underline">
                Import the latest statement →
              </Link>
            </Promised>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actual money</CardTitle>
            <span className="font-semibold tabular-nums">{formatCents(m.actual)}</span>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-gray-100 text-sm" data-testid="accounts">
              {m.accounts.map((a) => (
                <li key={a.account} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    {ACCOUNT_LABELS[a.account]}
                    <span className="block text-xs text-gray-500">{known(a)}</span>
                  </span>
                  <span className="font-medium tabular-nums">{a.cents === null ? "–" : formatCents(a.cents)}</span>
                </li>
              ))}
              {m.boxes.map((b) => (
                <li key={b.name} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    {b.name}
                    <span className="block text-xs text-gray-500">Cash box, as last counted</span>
                  </span>
                  <span className="font-medium tabular-nums">{formatCents(b.cents)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <FoldCard title="Set trip budgets" id="trips" testId="trip-budgets">
          <p className="mb-2 text-sm text-gray-500">What a weekend trip may spend on social activities. It comes off the planned balance as soon as it is set.</p>
          {!trips?.length ? (
            <EmptyState>No upcoming weekend trips.</EmptyState>
          ) : (
            <ul className="divide-y divide-gray-100 text-sm">
              {trips.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="font-medium">{t.title}</span>
                  <span className="text-gray-500">{formatDate(t.starts_at)}</span>
                  <span className="ml-auto">
                    <TripBudgetForm eventId={t.id} current={(t.trip_budgets as { amount_cents: number } | null)?.amount_cents ?? null} disabled={!canAct} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </FoldCard>

        {(canAct || !!noted?.length) && (
          <FoldCard title="Note an account balance by hand" id="note" testId="balances">
            <p className="mb-3 text-sm text-gray-500">
              Not needed when you import: the PayPal file brings its balance, and the bank import asks for it. Payments imported later are added to the latest balance.
            </p>
            {canAct && <BalanceForm today={today} />}
            {!!noted?.length && (
              <ul className="mt-4 divide-y divide-gray-100 text-sm">
                {noted.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-2 py-1.5">
                    <span className="tabular-nums text-gray-500">{formatDate(b.as_of)}</span>
                    <span>{ACCOUNT_LABELS[b.account as AccountKey]}</span>
                    <span className="font-medium tabular-nums">{formatCents(b.cents)}</span>
                    {b.note && <span className="text-xs text-gray-500">{b.note}</span>}
                    <span className="ml-auto text-xs text-gray-400">{b.created_by}</span>
                    {canAct && <DeleteBalance id={b.id} />}
                  </li>
                ))}
              </ul>
            )}
          </FoldCard>
        )}
      </div>
    </>
  );
}
