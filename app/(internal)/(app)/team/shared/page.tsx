import type { Metadata } from "next";
import Link from "@/components/Link";
import { z } from "zod";
import { BarChart3, ChevronLeft, ChevronRight, ShieldCheck, Users } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { berlinDate, formatShortDate, nowMs } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { parseSemesterKey, semesterFor, shiftSemester, type Semester } from "@/lib/internal";
import type { ActivityRow } from "@/lib/internalAttendance";
import { OUTCOME_SHORT, type ReliabilityRow } from "@/lib/reliability";
import { MEMBERSHIP_RULE } from "@/lib/duties";
import { Alert, Badge, PageHeader, buttonVariants } from "@/components/ui";
import { Panel } from "@/components/Panel";
import { ActivityTable } from "@/components/shared/ActivityTable";
import { AddToBlacklist, ReliabilityTable } from "@/components/shared/ReliabilityTable";
import { AttendanceTable, type AttendanceRow } from "@/components/shared/AttendanceTable";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Team dashboard" };

type Tab = "members" | "reliability" | "attendance";
const TABS: Array<{ key: Tab; label: string; icon: typeof Users }> = [
  { key: "members", label: "Members", icon: Users },
  { key: "reliability", label: "Reliability", icon: ShieldCheck },
  { key: "attendance", label: "Attendance", icon: BarChart3 },
];
const PERIODS = [
  { months: 6, label: "6 months" },
  { months: 12, label: "12 months" },
  { months: 24, label: "2 years" },
] as const;

type Search = { tab?: string; semester?: string; months?: string; person?: string };

