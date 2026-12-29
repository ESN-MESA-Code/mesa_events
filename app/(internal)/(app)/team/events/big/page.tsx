import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Bus, ChevronRight, PartyPopper, Sparkles } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { loadPast, loadSorting } from "@/lib/sortingLoad";
import { hasRole } from "@/lib/roles";
import { formatDateTime, formatShortDate, nowMs } from "@/lib/dates";
import { BIG_EVENT_TYPES, callOpen, toCall } from "@/lib/bigEvents";
import { EVENT_STATUS_LABELS } from "@/lib/labels";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";
import { RunAgain } from "@/components/track/RunAgain";
import { NewBigEventForm } from "./NewBigEventForm";

export const metadata: Metadata = { title: "Big events · Events team" };

// Weekend trips and special events (round 2026-12-20): planned outside the
// month's schedule, often months ahead, staffed by hand. One row per event:
// where it stands (draft, on the calendar, team complete), its team against
// what it needs, the call and the answers waiting, the budget.
export default async function BigEventsPage() {
  const viewer = await requirePageRole(["events"], { boardMayRead: true, page: "Events team" });
  const canEdit = hasRole(viewer.roles, "events");
  const supabase = await createSessionClient();
  const now = nowMs();
  const [sorting, runs] = canEdit ? await Promise.all([loadSorting(supabase), loadPast(supabase)]) : [{ categories: [], formats: [] }, []];
  const { data: events } = await supabase
    .from("events")
    .select(
      "id, title, type, status, starts_at, ends_at, location, ocs_needed, helpers_needed, description_deadline, assignments(role, status), big_event_calls(*), big_event_applications(status), event_budgets(status)"
    )
    .is("cycle_id", null)
    .eq("source", "platform")
    .in("type", [...BIG_EVENT_TYPES])
    // Internal events (members only) are HR's and the Board's, on their planner (round 2026-12-21).
    .eq("audience", "everyone")
    .not("status", "in", "(dropped)")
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
      budget: (e.event_budgets as unknown as { status: string } | null)?.status ?? null,
    };
  });
  const upcoming = rows.filter((r) => Date.parse(r.ends_at ?? r.starts_at) >= now - 86_400_000 && r.status !== "completed" && r.status !== "cancelled");
  const past = rows.filter((r) => !upcoming.includes(r)).reverse();

  return (
    <>
      <Link href="/team/events" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-esn">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Events team
      </Link>
      <PageHeader
        title="Big events"
        description="Weekend trips and special events: planned outside the month's schedule, with the OCs and helpers you pick."
      />
      <div className="space-y-6">
        {canEdit && <NewBigEventForm {...sorting} past={runs} />}
        <section aria-label="Coming up" className="space-y-3" data-testid="big-events-upcoming">
          {upcoming.length ? (
            upcoming.map((r) => <BigEventRow key={r.id} r={r} now={now} />)
          ) : (
            <EmptyState icon={Sparkles} title="No big event planned">
              Add the next weekend trip or party – it starts as a draft only the team sees.
            </EmptyState>
          )}
        </section>
        {past.length > 0 && (
          <details className="rounded-2xl border border-gray-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold text-gray-700">Past and cancelled ({past.length})</summary>
            <ul className="mt-3 divide-y divide-gray-100 text-sm">
              {past.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/events/${r.id}`} className="font-medium text-esn hover:underline">
                    {r.title}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2 text-gray-500">
                    {formatShortDate(r.starts_at)} · {EVENT_STATUS_LABELS[r.status]}
                    {canEdit && r.status !== "cancelled" && <RunAgain eventId={r.id} basePath="/team/events/big" compact />}
                  </span>
                </li>
              ))}
            </ul>
          </details>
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

function BigEventRow({
  r,
  now,
}: {
  r: { id: string; title: string; type: string; status: string; starts_at: string; ends_at: string | null; location: string | null; ocs_needed: number; helpers_needed: number; ocs: number; helpers: number; call: ReturnType<typeof toCall> | null; waiting: number; budget: string | null };
  now: number;
}) {
  const Icon = r.type === "weekend_trip" ? Bus : PartyPopper;
  const stage = STAGE[r.status] ?? { label: EVENT_STATUS_LABELS[r.status as keyof typeof EVENT_STATUS_LABELS] ?? r.status, tone: "gray" as const };
  const open = callOpen(r.call, now);
  return (
    <Card className="group relative transition-shadow hover:shadow-card-hover" data-testid="big-event-row">
      <div className="flex flex-wrap items-center gap-4 p-5 sm:flex-nowrap">
        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", r.type === "weekend_trip" ? "bg-esn/[0.07] text-esn" : "bg-fuchsia-50 text-fuchsia-700")} aria-hidden="true">
          <Icon className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/team/events/big/${r.id}`} className="text-base font-semibold text-gray-900 after:absolute after:inset-0 hover:text-esn">
              {r.title}
            </Link>
            <Badge tone={stage.tone}>{stage.label}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-gray-500">
            {formatDateTime(r.starts_at)}
            {r.ends_at && ` – ${formatShortDate(r.ends_at)}`}
            {r.location && ` · ${r.location}`}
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
