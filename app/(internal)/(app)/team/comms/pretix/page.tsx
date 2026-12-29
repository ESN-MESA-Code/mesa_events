import type { Metadata } from "next";
import Link from "@/components/Link";
import { Ticket } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { addMonths, berlinDate, berlinTime, formatDateTime, formatShortDate, monthOf, monthStartIso, nowMs } from "@/lib/dates";
import { hasRole, isExecutive } from "@/lib/roles";
import { dayDiff } from "@/lib/month";
import { plural } from "@/lib/plural";
import { AHEAD_MONTHS, PUBLISHABLE_STATUSES, advertisable, isBigEvent, namesOf } from "@/lib/publishing";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { DateTile } from "@/components/DateTile";
import { CommsTabs } from "@/components/CommsTabs";
import { DESCRIPTION_STATUS } from "@/components/status";
import { fetchPretixPage, pretixDifferences } from "@/lib/site/pretixText";
import { cn } from "@/lib/utils";
import { PretixSetup } from "./PretixSetup";

export const metadata: Metadata = { title: "pretix pages" };

type Show = "todo" | "done" | "all";

// pretix pages (round 2026-11-09): setting up an event's pretix page is a
// chore of Comms for every event – with its link, which the website reads
// (the page's text, the "Get tickets" button). Since round 2026-12-19 the
// link is a field on the event (events.pretix_url); due before the event.
export default async function PretixPage({ searchParams }: { searchParams: Promise<{ show?: string; event?: string }> }) {
  const viewer = await requirePageRole(["comms", "events"], { boardMayRead: true, page: "pretix pages" });
  const editable = hasRole(viewer.roles, "comms");
  const sp = await searchParams;
  const show: Show = sp.show === "done" || sp.show === "all" ? sp.show : "todo";
  const now = nowMs();
  const today = berlinDate(new Date(now).toISOString());
  const thisMonth = monthOf(new Date(now).toISOString());
  const supabase = await createSessionClient();

  const [{ data: rows }, { data: team }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, starts_at, type, big, audience, status, pretix_url, pretix_set_at, pretix_set_by, price_cents, descriptions(status, approved_text)")
      .in("status", ["draft", ...PUBLISHABLE_STATUSES])
      .eq("source", "platform")
      .gte("starts_at", new Date(now).toISOString())
      .lt("starts_at", monthStartIso(addMonths(thisMonth, AHEAD_MONTHS + 1)))
      .order("starts_at"),
    supabase.rpc("comms_team"),
  ]);
  // The event a link named (?event=…, from the stages or the board) is shown however far ahead it is.
  const asked = /^[0-9a-f-]{36}$/.test(sp.event ?? "") && !(rows ?? []).some((e) => e.id === sp.event)
    ? (await supabase.from("events").select("id, title, starts_at, type, big, audience, status, pretix_url, pretix_set_at, pretix_set_by, price_cents, descriptions(status, approved_text)").eq("id", sp.event!).in("status", ["draft", ...PUBLISHABLE_STATUSES]).maybeSingle()).data
    : null;
  const events = [...(rows ?? []).filter((e) => advertisable({ status: e.status, startsAt: e.starts_at }, now)), ...(asked ? [asked] : [])];
  const done = new Map(events.filter((e) => e.pretix_url).map((e) => [e.id, { link: e.pretix_url, at: e.pretix_set_at, by: e.pretix_set_by }]));
  // Due before the event.
  const dueOf = (id: string) => events.find((e) => e.id === id)?.starts_at ?? null;
  const todo = events
    .filter((e) => !done.has(e.id))
    .sort((a, b) => (dueOf(a.id) ?? "9999").localeCompare(dueOf(b.id) ?? "9999") || a.starts_at.localeCompare(b.starts_at));
  const finished = events.filter((e) => done.has(e.id));
  // Each linked page, read the way the website reads it (cached 10 minutes): where pretix and the app
  // disagree, Comms decides what to fix – nothing is copied either way (round 2026-12-19).
  const checks = new Map(
    await Promise.all(
      finished.map(async (e) => {
        const page = await fetchPretixPage(e.pretix_url);
        return [e.id, pretixDifferences({ startsAt: e.starts_at, priceCents: e.price_cents, approvedText: e.descriptions?.approved_text ?? null }, page, formatDateTime)] as const;
      }),
    ),
  );
  const listed = show === "todo" ? todo : show === "done" ? finished : events;
  // The event a link named stays in view whatever the filter (round 2026-11-10): it used to vanish from
  // "To set up" the moment it was ticked – no "Set up by", no Undo – and a link to one already set up showed nothing.
  const named = events.find((e) => e.id === sp.event);
  const shown = named && !listed.includes(named) ? [named, ...listed] : listed;
  const counts = { todo: todo.length, done: finished.length, all: events.length };
  const overdue = todo.filter((e) => dayDiff(today, berlinDate(e.starts_at)) <= 3).length;
  const showHref = (filter: Show) => `/team/comms/pretix${filter === "todo" ? "" : `?show=${filter}`}`;

  return (
    <>
      <PageHeader title="Comms" description="Set up each event's pretix page and paste its link – the website shows its text and links to it for tickets." />
      <CommsTabs current="pretix" month={null} executive={isExecutive(viewer.roles)} />
      {(
        <section className="rounded-2xl border border-gray-200 bg-white shadow-sm" data-testid="pretix-list">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-4 sm:px-5">
            {(["todo", "done", "all"] as Show[]).map((filter) => (
              <Link
                key={filter}
                href={showHref(filter)}
                aria-current={show === filter ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  show === filter ? "border-esn bg-esn text-white" : "border-gray-200 bg-white text-gray-700 hover:border-esn hover:text-esn"
                )}
                data-testid={`pretix-show-${filter}`}
              >
                {filter === "todo" ? "To set up" : filter === "done" ? "Done" : "All"}
                <span className={cn("rounded-full px-1.5 text-xs font-semibold tabular-nums", show === filter ? "bg-white/20" : "bg-gray-100 text-gray-600")}>{counts[filter]}</span>
              </Link>
            ))}
            {overdue > 0 && (
              <span className="ml-auto text-xs font-semibold text-red-700" data-testid="pretix-overdue">
                {plural(overdue, "event")} in the next 3 days without a pretix page
              </span>
            )}
          </div>
          {!shown.length ? (
            <div className="p-5">
              <EmptyState>{show === "todo" ? "Every upcoming event has its pretix page. 🎉" : "Nothing here yet."}</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shown.map((e) => {
                const state = done.get(e.id) ?? null;
                const due = dueOf(e.id);
                const dueIn = due ? dayDiff(today, berlinDate(due)) : null;
                const inDays = dayDiff(today, berlinDate(e.starts_at));
                const desc = DESCRIPTION_STATUS[e.descriptions?.status ?? "missing"];
                return (
                  <li
                    key={e.id}
                    id={`pretix-${e.id}`}
                    className={cn("flex scroll-mt-24 flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5", sp.event === e.id && "bg-amber-50 ring-2 ring-inset ring-amber-300")}
                    data-testid={`pretix-row-${e.id}`}
                  >
                    <div className="flex min-w-0 flex-1 gap-3">
                      <DateTile iso={e.starts_at} />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link href={`/events/${e.id}/description?from=comms`} className="break-words font-semibold text-gray-900 hover:text-esn">
                            {e.title}
                          </Link>
                          {isBigEvent({ big: e.big, type: e.type }) && <Badge tone="amber">big</Badge>}
                          {e.status === "draft" && <Badge tone="gray">draft</Badge>}
                          {e.audience === "members" && <Badge tone="purple">members only</Badge>}
                        </div>
                        {/* Internal events (round 2026-12-21): a hidden pretix event, reachable only by its link. */}
                        {e.audience === "members" && (
                          <p className="text-xs font-medium text-purple-800" data-testid="pretix-private">
                            Internal event: make the pretix page hidden (not listed in the shop) and share its link with members only.
                          </p>
                        )}
                        <p className="text-xs text-gray-500">
                          {berlinTime(e.starts_at)} · {inDays === 0 ? "today" : inDays === 1 ? "tomorrow" : `in ${plural(inDays, "day")}`} ·{" "}
                          <span className={cn(desc?.tone === "green" || desc?.tone === "purple" ? "text-emerald-700" : "text-gray-500")}>description: {desc?.label.toLowerCase() ?? "–"}</span>
                        </p>
                        {state ? (
                          <p className="text-xs text-emerald-700" data-testid="pretix-done-by">
                            ✓ Set up{state.by ? ` by ${namesOf([state.by], team ?? [])}` : ""}
                            {state.at ? `, ${formatShortDate(state.at)}` : ""}
                          </p>
                        ) : null}
                        {state && (checks.get(e.id)?.length ? (
                          <ul className="space-y-0.5 text-xs font-semibold text-amber-800" data-testid="pretix-differences">
                            {checks.get(e.id)!.map((d) => (
                              <li key={d.field}>⚠ {d.message}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-gray-500" data-testid="pretix-matches">
                            pretix and the app agree – the website shows pretix&apos;s text, date and prices.
                          </p>
                        ))}
                        {!state && (
                          <p className={cn("text-xs", dueIn === null ? "text-gray-500" : dueIn <= 3 ? "font-semibold text-red-700" : dueIn <= 7 ? "font-semibold text-amber-700" : "text-gray-600")} data-testid="pretix-due">
                            <Ticket className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                            {due ? (dueIn! <= 0 ? "Due today – the event is today" : `Due before the event, ${formatShortDate(due)}`) : "Set it up before the event"}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="sm:shrink-0">
                      <PretixSetup event={{ id: e.id, title: e.title }} state={state ? { link: state.link } : null} editable={editable} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