// The Team dashboard (round 2026-12-19): what several positions need to see
// alike, in one place for the whole executive board (Events, Comms, Finance,
// HR) and the Board – instead of a copy on each team's
// page. Members: what everyone did in a semester and whether each newbie is
// on track for membership. Reliability: who shows up (HR and Events also
// keep the blacklist here). Attendance: who came to which event, counted,
// for funding applications.
export default async function TeamDashboard({ searchParams }: { searchParams: Promise<Search> }) {
  const viewer = await requirePageRole(["executive"], { page: "Team dashboard" });
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "members";
  const current = semesterFor(berlinDate(new Date(nowMs()).toISOString()));
  const semester = parseSemesterKey(sp.semester) ?? current;
  const link = (q: Partial<Search>) => {
    const p = new URLSearchParams();
    const merged = { tab, semester: semester.key === current.key ? undefined : semester.key, ...q };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    if (p.get("tab") === "members") p.delete("tab");
    const s = p.toString();
    return `/team/shared${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Team dashboard" description="Shared by the executive board: members and newbies, reliability, and attendance numbers for funding." />
      <nav aria-label="Team dashboard" className="-mt-2 mb-5 flex gap-1 overflow-x-auto border-b border-gray-200 sm:flex-wrap sm:overflow-visible">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={link({ tab: t.key, person: undefined, months: undefined })}
            aria-current={tab === t.key ? "page" : undefined}
            data-testid={`shared-tab-${t.key}`}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.key ? "border-esn text-esn" : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-900"
            )}
          >
            <t.icon className="size-4" aria-hidden="true" />
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "members" && <MembersTab semester={semester} current={current} link={link} />}
      {tab === "attendance" && <AttendanceTab semester={semester} current={current} link={link} />}
      {tab === "reliability" && <ReliabilityTab sp={sp} canEdit={hasRole(viewer.roles, "hr") || hasRole(viewer.roles, "events")} link={link} />}
    </>
  );
}

function SemesterNav({ semester, current, link }: { semester: Semester; current: Semester; link: (q: Partial<Search>) => string }) {
  const prev = shiftSemester(semester, -1);
  const next = shiftSemester(semester, 1);
  return (
    <nav aria-label="Semester" className="mb-4 flex items-center gap-1">
      <Link href={link({ semester: prev.key })} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`Previous semester: ${prev.name}`}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </Link>
      <span className="min-w-24 text-center text-base font-semibold text-gray-900" data-testid="activity-semester">
        {semester.name}
      </span>
      {semester.key === current.key ? (
        <span className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "opacity-30")} aria-hidden>
          <ChevronRight className="size-4" />
        </span>
      ) : (
        <Link href={link({ semester: next.key })} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`Next semester: ${next.name}`}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}

async function MembersTab({ semester, current, link }: { semester: Semester; current: Semester; link: (q: Partial<Search>) => string }) {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("member_activity", { semester: semester.key });
  return (
    <>
      <SemesterNav semester={semester} current={current} link={link} />
      <p className="mb-3 text-sm text-gray-600">
        Per member: OC and helper of ESN events, office hours and Stammtisch done, Tuesday Talks and other meetings attended – what took place. A newbie becomes a member with{" "}
        <strong>
          {MEMBERSHIP_RULE.events} ESN events and {MEMBERSHIP_RULE.duties} office hour or Stammtisch duty
        </strong>{" "}
        in a semester.
      </p>
      {error ? <Alert tone="error">{error.message}</Alert> : <ActivityTable rows={(data ?? []) as ActivityRow[]} semester={semester.name} rule={MEMBERSHIP_RULE} />}
    </>
  );
}

async function AttendanceTab({ semester, current, link }: { semester: Semester; current: Semester; link: (q: Partial<Search>) => string }) {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("attendance_overview", { from_date: semester.from, to_date: semester.to });
  return (
    <>
      <SemesterNav semester={semester} current={current} link={link} />
      <p className="mb-3 text-sm text-gray-600">
        Counted answers of the attendance lists – university, programme, ESNcard and nationality – for funding applications. No names: those stay on each event&apos;s list. Lists still open are not counted yet.
      </p>
      {error ? <Alert tone="error">{error.message}</Alert> : <AttendanceTable rows={(data ?? []) as unknown as AttendanceRow[]} period={semester.name} />}
    </>
  );
}

async function ReliabilityTab({ sp, canEdit, link }: { sp: Search; canEdit: boolean; link: (q: Partial<Search>) => string }) {
  const months = PERIODS.find((p) => String(p.months) === sp.months)?.months ?? 12;
  const person = z.uuid().safeParse(sp.person).success ? sp.person! : null;
  const supabase = await createSessionClient();
  const [{ data, error }, { data: members }, { data: incidents }, { data: history }] = await Promise.all([
    supabase.rpc("member_reliability", { months }),
    canEdit ? supabase.from("profiles").select("id, full_name, email").order("full_name") : Promise.resolve({ data: [] }),
    person ? supabase.rpc("member_incidents", { profile: person }) : Promise.resolve({ data: [] }),
    person
      ? supabase.from("volunteer_blacklist").select("id, reason, added_by, added_at, removed_at, removed_by, remove_note").eq("profile_id", person).order("added_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const rows = (data ?? []) as ReliabilityRow[];
  const rlink = (q: { months?: number; person?: string | null }) => link({ tab: "reliability", semester: undefined, months: (q.months ?? months) === 12 ? undefined : String(q.months ?? months), person: q.person ?? undefined });
  const selected = person ? (rows.find((r) => r.profile_id === person) ?? (members ?? []).map((m) => ({ full_name: m.full_name, email: m.email, profile_id: m.id })).find((m) => m.profile_id === person)) : null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-gray-600">
          Who shows up: events done, what OCs reported after their events and drop-outs less than 48 hours before the start. People on the blacklist still see the volunteer form, but the allocation leaves them out – the Events team adds them only as helpers on events marked non-crucial.
        </p>
        <nav aria-label="Period" className="flex items-center gap-1 text-sm">
          {PERIODS.map((p) => (
            <Link
              key={p.months}
              href={rlink({ months: p.months, person })}
              aria-current={p.months === months ? "page" : undefined}
              className={p.months === months ? "rounded-md border border-esn/30 bg-esn/5 px-3 py-1.5 font-semibold text-esn-dark" : "rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:text-esn"}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      {selected && (
        <Panel
          title={selected.full_name || selected.email}
          className="mb-6"
          aside={
            <Link href={rlink({ person: null })} className="text-sm text-esn hover:underline">
              Close
            </Link>
          }
        >
          <div className="grid gap-6 md:grid-cols-2" data-testid="reliability-detail">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-gray-700">Incidents (all time)</h3>
              {!(incidents ?? []).length ? (
                <p className="text-sm text-gray-500">Nothing reported.</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {(incidents ?? []).map((i, n) => (
                    <li key={`${i.event_id}-${n}`} className="py-2">
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge tone={i.kind === "excused" ? "gray" : "red"}>{OUTCOME_SHORT[i.kind as keyof typeof OUTCOME_SHORT] ?? i.kind}</Badge>
                        <Link href={`/events/${i.event_id}`} className="font-medium text-gray-900 hover:text-esn">
                          {i.event_title}
                        </Link>
                        <span className="text-xs text-gray-500">{formatShortDate(i.starts_at)}</span>
                      </span>
                      {i.note && <span className="mt-0.5 block text-gray-700">“{i.note}”</span>}
                      {i.reported_by && <span className="block text-xs text-gray-500">reported by {i.reported_by}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-gray-700">Blacklist history</h3>
              {!(history ?? []).length ? (
                <p className="text-sm text-gray-500">Never on the blacklist.</p>
              ) : (
                <ul className="divide-y divide-gray-100 text-sm">
                  {(history ?? []).map((h) => (
                    <li key={h.id} className="py-2">
                      <span className="block">
                        <Badge tone={h.removed_at ? "gray" : "red"}>{h.removed_at ? "Was on it" : "On it now"}</Badge> “{h.reason}”
                      </span>
                      <span className="block text-xs text-gray-500">
                        added {formatShortDate(h.added_at)} by {h.added_by}
                        {h.removed_at && ` · taken off ${formatShortDate(h.removed_at)} by ${h.removed_by}${h.remove_note ? ` – “${h.remove_note}”` : ""}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Panel>
      )}

      {error ? (
        <Alert tone="error">{error.message}</Alert>
      ) : (
        <ReliabilityTable rows={rows} canEdit={canEdit} detailHref={Object.fromEntries(rows.map((r) => [r.profile_id, rlink({ person: r.profile_id })]))} />
      )}

      {canEdit && (
        <Panel title="Put someone else on the blacklist" className="mt-6">
          <AddToBlacklist members={(members ?? []).filter((m) => !rows.some((r) => r.profile_id === m.id))} />
        </Panel>
      )}
    </>
  );
}
