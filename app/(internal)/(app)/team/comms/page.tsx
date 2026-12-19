import type { Metadata } from "next";
import Link from "next/link";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, Check, Clock, FileText, Ticket } from "lucide-react";
import { addMonths, berlinTime, cycleLabel, dueUrgency, formatDateTime, formatDue, formatShortDate, monthOf, nowMs } from "@/lib/dates";
import { Badge, Card, EmptyState, PageHeader, buttonVariants } from "@/components/ui";
import { DateTile } from "@/components/DateTile";
import { ActionButton } from "@/components/ActionButton";
import { StageTrack } from "@/components/status";
import { MonthSelector } from "@/components/MonthSelector";
import { CommsTabs } from "@/components/CommsTabs";
import { noteCancellation } from "@/app/actions/descriptions";
import { hasRole } from "@/lib/roles";
import { loadEsn } from "@/lib/esn/load";
import { FILTERS, eventStage, parseFilter, stageCounts, type FilterId } from "@/lib/commsStages";
import { monthParam, parseMonthParam, pickMonth } from "@/lib/month";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Comms" };

type Row = {
  event_id: string;
  title: string;
  starts_at: string;
  deadline: string | null;
  status: string;
  submitted_at: string | null;
  published_at: string | null;
  late: boolean;
  cycle_id: string | null;
  cycle_month: string | null;
  missed: boolean;
};

