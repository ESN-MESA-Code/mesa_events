import type { Metadata } from "next";
import { loadEventForPage } from "@/lib/events";
import { berlinDate, formatCents, formatDate, formatDateTime, formatShortDate, isoToBerlinInput, monthLabel, nowMs } from "@/lib/dates";
import { describeActivity } from "@/lib/activity";
import { understaffedNote } from "@/lib/checklist";
import { titleDoubts } from "@/lib/folderName";
import { CalendarClock, Ban, CalendarX2, ChevronDown, History, Info, Settings2, TriangleAlert, UserPlus, Users } from "lucide-react";
import Link from "@/components/Link";
import { EmptyState } from "@/components/ui";
import { isMembersOnly, onBigTrack, onOwnTrack } from "@/lib/bigEvents";
import { Avatar, Callout } from "@/components/EventKit";
import { Panel } from "@/components/Panel";
import { cn } from "@/lib/utils";
import { ActionButton } from "@/components/ActionButton";
import { claimSlot, decideUnderstaffed, reopenEvent } from "@/app/actions/roster";
import { CancelEventForm, CancellationDecision, DropOutButton, MoveEventForm, RequestCancellationForm } from "./EventClient";
import { CANCEL_CONSEQUENCES } from "@/lib/labels";
import { isAre, plural } from "@/lib/plural";
import { eventAddress, formatVenue } from "@/lib/address";
import { hasRole, isBoard, isInternalPlanner } from "@/lib/roles";
import { EventCover } from "@/components/EventCover";
import { budgetPriceText, loadBudget, loadRooms, ROOM_STATUS } from "@/lib/eventPlanning";
import { checklistInput } from "@/lib/eventStatus";
import { eventChecklist, nextStep, type ChecklistItem } from "@/lib/checklist";
import { loadEarlierRuns } from "@/lib/playbook";
import { EventStatusList, type StatusGroup, type StatusRow, type StatusState } from "./EventStatusList";

/** The description's state in a few words for the status list. */
const DESCRIPTION_SHORT: Record<string, string> = {
  missing: "not started",
  draft: "draft",
  submitted: "with Comms",
  changes_requested: "changes requested",
  approved: "approved, not posted yet",
  published: "published",
};

export const metadata: Metadata = { title: "Event" };

