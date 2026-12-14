import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, berlinInputToIso, formatCents, formatDate, formatShortDate, nowMs } from "@/lib/dates";
import { addDays } from "@/lib/month";
import { allRows } from "@/lib/supabase/allRows";
import { hasRole } from "@/lib/roles";
import { parseSemesterKey, semesterFor } from "@/lib/internal";
import { SemesterNav } from "@/components/finance/SemesterNav";
import { METHOD_LABELS, byCategory, perEvent, totals, type CashRow, type ClaimRow, type LedgerRow } from "@/lib/finance";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { Segments } from "@/components/finance/Segments";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";
import { Categories, EntryActions, EntryForm, type Category, type EntryValues } from "./LedgerClient";
import { FoldCard } from "@/components/Fold";

export const metadata: Metadata = { title: "Ledger" };

type View = "bookings" | "events" | "categories";
const VIEWS: Array<[View, string]> = [
  ["bookings", "Bookings"],
  ["events", "By event"],
  ["categories", "By category"],
];

// The books (round 2026-10-30, one view at a time since 2026-12-14), one
// semester at a time: every booking (income and spending with categories –
// merch, an event's revenue, Belege paid straight from the MESA bank
// account), each event's result with its claims, and the sums per category.
// Executives read it.
export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ view?: string; semester?: string; year?: string; direction?: string; category?: string; beleg?: string; source?: string; q?: string }> }) {
  const viewer = await requirePageRole(["finance"], { executiveMayRead: true, page: "Finance" });
  const canAct = hasRole(viewer.roles, "finance");
  const supabase = await createSessionClient();
  const now = nowMs();
  const today = berlinDate(new Date(now).toISOString());
  const sp = await searchParams;
  const asSemester = parseSemesterKey(sp.semester) ?? semesterFor(today);
  // A calendar year instead (from the tax reports).
  const year = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : null;
  const semester = year ? { ...asSemester, name: String(year), from: `${year}-01-01`, to: `${year}-12-31` } : asSemester;
  const filter = {
    direction: sp.direction === "income" || sp.direction === "expense" ? sp.direction : null,
    category: /^[0-9a-f-]{36}$/.test(sp.category ?? "") ? sp.category! : null,
    beleg: sp.beleg === "missing",
    source: sp.source === "paypal" || sp.source === "bank" || sp.source === "manual" || sp.source === "cash" ? sp.source : null,
    q: (sp.q ?? "").trim().slice(0, 100),
  };
  const view: View = VIEWS.find(([v]) => v === sp.view)?.[0] ?? "bookings";
  const period = year ? `year=${year}` : `semester=${asSemester.key}`;
  const filtered = !!(filter.direction || filter.category || filter.beleg || filter.source || filter.q);
  const fromIso = berlinInputToIso(`${semester.from}T00:00`);
  const toIso = berlinInputToIso(`${addDays(semester.to, 1)}T00:00`);

  const [entries, { data: categories }, claims, { data: boxes }, { data: events }] = await Promise.all([
    allRows((a, b) => supabase
      .from("finance_entries")
      .select("id, direction, category_id, event_id, internal_event_id, cash_report_id, payment_id, is_fee, amount_cents, booked_on, description, counterparty, payment_method, beleg_ref, beleg_received, note, finance_categories(name), events(title), internal_events(title), payments(source, external_id)")
      .gte("booked_on", semester.from)
      .lte("booked_on", semester.to)
      .order("booked_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b)),
    supabase.from("finance_categories").select("id, name, direction, active").order("sort").order("name"),
    allRows((a, b) => supabase.from("reimbursements").select("event_id, status, suggested_cents, approved_cents, events!inner(starts_at)").gte("events.starts_at", fromIso).lt("events.starts_at", toIso).order("id").range(a, b)),
    supabase.from("cash_reports").select("id, event_id, internal_event_id, opening_cents, closing_cents, closed_at, events(starts_at), internal_events(starts_at)"),
    supabase.from("events").select("id, title, starts_at").eq("source", "platform").not("status", "in", "(draft,dropped)").gte("starts_at", fromIso).lt("starts_at", toIso).order("starts_at"),
  ]);
  const sourceOf = (e: (typeof entries)[number]) => (e.payments as { source: string; external_id: string } | null)?.source ?? (e.cash_report_id ? "cash" : "manual");
  const needle = filter.q.toLowerCase();
  const shownEntries = entries.filter(
    (e) =>
      (!filter.direction || e.direction === filter.direction) &&
      (!filter.category || e.category_id === filter.category) &&
      (!filter.beleg || (e.direction === "expense" && !e.beleg_received)) &&
      (!filter.source || sourceOf(e) === filter.source) &&
      (!needle || [e.description, e.counterparty, e.beleg_ref, e.note, (e.events as { title: string } | null)?.title ?? ""].some((t) => t.toLowerCase().includes(needle)))
  );
  const booked = new Set(entries.map((e) => e.cash_report_id).filter(Boolean));
  const { data: allBooked } = await supabase.from("finance_entries").select("cash_report_id").not("cash_report_id", "is", null);
  for (const b of allBooked ?? []) booked.add(b.cash_report_id);

  const ledger: LedgerRow[] = entries.map((e) => ({
    direction: e.direction as LedgerRow["direction"],
    amount_cents: e.amount_cents,
    category: (e.finance_categories as { name: string } | null)?.name ?? "?",
    event_id: e.event_id,
    booked_on: e.booked_on,
  }));
  const claimRows: ClaimRow[] = claims.map((c) => ({ event_id: c.event_id, status: c.status, suggested_cents: c.suggested_cents, approved_cents: c.approved_cents }));
  const inPeriod = (iso: string | undefined) => !!iso && iso >= fromIso && iso < toIso;
  const cash: CashRow[] = (boxes ?? [])
    .filter((b) => inPeriod((b.events as { starts_at: string } | null)?.starts_at ?? (b.internal_events as { starts_at: string } | null)?.starts_at))
    .map((b) => ({ event_id: b.event_id, internal_event_id: b.internal_event_id, opening_cents: b.opening_cents, closing_cents: b.closing_cents, closed: !!b.closed_at, booked: booked.has(b.id) }));
  const t = totals(ledger, claimRows, cash);
  const categoriesSum = byCategory(ledger);
  const eventTotals = perEvent(ledger, claimRows, cash);
  const eventList = events ?? [];
  const moved = (id: string) => {
    const et = eventTotals.get(id);
    return !!et && (et.income || et.expenses || et.reimbursementsPaid || et.reimbursementsDue || et.reimbursementsOpen || et.cashUnbooked || et.net) !== 0;
  };
  const withMoney = eventList.filter((e) => moved(e.id));
  const withoutMoney = eventList.filter((e) => !moved(e.id));
  const eventOptions = eventList.map((e) => ({ id: e.id, label: `${formatDate(e.starts_at)} · ${e.title}` }));
  const cats = (categories ?? []) as Category[];

  const figures: Array<[string, number, string?]> = [
    ["Income", t.income],
    ["Spending", t.expenses],
    ["Reimbursements", t.reimbursementsPaid + t.reimbursementsDue],
    ["Result", t.net, t.net < 0 ? "text-red-700" : "text-emerald-700"],
  ];

  return (
    <>
      <PageHeader title="Finance" description="Every booking, and what events and categories add up to.">
        <div className="flex flex-wrap items-center gap-2">
          {!canAct && <Badge data-testid="read-only">Read-only (executive)</Badge>}
          {year ? (
            <span className="flex items-center gap-2 font-semibold">
              {year}
              <Link href="/team/finance/ledger" className="text-sm font-normal text-esn hover:underline">
                back to semesters
              </Link>
            </span>
          ) : (
            <SemesterNav semester={semester} path="/team/finance/ledger" extra={view === "bookings" ? "" : `&view=${view}`} />
          )}
        </div>
      </PageHeader>
      <FinanceTabs current="ledger" />
      <div className="space-y-6">
        <dl className="grid gap-x-4 gap-y-2 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm sm:grid-cols-4" data-testid="ledger-figures">
          {figures.map(([label, cents, tone]) => (
            <div key={label} className="flex items-baseline justify-between gap-2 sm:block">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className={cn("text-lg font-semibold tabular-nums", tone)}>{formatCents(cents)}</dd>
            </div>
          ))}
        </dl>
        {(t.reimbursementsOpen > 0 || t.cashUnbooked > 0) && (
          <p className="text-sm text-gray-600">
            Not in the result yet: {t.reimbursementsOpen > 0 && <>claims not checked {formatCents(t.reimbursementsOpen)} (suggested)</>}
            {t.reimbursementsOpen > 0 && t.cashUnbooked > 0 && " · "}
            {t.cashUnbooked > 0 && (
              <>
                cash box takings to book{" "}
                <Link href="/team/finance/cash" className="text-esn hover:underline">
                  {formatCents(t.cashUnbooked)}
                </Link>
              </>
            )}
          </p>
        )}

        <Segments label="Show" testId="ledger-views" items={VIEWS.map(([v, label]) => ({ key: v, label, href: `/team/finance/ledger?${period}${v === "bookings" ? "" : `&view=${v}`}`, current: v === view }))} />

        {view === "bookings" && (
          <>
            {/* Folded until needed (round 2026-11-03 (2)): booking by hand is the exception next to the imports. */}
            {canAct && (
              <FoldCard title="Book income or spending by hand" testId="book-entry">
                <EntryForm categories={cats} events={eventOptions} today={today} />
              </FoldCard>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Bookings {semester.name}</CardTitle>
                <Badge>{filtered ? `${shownEntries.length} of ${entries.length}` : entries.length}</Badge>
              </CardHeader>
              <form action="/team/finance/ledger" className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 pb-3" data-testid="ledger-filter">
                {year ? <input type="hidden" name="year" value={year} /> : <input type="hidden" name="semester" value={semester.key} />}
                <select name="direction" defaultValue={filter.direction ?? ""} aria-label="Income or spending" className="h-8 rounded-md border border-gray-300 px-2 text-sm">
                  <option value="">In and out</option>
                  <option value="income">Income</option>
                  <option value="expense">Spending</option>
                </select>
                <select name="category" defaultValue={filter.category ?? ""} aria-label="Category" className="h-8 rounded-md border border-gray-300 px-2 text-sm">
                  <option value="">Every category</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.direction === "income" ? "in · " : "out · "}
                      {c.name}
                    </option>
                  ))}
                </select>
                <select name="source" defaultValue={filter.source ?? ""} aria-label="Source" className="h-8 rounded-md border border-gray-300 px-2 text-sm">
                  <option value="">Every source</option>
                  <option value="bank">Bank import</option>
                  <option value="paypal">PayPal import</option>
                  <option value="cash">Cash boxes</option>
                  <option value="manual">Booked by hand</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="beleg" value="missing" defaultChecked={filter.beleg} /> Receipt missing
                </label>
                <input name="q" defaultValue={filter.q} placeholder="Search…" aria-label="Search the ledger" className="h-8 w-40 rounded-md border border-gray-300 px-2 text-sm" />
                <button className="h-8 rounded-md border border-gray-300 px-3 text-sm hover:border-esn hover:text-esn">Filter</button>
                {filtered && (
                  <Link href={`/team/finance/ledger?${year ? `year=${year}` : `semester=${semester.key}`}`} className="text-sm text-esn hover:underline">
                    Clear
                  </Link>
                )}
              </form>
              <CardContent className="p-0">
                {!shownEntries.length ? (
                  <EmptyState>{filtered ? "Nothing matches the filter." : "No entries yet."}</EmptyState>
                ) : (
                  <ul className="divide-y divide-gray-100 text-sm" data-testid="ledger">
                    {shownEntries.map((e) => {
                      const values: EntryValues = {
                        id: e.id,
                        direction: e.direction as EntryValues["direction"],
                        category_id: e.category_id,
                        event_id: e.event_id,
                        amount_cents: e.amount_cents,
                        booked_on: e.booked_on,
                        description: e.description,
                        counterparty: e.counterparty,
                        payment_method: e.payment_method as EntryValues["payment_method"],
                        beleg_ref: e.beleg_ref,
                        beleg_received: e.beleg_received,
                        note: e.note,
                      };
                      const about = (e.events as { title: string } | null)?.title ?? (e.internal_events as { title: string } | null)?.title;
                      return (
                        <li key={e.id} className="grid gap-x-3 gap-y-1 px-4 py-2 md:grid-cols-[6.5rem_minmax(0,1fr)_8rem_9rem]">
                          <time dateTime={e.booked_on} title={formatDate(e.booked_on)} className="tabular-nums text-gray-600">
                            {formatShortDate(e.booked_on)}
                          </time>
                          <span className="min-w-0">
                            <span className="font-medium">{e.description}</span>
                            <span className="block text-xs text-gray-500">
                              {(e.finance_categories as { name: string } | null)?.name}
                              {about && ` · ${about}`}
                              {e.counterparty && ` · ${e.counterparty}`}
                              {` · ${METHOD_LABELS[e.payment_method as keyof typeof METHOD_LABELS]}`}
                              {e.beleg_ref && ` · receipt ${e.beleg_ref}`}
                              {e.direction === "expense" && !e.beleg_received && <span className="text-amber-700"> · paper receipt missing</span>}
                              {e.note && ` · ${e.note}`}
                              {e.payment_id && <span className="text-blue-700"> · {sourceOf(e) === "bank" ? "bank import" : e.is_fee ? "PayPal fee" : "PayPal import"}</span>}
                            </span>
                          </span>
                          <span className={cn("tabular-nums md:text-right", e.direction === "income" ? "text-emerald-700" : "text-gray-900")}>
                            {e.direction === "income" ? "+" : "−"}
                            {formatCents(e.amount_cents)}
                          </span>
                          <span>
                            {canAct && e.payment_id ? (
                              <Link href={`/team/finance/inbox?show=booked&q=${encodeURIComponent((e.payments as { external_id: string } | null)?.external_id ?? "")}`} className="text-xs text-esn hover:underline">
                                Change in “Booked”
                              </Link>
                            ) : (
                              canAct && <EntryActions entry={values} categories={cats} events={eventOptions} today={today} fromCashBox={!!e.cash_report_id} />
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {view === "events" && (
          <Card>
            <CardHeader>
              <CardTitle>Results of the events {semester.name}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {!eventList.length ? (
                <EmptyState>No events in {semester.name}.</EmptyState>
              ) : !withMoney.length ? (
                <EmptyState>Nothing booked for an event in {semester.name} yet.</EmptyState>
              ) : (
                <table className="w-full text-sm" data-testid="per-event">
                  <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Event</th>
                      <th className="px-3 py-2 text-right">Income</th>
                      <th className="px-3 py-2 text-right">Spending</th>
                      <th className="px-3 py-2 text-right">Claims</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {withMoney.map((e) => {
                      const et = eventTotals.get(e.id);
                      return (
                        <tr key={e.id}>
                          <td className="px-3 py-2">
                            <Link href={`/events/${e.id}`} className="font-medium text-gray-900 hover:text-esn">
                              {e.title}
                            </Link>
                            <span className="block text-xs text-gray-500">
                              {formatDate(e.starts_at)}
                              {et?.cashUnbooked ? ` · cash box ${formatCents(et.cashUnbooked)} to book` : ""}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{et?.income ? formatCents(et.income) : "–"}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{et?.expenses ? formatCents(et.expenses) : "–"}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {et && et.reimbursementsPaid + et.reimbursementsDue ? formatCents(et.reimbursementsPaid + et.reimbursementsDue) : "–"}
                            {et?.reimbursementsOpen ? <span className="block text-xs text-gray-400">+{formatCents(et.reimbursementsOpen)} open</span> : null}
                          </td>
                          <td className={cn("px-3 py-2 text-right font-medium tabular-nums", et && et.net < 0 && "text-red-700")}>{et ? formatCents(et.net) : "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {/* Events with nothing booked yet fold away (review 2026-12-12): the table shows where money moved. */}
              {withoutMoney.length > 0 && (
                <details className="border-t border-gray-100 px-3 py-2 text-sm" data-testid="per-event-empty">
                  <summary className="cursor-pointer text-gray-600 hover:text-esn">
                    {withMoney.length ? `${plural(withoutMoney.length, "more event")} with nothing booked` : `${plural(withoutMoney.length, "event")}, nothing booked yet`}
                  </summary>
                  <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    {withoutMoney.map((e) => (
                      <li key={e.id} className="min-w-0 truncate">
                        <Link href={`/events/${e.id}`} className="text-gray-900 hover:text-esn">
                          {e.title}
                        </Link>
                        <span className="text-xs text-gray-500"> · {formatDate(e.starts_at)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </CardContent>
          </Card>
        )}

        {view === "categories" && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Sums per category {semester.name}</CardTitle>
              </CardHeader>
              <CardContent>
                {!categoriesSum.length ? (
                  <EmptyState>Nothing booked in {semester.name}.</EmptyState>
                ) : (
                  <ul className="divide-y divide-gray-100 text-sm" data-testid="by-category">
                    {categoriesSum.map((c) => (
                      <li key={`${c.direction}-${c.category}`} className="flex items-center gap-2 py-1.5">
                        <Badge tone={c.direction === "income" ? "green" : "gray"}>{c.direction === "income" ? "in" : "out"}</Badge>
                        <span className="flex-1">{c.category}</span>
                        <span className="text-xs text-gray-500">{c.count}×</span>
                        <span className="tabular-nums">{formatCents(c.cents)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            {canAct && (
              <FoldCard title="Change the categories" testId="edit-categories">
                <Categories categories={cats} />
              </FoldCard>
            )}
          </>
        )}
      </div>
    </>
  );
}