// The Comms team's page, one month at a time (brief 2026-10-29, C): each
// event of the month with its stage – description to write, in review,
// approved (published to the Chat space by itself), pretix page, advertised
// on Telegram and Instagram, the event, the report (round 2026-11-03) – and
// the action of that stage right there. Filters by stage ("Needs Comms" first);
// late and missed are marks on the row. Months: those with events from half
// a year back on; the page opens on the first one with work for Comms.
export default async function CommsPage({ searchParams }: { searchParams: Promise<{ month?: string; show?: string; missing?: string }> }) {
  const viewer = await requirePageRole(["comms"], { boardMayRead: true, page: "Comms" });
  const isComms = hasRole(viewer.roles, "comms");
  const isExecutive = hasRole(viewer.roles, "executive");
  const sp = await searchParams;
  const supabase = await createSessionClient();
  const now = nowMs();
  const thisMonth = monthOf(new Date(now).toISOString());
  const [{ data }, { data: cancelled }] = await Promise.all([
    supabase.rpc("description_overview"),
    // Cancelled after the description went out: Comms decides about a correction (review 2026-10-29 A2).
    supabase
      .from("events")
      .select("id, title, starts_at, cancelled_at, cancel_reason, descriptions!inner(published_at)")
      .eq("status", "cancelled")
      .is("cancellation_noted_at", null)
      .not("descriptions.published_at", "is", null)
      .order("starts_at"),
  ]);
  const from = addMonths(thisMonth, -6);
  const rows = ((data ?? []) as Row[]).filter((r) => monthOf(r.starts_at) >= from).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const ids = rows.map((r) => r.event_id);
  // The pretix page per event (round 2026-11-03; the advertising schedule is gone since 2026-12-19).
  const [esn, { data: requested }, { data: statusRows }, { data: todoRows }, { data: team }] = await Promise.all([
    loadEsn(supabase, ids),
    // Approved descriptions go to the Chat space by a job: until it ran, the row says so.
    supabase.from("descriptions").select("event_id").eq("status", "approved").not("publish_requested_at", "is", null).in("event_id", ids),
    supabase.rpc("publication_status", { events: ids }),
    // The advertising planned per event (round 2026-12-19): the to-do list's entries, shown in each row.
    ids.length ? supabase.from("comms_todos").select("id, event_id, what, assignee_email, due_at, done_at").in("event_id", ids).order("due_at") : Promise.resolve({ data: [] }),
    supabase.rpc("comms_team"),
  ]);
  const todosOf = new Map<string, NonNullable<typeof todoRows>>();
  for (const t of todoRows ?? []) todosOf.set(t.event_id!, [...(todosOf.get(t.event_id!) ?? []), t]);
  const firstName = (email: string | null) => (email ? ((team ?? []).find((m) => m.email.toLowerCase() === email.toLowerCase())?.name ?? email.split("@")[0]).split(" ")[0] : "anyone");
  const publishing = new Set((requested ?? []).map((d) => d.event_id));
  const statusOf = new Map((statusRows ?? []).map((x) => [`${x.event_id}|${x.channel}`, x]));
  const views = new Map(
    rows.map((r) => {
      const e = esn.get(r.event_id);
      const state = (channel: string) => statusOf.get(`${r.event_id}|${channel}`)?.state;
      return [
        r.event_id,
        eventStage({
          description: r.status,
          startsAt: r.starts_at,
          now,
          late: r.late,
          missed: r.missed,
          reportIn: !!e?.report,
          pretix: state("pretix") === "published",
        }),
      ];
    })
  );
  const months = [...new Set(rows.map((r) => monthOf(r.starts_at)))].sort();
  const work = (m: string) => rows.filter((r) => monthOf(r.starts_at) === m && views.get(r.event_id)!.needsComms).length;
  const month = pickMonth(
    months.map((m) => ({ month: m, hasWork: work(m) > 0 })),
    parseMonthParam(sp.month),
    thisMonth
  );

  const inMonth = month ? rows.filter((r) => monthOf(r.starts_at) === month) : [];
  const monthViews = inMonth.map((r) => views.get(r.event_id)!);
  const counts = stageCounts(monthViews);
  const filter = parseFilter(sp.show);
  const shown = inMonth.filter((r) => {
    const v = views.get(r.event_id)!;
    return filter === "all" || (filter === "needs" ? v.needsComms : v.filter === filter);
  });
  const descriptionsIn = inMonth.filter((r) => ["submitted", "approved", "published"].includes(r.status)).length;
  const ahead = inMonth.filter((r) => Date.parse(r.starts_at) > now);
  const pretixCount = ahead.filter((r) => statusOf.get(`${r.event_id}|pretix`)?.state === "published").length;
  const deadline = inMonth.find((r) => r.deadline)?.deadline ?? null;
  const showHref = (show: FilterId) => `/team/comms?month=${monthParam(month!)}${show === "needs" ? "" : `&show=${show}`}`;
  // A passed deadline is history, not an alarm: only one still ahead is tinted.
  const deadlineUrgency = deadline && Date.parse(deadline) > now ? dueUrgency(deadline, now) : null;

  return (
    <>
      <PageHeader title="Comms" description="Every event of the month from its description to its report – and what Comms does next.">
        <MonthSelector
          options={months.map((m) => ({ value: monthParam(m), label: cycleLabel(m), note: work(m) ? `${work(m)} for Comms` : undefined }))}
          current={month ? monthParam(month) : null}
          path="/team/comms"
          storageKey="mesa:month:comms"
          explicit={!!parseMonthParam(sp.month)}
        />
      </PageHeader>
      <CommsTabs current="stages" month={month ? monthParam(month) : null} executive={isExecutive} />

      <div className="space-y-6">
        {(cancelled ?? []).length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5" data-testid="cancelled-published">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800" aria-hidden="true">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-bold text-gray-900">Cancelled after the description was published</h2>
                <p className="text-sm text-amber-900">The Chat space was told. Decide whether to post a correction where the description went out.</p>
              </div>
            </div>
            <ul className="mt-3 space-y-2">
              {(cancelled ?? []).map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <Link href={`/events/${e.id}?from=comms`} className="block font-semibold text-gray-900 hover:text-esn">
                      {e.title}
                    </Link>
                    <span className="block text-xs text-gray-600">
                      {formatDateTime(e.starts_at)} · cancelled {e.cancelled_at ? formatDateTime(e.cancelled_at) : ""}
                      {e.cancel_reason ? ` – ${e.cancel_reason}` : ""}
                    </span>
                  </span>
                  {isComms && (
                    <ActionButton action={noteCancellation} input={{ event_id: e.id }} variant="outline">
                      Handled
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!month ? (
          <Card>
            <EmptyState>No events in the last six months or ahead.</EmptyState>
          </Card>
        ) : (
          <>
            <section aria-label={cycleLabel(month)} data-testid="comms-month">
              <p className="sr-only" data-testid="comms-progress">
                {descriptionsIn} of {inMonth.length} descriptions in · {pretixCount} of {ahead.length} upcoming on pretix
              </p>
              <ul className="grid gap-3 sm:grid-cols-3">
                <Stat icon={FileText} label="Descriptions in" value={descriptionsIn} total={inMonth.length} />
                <Stat icon={Ticket} label="Upcoming on pretix" value={pretixCount} total={ahead.length} />
                <li className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                  <span
                    className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                      deadlineUrgency === "urgent" ? "bg-red-50 text-red-700" : deadlineUrgency === "soon" ? "bg-amber-50 text-amber-800" : "bg-esn/5 text-esn"
                    )}
                    aria-hidden="true"
                  >
                    <Clock className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-gray-500">Description deadline</span>
                    <span className="block truncate font-semibold text-gray-900">{deadline ? formatDue(deadline, now).replace(/^\w/, (ch) => ch.toUpperCase()) : "Not set"}</span>
                  </span>
                </li>
              </ul>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="space-y-3 border-b border-gray-100 p-4 sm:px-5">
                <nav aria-label="Filter by stage" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap" data-testid="stage-filters">
                  {(["needs", ...FILTERS.map((f) => f.id), "all"] as FilterId[]).map((id) => {
                    const label = id === "needs" ? "Needs Comms" : id === "all" ? "All" : FILTERS.find((f) => f.id === id)!.label;
                    if (id !== "needs" && id !== "all" && counts[id] === 0 && filter !== id) return null;
                    const on = filter === id;
                    return (
                      <Link
                        key={id}
                        href={showHref(id)}
                        aria-current={filter === id ? "page" : undefined}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                          on ? "border-esn bg-esn text-white" : "border-gray-200 bg-white text-gray-700 hover:border-esn hover:text-esn"
                        )}
                        data-testid={`filter-${id}`}
                      >
                        {label}{" "}
                        <span className={cn("rounded-full px-1.5 text-xs font-semibold tabular-nums", on ? "bg-white/20" : id === "needs" && counts.needs ? "bg-esn text-white" : "bg-gray-100 text-gray-600")}>{counts[id]}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {!shown.length ? (
                <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-hidden="true">
                    <Check className="h-6 w-6" />
                  </span>
                  <p className="text-sm text-gray-600">
                    {filter === "needs" ? (
                      <>
                        Nothing needs Comms in {cycleLabel(month).replace(/ events$/, "")}.{" "}
                        <Link href={showHref("all")} className="font-semibold text-esn hover:underline">
                          Show all {inMonth.length}
                        </Link>
                      </>
                    ) : (
                      "No events at this stage."
                    )}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-gray-100" data-testid="comms-rows">
                  {shown.map((r) => {
                    const v = views.get(r.event_id)!;
                    const past = Date.parse(r.starts_at) <= now;
                    return (
                      <li key={r.event_id} className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-5" data-testid={`comms-row-${r.event_id}`}>
                        <DateTile iso={r.starts_at} tone={past ? "muted" : "default"} />
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium tabular-nums text-gray-600">
                                {berlinTime(r.starts_at)}
                                {/* Approved = published by itself (round 2026-11-03); until the job ran, the row says so. */}
                                {r.status === "approved" && (
                                  <span data-testid="chat-publishing"> · {publishing.has(r.event_id) ? "Going to the Chat space…" : "Goes to the Chat space once it exists"}</span>
                                )}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <Link href={`/events/${r.event_id}/description?from=comms`} className="font-semibold leading-snug text-gray-900 hover:text-esn">
                                  {r.title}
                                </Link>
                                {v.marks.includes("late") && <Badge tone="red">late</Badge>}
                                {v.marks.includes("missed") && <Badge tone="gray">missed</Badge>}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2" data-testid="row-action">
                              {v.current === "write" && <span className="text-xs text-gray-500">The OC writes it – reminded automatically</span>}
                              {v.current === "review" && (
                                <Link href={`/events/${r.event_id}/description?from=comms`} className={buttonVariants({ size: "sm" })}>
                                  Review
                                </Link>
                              )}
                              {v.current === "pretix" && (
                                <Link href={`/team/comms/pretix?event=${r.event_id}#pretix-${r.event_id}`} className={buttonVariants({ size: "sm" })}>
                                  Set up pretix
                                </Link>
                              )}
                              {v.current === "happened" && <span className="text-xs text-gray-500">Ready – the event is on {formatShortDate(r.starts_at)}</span>}
                              {v.current === "report" && <span className="text-xs text-gray-500">The OC writes the report – reminded automatically</span>}
                            </div>
                          </div>
                          <StageTrack steps={v.steps} label={`Stages of ${r.title}`} position={v.position} testId="stage-track" />
                          {/* Advertising planned for the event (round 2026-12-19): the to-dos, ticked or not. */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="row-todos">
                            <span className="mr-1 font-medium text-gray-500">Advertising</span>
                            {(todosOf.get(r.event_id) ?? []).map((t) => {
                              const overdue = !t.done_at && Date.parse(t.due_at) < now;
                              return (
                                <span
                                  key={t.id}
                                  className={cn("rounded-md px-1.5 py-0.5", t.done_at ? "bg-emerald-50 text-emerald-800" : overdue ? "bg-red-50 font-semibold text-red-700" : "bg-esn/5 text-esn")}
                                  title={t.done_at ? "Done" : overdue ? "Overdue" : "Planned"}
                                >
                                  {t.done_at ? "✓ " : ""}
                                  {t.what} · {formatShortDate(t.due_at)} · {firstName(t.assignee_email)}
                                </span>
                              );
                            })}
                            {!past && !(todosOf.get(r.event_id) ?? []).length && <span className="text-amber-800">nothing planned yet</span>}
                            {!past && isComms && (
                              <Link href={`/team/comms/todo?event=${r.event_id}`} className="font-semibold text-esn hover:underline" data-testid="row-plan">
                                + Plan
                              </Link>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** A count on top of the month: icon, label, "3 / 6" and a thin bar. */
function Stat({ icon: Icon, label, value, total }: { icon: LucideIcon; label: string; value: number; total: number }) {
  const full = total > 0 && value >= total;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", full ? "bg-emerald-50 text-emerald-700" : "bg-esn/5 text-esn")} aria-hidden="true">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-gray-500">{label}</span>
        <span className="block font-semibold tabular-nums text-gray-900">
          {value} <span className="font-normal text-gray-400">/ {total}</span>
        </span>
        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
          <span className={cn("block h-full rounded-full", full ? "bg-emerald-500" : "bg-esn")} style={{ width: `${total ? Math.round((value / total) * 100) : 0}%` }} />
        </span>
      </span>
    </li>
  );
}
