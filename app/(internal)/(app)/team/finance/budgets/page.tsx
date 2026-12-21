import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { formatCents, formatDateTime, formatShortDate } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { FinanceTabs } from "@/components/FinanceTabs";
import { BudgetReview } from "@/components/budget/BudgetReview";
import { BUDGET_STATUS, breakEven, budgetPriceText, costTotal, toBudget, type EventBudget } from "@/lib/eventPlanning";
import { isBigType } from "@/lib/bigEvents";
import { EVENT_TYPE_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Event budgets · Finance" };

// Every event's budget goes through Finance (round 2026-12-19): the OC
// proposes price, expected income and costs with a reason; Finance
// approves, declines with remarks or opens a discussion in the event's
// Chat space. Comms can only approve a description once its budget is
// approved. The Board reads along and may decide when Finance is away.
export default async function FinanceBudgets() {
  const viewer = await requirePageRole(["finance"], { boardMayRead: true, page: "Finance" });
  const canAct = hasRole(viewer.roles, "finance") || hasRole(viewer.roles, "board");
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("event_budgets")
    .select("*, events!inner(id, title, type, starts_at, status, chat_space_url)")
    .neq("status", "draft")
    .order("submitted_at", { ascending: false })
    .limit(200);
  type Row = EventBudget & { event: { id: string; title: string; type: string; starts_at: string; status: string; chat_space_url: string | null } };
  const rows: Row[] = (data ?? []).map((r) => ({ ...toBudget(r), event: r.events as unknown as Row["event"] }));
  const open = rows.filter((r) => r.status === "submitted").sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));
  const discussing = rows.filter((r) => r.status === "discussing");
  // Big events' second step (round 2026-12-20): checked by one person in Finance, approved by another (or the Board).
  const checked = rows.filter((r) => r.status === "checked").sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at));
  const finalSay = hasRole(viewer.roles, "finance") || viewer.roles.includes("board");
  const me = viewer.email.toLowerCase();
  const done = rows.filter((r) => r.status === "approved" || r.status === "declined");

  return (
    <>
      <PageHeader title="Finance" description="Event budgets: what the OCs propose, for you to approve.">
        {!canAct && <Badge className="self-center">Read-only</Badge>}
      </PageHeader>
      <FinanceTabs current="budgets" />
      <div className="space-y-6">
        <section id="to-review" aria-label="To review" className="space-y-3" data-testid="budgets-to-review">
          <h2 className="text-lg font-semibold">To review</h2>
          {open.length ? open.map((r) => <BudgetCard key={r.eventId} r={r} canAct={canAct} finalSay={finalSay} me={me} />) : <EmptyState>No budget waits for you.</EmptyState>}
        </section>
        {checked.length > 0 && (
          <section id="for-approval" aria-label="Waiting for approval" className="space-y-3" data-testid="budgets-for-approval">
            <h2 className="text-lg font-semibold">Waiting for approval</h2>
            <p className="-mt-2 text-sm text-gray-500">Weekend trips and special events: Finance checked them; someone else in Finance (or the Board) approves – not the person who checked.</p>
            {checked.map((r) => (
              <BudgetCard key={r.eventId} r={r} canAct={canAct} finalSay={finalSay} me={me} />
            ))}
          </section>
        )}
        {discussing.length > 0 && (
          <section id="discussing" aria-label="Under discussion" className="space-y-3">
            <h2 className="text-lg font-semibold">Under discussion</h2>
            {discussing.map((r) => (
              <BudgetCard key={r.eventId} r={r} canAct={canAct} finalSay={finalSay} me={me} />
            ))}
          </section>
        )}
        <section aria-label="Decided" className="space-y-2">
          <h2 className="text-lg font-semibold">Decided</h2>
          {done.length ? (
            <Card>
              <ul className="divide-y divide-gray-100 text-sm">
                {done.map((r) => (
                  <li key={r.eventId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                    <Link href={`/events/${r.eventId}#budget`} className="min-w-0 flex-1 font-medium text-esn hover:underline">
                      {r.event.title} <span className="font-normal text-gray-500">· {formatShortDate(r.event.starts_at)}</span>
                    </Link>
                    <span className="tabular-nums text-gray-600">
                      {budgetPriceText(r, formatCents)} · costs {formatCents(costTotal(r.costs))}
                    </span>
                    <Badge tone={BUDGET_STATUS[r.status].tone}>{r.status === "approved" ? "Approved" : "Declined"}</Badge>
                    {r.reviewedBy && <span className="text-xs text-gray-500">{r.reviewedBy}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <EmptyState>Nothing decided yet.</EmptyState>
          )}
        </section>
      </div>
    </>
  );
}

function BudgetCard({
  r,
  canAct,
  finalSay,
  me,
}: {
  r: EventBudget & { event: { id: string; title: string; type: string; starts_at: string; chat_space_url: string | null } };
  canAct: boolean;
  finalSay: boolean;
  me: string;
}) {
  const costs = costTotal(r.costs);
  const big = isBigType(r.event.type);
  const even = big ? breakEven(r) : null;
  return (
    <Card data-testid="budget-card">
      <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>
          <Link href={`/events/${r.eventId}#budget`} className="hover:underline">
            {r.event.title}
          </Link>{" "}
          <span className="text-sm font-normal text-gray-500">{formatDateTime(r.event.starts_at)}</span>
          {big && (
            <Badge tone="purple" className="ml-2 align-middle">
              {EVENT_TYPE_LABELS[r.event.type as keyof typeof EVENT_TYPE_LABELS]}
            </Badge>
          )}
        </CardTitle>
        <Badge tone={BUDGET_STATUS[r.status].tone}>{BUDGET_STATUS[r.status].label}</Badge>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2 text-sm">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-gray-500">Ticket price</dt>
            <dd className="tabular-nums">{budgetPriceText(r, formatCents)}</dd>
            <dt className="text-gray-500">Expected people</dt>
            <dd className="tabular-nums">{r.expectedParticipants ?? "–"}</dd>
            <dt className="text-gray-500">Expected income</dt>
            <dd className="tabular-nums">{formatCents(r.expectedIncomeCents)}</dd>
            <dt className="text-gray-500">Costs</dt>
            <dd className="tabular-nums">{formatCents(costs)}</dd>
            <dt className="font-medium text-gray-700">Result</dt>
            <dd className={r.expectedIncomeCents - costs < 0 ? "font-medium tabular-nums text-red-700" : "font-medium tabular-nums"}>{formatCents(r.expectedIncomeCents - costs)}</dd>
            {even !== null && costs > 0 && (
              <>
                <dt className="text-gray-500">Break-even</dt>
                <dd className="tabular-nums">{even} participants</dd>
              </>
            )}
            {r.checkedBy && (
              <>
                <dt className="text-gray-500">Checked by</dt>
                <dd>{r.checkedBy}</dd>
              </>
            )}
          </dl>
          {r.costs.length > 0 && (
            <ul className="space-y-0.5 border-t border-gray-100 pt-2 text-xs text-gray-600">
              {r.costs.map((c, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    {c.label}
                    {c.due_on && <span className="text-amber-800"> · pay by {formatShortDate(`${c.due_on}T12:00:00Z`)}</span>}
                  </span>
                  <span className="tabular-nums">{formatCents(c.amount_cents)}</span>
                </li>
              ))}
            </ul>
          )}
          {r.reason && <p className="whitespace-pre-line text-gray-700">“{r.reason}”</p>}
          {r.remarks && <p className="text-amber-800">Your remarks: {r.remarks}</p>}
          {r.event.chat_space_url && (
            <a href={r.event.chat_space_url} target="_blank" rel="noopener noreferrer" className="text-xs text-esn hover:underline">
              Event&apos;s Chat space ↗
            </a>
          )}
        </div>
        {canAct && <BudgetReview eventId={r.eventId} status={r.status} big={big} finalSay={finalSay} checkedByMe={!!r.checkedBy && r.checkedBy.toLowerCase() === me} />}
      </CardContent>
    </Card>
  );
}