export default async function EventOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, cycle, supabase, viewer, isOc, isEvents, isPlanner, canManage, isStaff, isTeam, descriptionDeadline, myAssignment } = await loadEventForPage(id);

  // After the start the OC (or the Events team) reports who was missing (2026-11-07).
  const [{ data: roster }, { data: slots }, { data: log }, { data: reasons }, { data: published }, { data: requests }] = await Promise.all([
    supabase.from("assignments").select("id, role, status, source, dropped_at, profile_id, profiles(full_name, email)").eq("event_id", id).order("created_at"),
    supabase.rpc("open_slots"),
    supabase.from("activity_log").select("id, at, actor_email, entity, action, details").eq("event_id", id).order("at", { ascending: false }).limit(20),
    // Drop-out reasons: the OC and the Events team only (RLS).
    canManage ? supabase.from("assignment_drop_reasons").select("assignment_id, reason").eq("event_id", id) : Promise.resolve({ data: [] }),
    // Where the event is published (brief 2026-10-29, E1): staff and teams, read-only.
    isStaff || isTeam ? supabase.rpc("publication_status", { events: [id] }) : Promise.resolve({ data: [] }),
    // Cancellation requests (round 2026-11-03): the OC asks, the Events team decides.
    isStaff || isTeam
      ? supabase.from("cancellation_requests").select("id, requested_by, reason, requested_at, decision, decision_note, decided_at").eq("event_id", id).order("requested_at", { ascending: false }).limit(1)
      : Promise.resolve({ data: [] }),
  ]);
  // The cover photo for the public website: Events and Comms – it follows the ESN visual identity, not the OC's job (round 2026-12-19).
  const mayCover = !isMembersOnly(event) && (isEvents || hasRole(viewer.roles, "comms")) && !["dropped", "draft"].includes(event.status);
  const { data: listed } = mayCover ? await supabase.from("site_events").select("id").eq("id", id).maybeSingle() : { data: null };
  // Budget for Finance and university rooms from HR (round 2026-12-19).
  const planning = (isStaff || isTeam) && !["dropped"].includes(event.status);
  const [budget, rooms] = planning ? await Promise.all([loadBudget(supabase, id), loadRooms(supabase, id)]) : [null, []];
  // The Playbook (2026-12-21): before the event, what its last run left for the next team.
  const upcomingRun = Date.parse(event.starts_at) > nowMs();
  const [lastRun] = (isStaff || isTeam) && upcomingRun && event.status !== "dropped" ? await loadEarlierRuns(supabase, event, 1, false) : [];
  const doubts = titleDoubts(event.title, { start: berlinDate(event.starts_at), end: event.ends_at && berlinDate(event.ends_at) });
  const reasonOf = new Map((reasons ?? []).map((r) => [r.assignment_id, r.reason]));
  const active = (roster ?? []).filter((a) => a.status === "active");
  const dropped = (roster ?? []).filter((a) => a.status === "dropped_out");
  const slot = (slots ?? []).find((s) => s.event_id === id);
  const hasOc = active.some((a) => a.role === "oc");
  const helpers = active.filter((a) => a.role === "helper").length;
  // Until the month's roster is confirmed a member sees only themselves on it (roster_published()): "0/2 helpers" was wrong.
  const rosterHidden = !isTeam && !!cycle && cycle.status !== "confirmed";
  const lastRequest = (requests ?? [])[0] ?? null;
  const openRequest = lastRequest && !lastRequest.decision ? lastRequest : null;
  const requester = openRequest ? ((roster ?? []).find((a) => (a.profiles as { email: string } | null)?.email === openRequest.requested_by)?.profiles as { full_name: string } | null)?.full_name ?? openRequest.requested_by : null;
  // The OC asks instead of cancelling; the Events team cancels directly.
  const mayAsk = isOc && !isPlanner && !openRequest && ["confirmed", "understaffed"].includes(event.status);
  const upcoming = Date.parse(event.starts_at) > nowMs();
  // What a confirm dialog names (usability review #8).
  const when = formatDateTime(event.starts_at);
  const venue = formatVenue(event.location, eventAddress(event));
  const name = (a: (typeof active)[number]) => (a.profiles as { full_name: string } | null)?.full_name ?? "?";
  const names = new Map((roster ?? []).map((a) => [a.profile_id, name(a)]));
  // Plain language for everyone; the raw log for Events, executives and admins.
  const rawLog = isEvents || isBoard(viewer.roles) || viewer.roles.includes("admin");
  const activity = (log ?? [])
    .map((l) => ({ ...l, text: describeActivity({ ...l, details: (l.details ?? {}) as Record<string, unknown> }, (pid) => names.get(pid)) }))
    .filter((l) => l.text)
    .slice(0, 8);

  // Where the event stands, in a few words per part (overhaul 2026-12-20): for its team and the teams.
  const checklist = isStaff || isTeam ? await checklistInput(supabase, event, descriptionDeadline, viewer.id) : null;
  const statusGroups = checklist && buildStatus(checklist);
  function buildStatus(input: Awaited<ReturnType<typeof checklistInput>>): StatusGroup[] {
    const base = `/events/${id}`;
    const items = new Map(eventChecklist(input).map((i) => [i.key, i]));
    const channel = new Map((published ?? []).map((p) => [p.channel, p]));
    const started = Date.parse(event.starts_at) <= nowMs();
    const row = (key: string, label: string, href: string, detail?: (i: ChecklistItem) => string | undefined): StatusRow[] => {
      const i = items.get(key);
      return i ? [{ key, label, state: i.state, detail: detail ? detail(i) : i.detail, href }] : [];
    };
    const room = rooms.find((x) => x.status === "booked") ?? rooms.find((x) => x.status === "requested") ?? rooms[0];
    const chatAt = channel.get("chat")?.at;
    const short = (iso?: string | null) => (iso ? formatShortDate(iso) : "");
    return [
      {
        title: "Before",
        rows: [
          // No Chat space row (round 2026-12-20): it is created by itself, nothing for the OC to do.
          ...row(
            "description",
            "Description",
            `${base}/description`,
            () =>
              DESCRIPTION_SHORT[input.description] +
              (input.description === "published" && chatAt ? ` ${short(chatAt)}` : "") +
              (input.description !== "published" && input.descriptionDeadline && !started ? ` · due ${short(input.descriptionDeadline)}` : "")
          ),
          ...row("budget", "Pricing", `${base}/description?stage=pricing`, (i) => (i.state === "done" && budget ? `${budgetPriceText(budget, formatCents)} · approved` : i.detail)),
          ...(room
            ? [
                {
                  key: "room",
                  label: "University room",
                  state: (room.status === "booked" ? "done" : room.status === "requested" ? "todo" : "late") as StatusState,
                  detail: room.status === "booked" ? room.room || "booked" : ROOM_STATUS[room.status].label,
                  href: `${base}/description?stage=basics`,
                },
              ]
            : []),
          // No pretix row (round 2026-12-20): Comms sets it up, nothing for the OC to do.
        ],
      },
      {
        title: "On the day",
        rows: [...row("attendance", "Attendance list", `${base}/attendance`, (i) => (i.state === "done" ? "signed off" : (i.detail ?? "not signed off yet"))), ...row("cash", "Cash box", `${base}/cash`)],
      },
      {
        title: "After",
        rows: [
          ...row("photos", "Photos", `${base}/hand-in#photos`, (i) => i.detail ?? "none yet"),
          ...row("receipts", "Receipts", `${base}/hand-in#receipts`),
          // The report with the debrief for the next team (one step since 2026-12-21), last.
          ...row("report", "Report & debrief", `${base}/hand-in#event-report`, (i) => (i.state === "done" ? "written" : started ? "not written yet" : "after the event")),
          // No ESN Activities row (round 2026-12-20): the Board uploads it, nothing for the OC to do.
        ],
      },
    ];
  }
  // The one thing to do next, for the event's own team; what waits for a decision is said above already.
  const step = myAssignment && checklist ? nextStep(checklist, myAssignment.role as "oc" | "helper") : null;
  const next = step && step.kind !== "done" && step.anchor !== "decide" ? step : null;
  // Facts that ask for nothing: they were boxes above everything else (until 2026-12-29).
  const toKnow: { testId: string; title: string; text: string; href?: string; link?: string }[] = [];
  if (lastRun) {
    const { prep, materials, notes } = lastRun.playbook;
    const lesson = lastRun.debrief?.recommendations.trim();
    toKnow.push({
      testId: "last-run-notes",
      title: `It ran before, on ${formatDate(lastRun.startsAt)}`,
      text: lesson ? `“${lesson}”` : prep.length || materials.length ? `Its team left ${plural(prep.length, "prep step")} and ${plural(materials.length, "material")} to take over.` : notes ? `“${notes.length > 200 ? `${notes.slice(0, 200).trimEnd()}…` : notes}”` : "Its team left notes on what went well and wrong.",
      href: `/events/${id}/playbook`,
      link: "Read the playbook",
    });
  }
  if (isMembersOnly(event)) {
    toKnow.push({
      testId: "members-only-banner",
      title: "An internal event, for MESA members only",
      text: "It is never on the website or ESN Activities, and its pretix page is hidden: share the link with members only.",
      ...(isTeam && { href: `/team/internal/events/${id}`, link: isEvents || isInternalPlanner(viewer.roles) ? "Plan and staff it" : "See its staffing" }),
    });
  } else if (isTeam && onBigTrack(event)) {
    toKnow.push({
      testId: "big-event-banner",
      title: "A big event, staffed by hand",
      text: "The Events team picks its OCs and helpers. Finance approves its budget.",
      href: `/team/events/big/${id}`,
      link: isEvents ? "Plan and staff it" : "See its staffing",
    });
  }
  // The schedule (a month still being planned) edits its events itself.
  const told = ["confirmed", "understaffed"].includes(event.status);
  const mayMove = isPlanner && upcoming && (told || (onOwnTrack(event) && ["draft", "scheduled"].includes(event.status)));
  const mayCancel = (isPlanner && upcoming && ["confirmed", "understaffed"].includes(event.status)) || (mayAsk && upcoming && event.status === "confirmed");
  return (
    <div className="space-y-6">
        {event.status === "understaffed" && !onOwnTrack(event) && (
          <Callout
            tone="warning"
            icon={TriangleAlert}
            title="This event is short of people."
            id="decide"
            className="scroll-mt-4"
            data-testid="understaffed-banner"
            actions={
              canManage && (
                <>
                {hasOc && (
                  <ActionButton action={decideUnderstaffed} input={{ event_id: id, decision: "run" }} variant="success" done="It runs with the team it has – open slots can still be claimed.">
                    Run it anyway
                  </ActionButton>
                )}
                {isEvents ? (
                  <ActionButton
                    action={decideUnderstaffed}
                    input={{ event_id: id, decision: "cancel" }}
                    variant="destructive"
                    confirm={{ title: `Cancel ${event.title} on ${when}?`, body: CANCEL_CONSEQUENCES, confirmLabel: "Cancel the event", cancelLabel: "Keep it", danger: true }}
                    done="Event cancelled."
                  >
                    Cancel the event
                  </ActionButton>
                ) : (
                  mayAsk && upcoming && <RequestCancellationForm eventId={id} title={event.title} when={when} />
                )}
                </>
              )
            }
          >
            <p>
              {slot?.open_oc ? "It has no OC. " : ""}
              {slot && slot.open_helpers > 0 ? `${plural(slot.open_helpers, "helper slot")} ${isAre(slot.open_helpers)} open. ` : ""}
              {understaffedNote(hasOc, isOc ? "oc" : isEvents ? "events" : "other")}
            </p>
          </Callout>
        )}

        {openRequest && (
          <Callout tone="warning" icon={CalendarX2} title={`${requester} asked the Events team to cancel this event (${formatShortDate(openRequest.requested_at)}).`} data-testid="cancellation-request">
            <p>“{openRequest.reason}” – it stays on until the Events team decides.</p>
            <CancellationDecision requestId={openRequest.id} title={event.title} when={when} canDecide={isEvents && upcoming} canWithdraw={isOc && !isEvents} />
          </Callout>
        )}
        {!openRequest && lastRequest?.decision === "declined" && (isOc || isEvents) && event.status !== "cancelled" && (
          <Callout tone="info" icon={Info} title={`The Events team kept this event on (${formatShortDate(lastRequest.decided_at!)}).`} data-testid="cancellation-declined">
            “{lastRequest.decision_note}”
          </Callout>
        )}

        {event.status === "cancelled" && (
          <Callout
            tone="error"
            icon={Ban}
            title="This event is cancelled."
            data-testid="cancelled-banner"
            actions={
              isPlanner &&
              upcoming && (
                <ActionButton
                  action={reopenEvent}
                  input={{ event_id: id }}
                  variant="outline"
                  confirm={{ title: `Reopen ${event.title} on ${when}?`, body: "It goes back to confirmed or under-staffed, depending on its team, and the Chat space is told.", confirmLabel: "Reopen" }}
                  done="Event reopened."
                >
                  Reopen the event
                </ActionButton>
              )
            }
          >
            <p>
              {event.cancelled_at ? `Cancelled ${formatShortDate(event.cancelled_at)}` : "Cancelled"}
              {event.cancel_reason ? ` – ${event.cancel_reason.replace(/[.\s]+$/, "")}` : ""}. The team and the Chat space were told; receipts already registered stay valid.
            </p>
          </Callout>
        )}

        {/* The folders in Drive keep it in their name until somebody says which is right (2026-12-27). */}
        {(isStaff || isEvents) && !["draft", "cancelled", "dropped"].includes(event.status) && doubts.length > 0 && (
          <Callout tone="warning" icon={CalendarClock} title="The title and the date do not match." data-testid="title-doubt">
            The title says “{doubts.join("”, “")}”, but the event is on {formatDate(event.starts_at)}. Please check which is right.
          </Callout>
        )}

      {/* What is left to do at the left; what to know below it; the people and the rare actions at the right (2026-12-29). A
          viewer without the to-do list sees the team alone. On a phone: to do, what to know, team, the rest. */}
      <div className={cn("grid items-start gap-6", statusGroups && "lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]")}>
        {(statusGroups || toKnow.length > 0) && (
          <div className="min-w-0 space-y-6">
            {statusGroups && <EventStatusList groups={statusGroups} next={next && { label: next.label, href: `/events/${id}${next.tab ? `/${next.tab}` : ""}#${next.anchor}`, waiting: next.kind === "waiting", due: next.due ? formatShortDate(next.due) : undefined }} />}
            {toKnow.length > 0 && (
              <Panel title="Good to know" icon={Info} testId="good-to-know">
                <ul className="divide-y divide-gray-100">
                  {toKnow.map((k) => (
                    <li key={k.testId} className="py-3 text-sm first:pt-0 last:pb-0" data-testid={k.testId}>
                      <p className="font-medium text-gray-900">{k.title}</p>
                      <p className="mt-0.5 line-clamp-3 text-gray-600">{k.text}</p>
                      {k.href && (
                        <Link href={k.href} className="mt-1 inline-flex min-h-8 items-center font-medium text-esn hover:underline max-sm:min-h-11">
                          {k.link} →
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}
        <div className="min-w-0 space-y-6">
          {/* Compact (overhaul 2026-12-20): small rows, the count in the title. */}
          <Panel
            title="Team"
            icon={Users}
            testId="team-panel"
            aside={
              rosterHidden ? (
                <span className="text-sm text-gray-500">Roster not confirmed yet</span>
              ) : (
              <span className={cn("text-sm tabular-nums", helpers >= event.helpers_needed ? "text-emerald-700" : "text-gray-600")}>
                <span className="font-semibold">
                  {helpers}/{event.helpers_needed}
                </span>{" "}
                helpers
              </span>
              )
            }
          >
            {!roster?.length && <EmptyState>The roster is not published yet.</EmptyState>}
            {event.understaffed_decision === "run" && helpers < event.helpers_needed && (
              <p className="-mt-2 mb-2 text-xs text-gray-600" data-testid="runs-short">
                Runs with fewer helpers – decided {event.understaffed_decided_at ? formatShortDate(event.understaffed_decided_at) : ""}. Open slots can still be claimed.
              </p>
            )}
            <ul className="-mt-1 space-y-0.5" data-testid="roster">
              {active
                .sort((a, b) => (a.role === b.role ? 0 : a.role === "oc" ? -1 : 1))
                .map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2.5 py-1">
                    <Avatar name={name(a)} strong={a.role === "oc"} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      <span className="font-medium text-gray-900">{name(a)}</span>
                      {a.profile_id === viewer.id && <span className="ml-1 text-xs font-semibold text-esn">(you)</span>}
                      <span className="text-gray-500">
                        {" "}
                        · {a.role === "oc" ? "OC" : "Helper"}
                        {a.source === "replacement" && ", took an open slot"}
                      </span>
                    </span>
                    {a.profile_id === viewer.id && upcoming && <DropOutButton assignmentId={a.id} role={a.role as "oc" | "helper"} title={event.title} />}
                  </li>
                ))}
            </ul>
            {slot && upcoming && (
              <div className="mt-3 space-y-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-3 text-sm" data-testid="open-slots">
                <p className="flex flex-wrap items-center gap-x-2 font-semibold text-amber-900">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Open slots
                  <span className="font-normal text-amber-800">
                    {[slot.open_oc && "the OC", slot.open_helpers > 0 && plural(slot.open_helpers, "helper")].filter(Boolean).join(" and ")}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {slot.open_oc && !isStaff && (
                    <ActionButton
                      action={claimSlot}
                      input={{ event_id: id, role: "oc" }}
                      confirm={{ title: `Become the OC of ${event.title}?`, body: `${when}${venue ? ` · ${venue}` : ""}. You own the event from now on: details, description, attendance and hand-in. You are added to its Chat space.`, confirmLabel: "Become the OC" }}
                      done={`You're now the OC of ${event.title} – the description is your next step.`}
                    >
                      Claim the OC slot
                    </ActionButton>
                  )}
                  {slot.open_helpers > 0 && !isStaff && (
                    <ActionButton
                      action={claimSlot}
                      input={{ event_id: id, role: "helper" }}
                      confirm={{ title: `Help at ${event.title}?`, body: `${when}${venue ? ` · ${venue}` : ""}. The OC is told, and you are added to the event's Chat space.`, confirmLabel: "Yes, I'll help" }}
                      done={`You're now a helper at ${event.title} – see you on ${formatShortDate(event.starts_at)}.`}
                    >
                      Claim a helper slot ({slot.open_helpers} open)
                    </ActionButton>
                  )}
                  {isStaff && <span className="text-amber-900">{slot.open_oc ? "The OC slot" : plural(slot.open_helpers, "helper slot")} open – find a replacement in the Chat space.</span>}
                </div>
              </div>
            )}
            {dropped.length > 0 && (isTeam || isOc) && (
              <p className="mt-2 text-xs text-gray-500" data-testid="dropped-out">
                Dropped out: {dropped.map((a) => `${name(a)} (${a.role}${reasonOf.get(a.id) ? `: ${reasonOf.get(a.id)}` : ""})`).join("; ")}
              </p>
            )}
          </Panel>

          {/* Needed now and then: one card instead of a box each. */}
          {(mayMove || mayCancel || mayCover) && (
            <Panel title="Manage event" icon={Settings2} testId="manage-event">
              <div className="divide-y divide-gray-100">
                {mayMove && (
                  <section aria-label="Date and time" className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm first:pt-0 last:pb-0 [&>form]:basis-full" data-testid="move-event">
                    <p className="min-w-[9rem] flex-1">
                      <span className="block font-medium text-gray-900">Date and time</span>
                      <span className="text-gray-500">{when}</span>
                    </p>
                    <MoveEventForm
                      key={`${event.starts_at}${event.ends_at}`}
                      eventId={id}
                      title={event.title}
                      starts={isoToBerlinInput(event.starts_at)}
                      ends={event.ends_at ? isoToBerlinInput(event.ends_at) : ""}
                      month={cycle ? monthLabel(cycle.month) : null}
                      told={!!event.chat_space_url && told}
                    />
                  </section>
                )}
                {mayCover && (
                  <details className="group py-3 text-sm first:pt-0 last:pb-0">
                    <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-gray-900">Cover photo</span>
                        <span className="text-gray-500">{event.cover_image_path ? "Added, for the public website" : "None yet, for the public website"}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div id="cover" className="scroll-mt-4 pt-3">
                      <EventCover eventId={id} path={event.cover_image_path} listed={!!listed} />
                    </div>
                  </details>
                )}
                {mayCancel && (
                  <section aria-label="Cancel the event" className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm first:pt-0 last:pb-0 [&>form]:basis-full" data-testid="event-actions">
                    <p className="min-w-[9rem] flex-1">
                      <span className="block font-medium text-gray-900">Can&apos;t take place?</span>
                      <span className="text-gray-500">{isPlanner ? "The team and the Chat space are told." : "It stays on until the Events team decides."}</span>
                    </p>
                    {isPlanner ? <CancelEventForm eventId={id} title={event.title} when={when} /> : <RequestCancellationForm eventId={id} title={event.title} when={when} />}
                  </section>
                )}
              </div>
            </Panel>
          )}
        </div>
      </div>
      {(activity.length > 0 || (rawLog && (log ?? []).length > 0)) && (
        // Folded (round 2026-12-20): looked at now and then, not every visit.
        <details className="group rounded-2xl border border-gray-200 bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3.5 text-sm font-semibold text-gray-900 sm:px-5 [&::-webkit-details-marker]:hidden">
            <History className="h-4 w-4 text-esn" aria-hidden="true" />
            Recent activity
            <ChevronDown className="ml-auto h-4 w-4 text-gray-400 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-gray-100 px-4 py-4 sm:px-5">
          <ul className="space-y-3 text-sm text-gray-700" data-testid="activity">
            {activity.map((l) => (
              <li key={l.id} className="relative flex gap-3 pl-4 before:absolute before:left-0 before:top-1.5 before:h-2 before:w-2 before:rounded-full before:bg-esn/30">
                <span className="min-w-0 flex-1">{l.text}</span>
                <span className="shrink-0 text-xs text-gray-500">{formatShortDate(l.at)}</span>
              </li>
            ))}
          </ul>
          {rawLog && (
            <details className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-600">
              <summary className="cursor-pointer font-medium text-esn">Raw log</summary>
              <ul className="mt-1 space-y-1 break-all font-mono" data-testid="raw-log">
                {(log ?? []).map((l) => (
                  <li key={l.id}>
                    {formatDateTime(l.at)} · {l.actor_email ?? "system"} · {l.entity} {l.action}
                  </li>
                ))}
              </ul>
            </details>
          )}
          </div>
        </details>
      )}
    </div>
  );
}
