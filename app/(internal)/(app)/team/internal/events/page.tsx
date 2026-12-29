import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Lock, PartyPopper } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { loadPast, loadSorting } from "@/lib/sortingLoad";
import { hasRole, isInternalPlanner } from "@/lib/roles";
import { formatDateTime, formatShortDate, nowMs } from "@/lib/dates";
import { callOpen, toCall } from "@/lib/bigEvents";
import { BUDGET_STATUS, type BudgetStatus } from "@/lib/eventPlanning";
import { EVENT_STATUS_LABELS } from "@/lib/labels";
import { Badge, Card, EmptyState } from "@/components/ui";
import { RunAgain } from "@/components/track/RunAgain";
import { cn } from "@/lib/utils";
import { PlannerTabs } from "../PlannerTop";
import { NewInternalEventForm } from "./NewInternalEventForm";

export const metadata: Metadata = { title: "Internal events · Internal planning" };

// Internal events (round 2026-12-21): events for MESA members only – the
// Christmas party, a team weekend, the newbies' welcome evening. Each is an
// ordinary event (description, pricing for Finance, a private pretix page,
// Chat space, attendance, cash, hand-in, Playbook) that HR and the Board
// plan here as the Events team plans big events: a draft, then on the
// calendar, a call for OCs and helpers, team complete. Past ones are "Run
// it again" – the new run gets the last run's Playbook. Meetings, office
// hours and Stammtisch stay on the Calendar tab.
export default async function InternalEventsPage() {
  const viewer = await requirePageRole(["hr", "board", "events"], { boardMayRead: true, page: "Internal planning" });
  const canEdit = isInternalPlanner(viewer.roles) || hasRole(viewer.roles, "events");
  const supabase = await createSessionClient();
  const now = nowMs();
  const [sorting, runs] = canEdit ? await Promise.all([loadSorting(supabase), loadPast(supabase)]) : [{ categories: [], formats: [] }, []];
  const { data: events } = await supabase
    .from("events")
    .select("id, title, type, status, starts_at, ends_at, location, ocs_needed, helpers_needed, series_id, pretix_url, assignments(role, status), big_event_calls(*), big_event_applications(status), event_budgets(status)")
    .eq("audience", "members")
    .neq("status", "dropped")
    .order("starts_at");
  const rows = (events ?? []).map((e) => {
    const active = (e.assignments ?? []).filter((a) => a.status === "active");
    const call = (e.big_event_calls as unknown as Parameters<typeof toCall>[0] | null) ?? null;
    return {
      ...e,
      ocs: active.filter((a) => a.role === "oc").length,
      helpers: active.filter((a) => a.role === "helper").length,
      call: call ? toCall(call) : null,
      waiting: (e.big_event_applications ?? []).filter((a) => a.status === "applied").length,
      budget: ((e.event_budgets as unknown as { status: string } | null)?.status ?? null) as BudgetStatus | null,
    };
  });
  const upcoming = rows.filter((r) => Date.parse(r.ends_at ?? r.starts_at) >= now - 86_400_000 && r.status !== "completed" && r.status !== "cancelled");
  // Past runs, newest first; a series shows its latest run only (that is the one to run again).
  const seen = new Set<string>();
  const past = rows
    .filter((r) => !upcoming.includes(r))
    .reverse()
    .filter((r) => {
      const key = r.series_id ?? r.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // A series with a run coming up already needs no "Run it again".
  const comingSeries = new Set(upcoming.map((r) => r.series_id).filter(Boolean));

  return (
    <>
      <PlannerTabs
        tab="events"
        links={{ calendar: "/team/internal", roster: "/team/internal/roster", rooms: "/team/internal/rooms" }}
        readOnly={!canEdit}
        description="Events for members only – planned like any MESA event (description, pricing for Finance, a private pretix page, attendance, hand-in, Playbook), never on the website or ESN Activities."
      />
      <div className="space-y-6">
        {canEdit && <NewInternalEventForm {...sorting} past={runs} />}
        <section aria-label="Coming up" className="space-y-3" data-testid="internal-events-upcoming">
          {upcoming.length ? (
            upcoming.map((r) => <Row key={r.id} r={r} now={now} />)
          ) : (
            <EmptyState icon={PartyPopper} title="No internal event planned">
              Plan the next one – or run a past one again below.
            </EmptyState>
          )}
        </section>
        {past.length > 0 && (
          <section aria-label="Past" className="space-y-2" data-testid="internal-events-past">
            <h2 className="text-lg font-semibold">Past – run one again</h2>
            <Card>
              <ul className="divide-y divide-gray-100 text-sm">
                {past.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                    <span className="min-w-0">
                      <Link href={`/events/${r.id}`} className="font-medium text-esn hover:underline">
                        {r.title}
                      </Link>{" "}
                      <span className="text-gray-500">
                        · {formatShortDate(r.starts_at)} · {EVENT_STATUS_LABELS[r.status]}
                      </span>
                    </span>
                    {canEdit && r.status !== "cancelled" && !(r.series_id && comingSeries.has(r.series_id)) && <RunAgain eventId={r.id} basePath="/team/internal/events" compact />}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}

const STAGE: Record<string, { label: string; tone: "gray" | "blue" | "green" | "amber" | "red" }> = {
  draft: { label: "Draft – team only", tone: "gray" },
  scheduled: { label: "On the calendar", tone: "blue" },
  understaffed: { label: "Team incomplete", tone: "amber" },
  confirmed: { label: "Team complete", tone: "green" },
};

function Row({
  r,
  now,
}: {
  r: {
    id: string;
    title: string;
    status: string;
    starts_at: string;
    ends_at: string | null;
    location: string | null;
    ocs_needed: number;
    helpers_needed: number;
    ocs: number;
    helpers: number;
    call: ReturnType<typeof toCall> | null;
    waiting: number;
    budget: BudgetStatus | null;
    pretix_url: string | null;
  };
  now: number;
}) {
  const stage = STAGE[r.status] ?? { label: EVENT_STATUS_LABELS[r.status as keyof typeof EVENT_STATUS_LABELS] ?? r.status, tone: "gray" as const };
  const open = callOpen(r.call, now);
  return (
    <Card className="group relative transition-shadow hover:shadow-card-hover" data-testid="internal-event-row">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:flex-nowrap">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-700" aria-hidden="true">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/team/internal/events/${r.id}`} className="text-base font-semibold text-gray-900 after:absolute after:inset-0 hover:text-esn">
              {r.title}
            </Link>
            <Badge tone={stage.tone}>{stage.label}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-gray-500">
            {formatDateTime(r.starts_at)}
            {r.ends_at && ` – ${formatShortDate(r.ends_at)}`}
            {r.location && ` · ${r.location}`}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-gray-500">
            <span>Pricing: {r.budget ? BUDGET_STATUS[r.budget].label : "not set yet"}</span>
            <span>pretix: {r.pretix_url ? "private page up" : "not yet"}</span>
          </p>
        </div>
        <dl className="grid w-full grid-cols-3 gap-2 text-center text-xs sm:w-auto sm:min-w-[19rem]">
          <Figure label="OCs" value={`${r.ocs}/${r.ocs_needed}`} warn={r.ocs < r.ocs_needed} />
          <Figure label="Helpers" value={`${r.helpers}/${r.helpers_needed}`} warn={r.helpers < r.helpers_needed} />
          <Figure label={open ? "Answers" : "Call"} value={open ? String(r.waiting) : r.call ? "closed" : "–"} warn={open && r.waiting > 0} />
        </dl>
        <ChevronRight className="hidden h-5 w-5 shrink-0 text-gray-300 group-hover:text-gray-500 sm:block" aria-hidden="true" />
      </div>
    </Card>
  );
}

function Figure({ label, value, warn }: { label: string; value: string; warn: boolean }) {
  return (
    <div className="rounded-lg bg-gray-50 px-2 py-1.5">
      <dt className="text-gray-500">{label}</dt>
      <dd className={cn("text-sm font-semibold tabular-nums", warn ? "text-amber-700" : "text-gray-900")}>{value}</dd>
    </div>
  );
}
