import { WorkspaceLink } from "./WorkspaceLink";
import { SeriesPicker } from "./SeriesPicker";
import { folderUsable } from "@/lib/driveProblems";
import type { Metadata } from "next";
import { loadEventForPage } from "@/lib/events";
import { berlinDate, formatCents, formatDate, formatDateTime, formatShortDate, isoToBerlinInput, monthLabel, nowMs } from "@/lib/dates";
import { describeActivity } from "@/lib/activity";
import { understaffedNote } from "@/lib/checklist";
import { titleDoubts } from "@/lib/folderName";
import { BookOpenCheck, CalendarClock, Lock, Sparkles, Ban, CalendarX2, ChevronDown, History, Image as ImageIcon, Info, MessageSquare, TriangleAlert, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { EmptyState, buttonVariants } from "@/components/ui";
import { isMembersOnly, onBigTrack, onOwnTrack } from "@/lib/bigEvents";
import { Avatar, Callout } from "@/components/EventKit";
import { Panel } from "@/components/Panel";
import { cn } from "@/lib/utils";
import { ActionButton } from "@/components/ActionButton";
import { claimSlot, decideUnderstaffed, reopenEvent, requestChatSpace } from "@/app/actions/roster";
import { CancelEventForm, CancellationDecision, DropOutButton, MoveEventForm, RequestCancellationForm } from "./EventClient";
import { CANCEL_CONSEQUENCES } from "@/lib/labels";
import { isAre, plural } from "@/lib/plural";
import { eventAddress, formatVenue } from "@/lib/address";
import { hasRole, isBoard, isInternalPlanner } from "@/lib/roles";
import { EventCover } from "@/components/EventCover";
import { budgetPriceText, loadBudget, loadRooms, ROOM_STATUS } from "@/lib/eventPlanning";
import { checklistInput } from "@/lib/eventStatus";
import { eventChecklist, type ChecklistItem } from "@/lib/checklist";
import { loadEarlierRuns, loadSeriesChoice } from "@/lib/playbook";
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
  const { event, cycle, supabase, viewer, isOc, isEvents, isPlanner, canManage, isStaff, isTeam, descriptionDeadline } = await loadEventForPage(id);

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
  const mayCover = (isEvents || hasRole(viewer.roles, "comms")) && !["dropped", "draft"].includes(event.status);
  const { data: listed } = mayCover ? await supabase.from("site_events").select("id").eq("id", id).maybeSingle() : { data: null };
  // Budget for Finance and university rooms from HR (round 2026-12-19).
  const planning = (isStaff || isTeam) && !["dropped"].includes(event.status);
  const [budget, rooms] = planning ? await Promise.all([loadBudget(supabase, id), loadRooms(supabase, id)]) : [null, []];
  // The Playbook (2026-12-21): before the event, what its last run left for the next team.
  const upcomingRun = Date.parse(event.starts_at) > nowMs();
  const [lastRun] = (isStaff || isTeam) && upcomingRun && event.status !== "dropped" ? await loadEarlierRuns(supabase, event, 1, false) : [];
  const { data: workspace } = isStaff || isTeam ? await supabase.from("event_workspaces").select("folder_url, folder_path, series_id, drive_problem").eq("event_id", id).maybeSingle() : { data: null };
  // A folder from before the series keeps its place. Helpers may say the series the first time, before the event.
  const series =
    (isStaff || isEvents) && !["draft", "cancelled", "dropped"].includes(event.status) && (!workspace?.folder_path || workspace.series_id) && (isOc || isEvents || upcomingRun || workspace?.series_id)
      ? await loadSeriesChoice(supabase, event, workspace?.series_id ?? null)
      : null;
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

  // Overhaul 2026-12-20: what needs a decision on top, full width; then the team at the left and
  // the facts for others (pricing, rooms, cover, where it is published, activity) at the right.
  // Where the event stands, in a few words per part (overhaul 2026-12-20): for its team and the teams.
  const statusGroups = isStaff || isTeam ? buildStatus(await checklistInput(supabase, event, descriptionDeadline, viewer.id)) : null;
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
  const rightSide = !!statusGroups || mayCover;
  // The schedule (a month still being planned) edits its events itself.
  const told = ["confirmed", "understaffed"].includes(event.status);
  const mayMove = isPlanner && upcoming && (told || (onOwnTrack(event) && ["draft", "scheduled"].includes(event.status)));
  const mayCancel = (isPlanner && upcoming && ["confirmed", "understaffed"].includes(event.status)) || (mayAsk && upcoming && event.status === "confirmed");
  return (
    <div className="space-y-6">
        {/* A weekend trip or special event on its own track (round 2026-12-20): the Events team staffs it on Big events. */}
        {/* An internal event (round 2026-12-21): members only, planned by HR and the Board on their own tab. */}
        {isMembersOnly(event) && (
          <Callout
            tone="info"
            icon={Lock}
            title="An internal event – for MESA members only."
            data-testid="members-only-banner"
            actions={
              isTeam ? (
                <Link href={`/team/internal/events/${id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {isEvents || isInternalPlanner(viewer.roles) ? "Plan and staff it" : "See its staffing"}
                </Link>
              ) : undefined
            }
          >
            Everything works as for any event – description, pricing for Finance, Chat space, attendance, hand-in, Playbook – but it is never on the website or ESN Activities, and
            its pretix page is hidden: share the link with members only.
          </Callout>
        )}
        {isTeam && onBigTrack(event) && !isMembersOnly(event) && (
          <Callout tone="info" icon={Sparkles} title="A big event, staffed by hand." data-testid="big-event-banner"
            actions={
              <Link href={`/team/events/big/${id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                {isEvents ? "Plan and staff it" : "See its staffing"}
              </Link>
            }
          >
            The Events team picks its OCs and helpers (a call to everyone or to the people it invites). Finance approves its budget.
          </Callout>
        )}
        {lastRun && (
          <Callout
            tone="info"
            icon={BookOpenCheck}
            title={`This event ran before – ${lastRun.title} left notes for you (${formatShortDate(lastRun.startsAt)}).`}
            data-testid="last-run-notes"
            actions={
              <Link href={`/events/${id}/playbook`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Read the playbook
              </Link>
            }
          >
            {lastRun.debrief?.recommendations.trim() ? (
              <p className="line-clamp-3 whitespace-pre-line">“{lastRun.debrief.recommendations.trim()}”</p>
            ) : (
              <p>What went well and wrong, the prep work and the materials it takes.</p>
            )}
            {(lastRun.playbook.prep.length > 0 || lastRun.playbook.materials.length > 0) && (
              <p className="mt-1 text-xs">
                {plural(lastRun.playbook.prep.length, "prep step")} and {plural(lastRun.playbook.materials.length, "material")} to take over.
              </p>
            )}
          </Callout>
        )}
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

      {/* Two even columns (overhaul 2026-12-20): the people and where it is published at the left, the money,
          rooms and cover at the right. One column when a viewer only gets one side. */}
      <div className={cn("grid items-start gap-6", rightSide && "lg:grid-cols-2")}>
        <div className="min-w-0 space-y-6">
          {/* Compact (overhaul 2026-12-20): small rows, the count in the title, the Chat space as one line. */}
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
            {/* The Chat space belongs to the team (round 2026-12-20: no panel of its own; one line since the overhaul). */}
            {/* Only the way in (round 2026-12-20): the space is created by itself, so no "not yet" explanation. */}
          {(event.chat_space_url || (isEvents && !event.chat_space_requested_at && !["draft", "dropped"].includes(event.status))) && (
            <div id="chat-space" className="mt-3 flex scroll-mt-4 flex-wrap items-center gap-x-3 gap-y-2 border-t border-gray-100 pt-3 text-sm" data-testid="chat-space">
              <MessageSquare className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              {event.chat_space_url ? (
                <a href={event.chat_space_url} target="_blank" rel="noopener noreferrer" className="font-medium text-esn hover:underline">
                  Open the event&apos;s Chat space ↗
                </a>
              ) : (
                <ActionButton action={requestChatSpace} input={{ event_id: id }} variant="outline" size="sm" done="The Chat space is being created.">
                  Create Chat space now
                </ActionButton>
              )}
            </div>
          )}
          {workspace?.folder_url && folderUsable(workspace.drive_problem) && (
            <div className="mt-3 border-t border-gray-100 pt-3" data-testid="workspace-link">
              <WorkspaceLink workspace={workspace} />
              <Link href={`/events/${id}/playbook?files=open#workspace`} className="ml-8 text-sm text-esn hover:underline">
                View files in Playbook →
              </Link>
            </div>
          )}
          {/* The folders in Drive keep it in their name until somebody says which is right (2026-12-27). */}
          {(isStaff || isEvents) && !["draft", "cancelled", "dropped"].includes(event.status) && doubts.length > 0 && (
            <p className="mt-3 flex items-start gap-3 border-t border-gray-100 pt-3 text-sm text-gray-700" data-testid="title-doubt">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                The title says “{doubts.join("”, “")}”, but the event is on {formatDate(event.starts_at)}. Please check which is right.
              </span>
            </p>
          )}
          {/* Its series and place in Drive: said when the event is made, corrected here; never silently without one (2026-12-27). */}
          {series && (
            <div className="mt-3 border-t border-gray-100 pt-3" data-testid="event-series">
              <SeriesPicker key={id} eventId={id} choice={series} mayChange={(isOc || isEvents) && (upcomingRun || !workspace?.folder_url)} folder={!!workspace?.folder_url} />
            </div>
          )}
          </Panel>

          {mayMove && (
            <section aria-label="New date or time?" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm sm:px-5 [&>form]:basis-full" data-testid="move-event">
              <CalendarClock className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <p className="min-w-[12rem] flex-1 text-sm">
                <span className="font-semibold text-gray-900">New date or time?</span> <span className="text-gray-500">{when}</span>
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
          {/* Cancelling, in a box of its own under the team (round 2026-12-20; a quiet line before). */}
          {mayCancel && (
            <section aria-label="Can't take place?" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm sm:px-5 [&>form]:basis-full" data-testid="event-actions">
              <CalendarX2 className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <p className="min-w-[12rem] flex-1 text-sm">
                <span className="font-semibold text-gray-900">Can&apos;t take place?</span>{" "}
                <span className="text-gray-500">{isPlanner ? "The team and the Chat space are told." : "It stays on until the Events team decides."}</span>
              </p>
              {isPlanner ? <CancelEventForm eventId={id} title={event.title} when={when} /> : <RequestCancellationForm eventId={id} title={event.title} when={when} />}
            </section>
          )}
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
        {rightSide && (
          <div className="min-w-0 space-y-6">
            {statusGroups && <EventStatusList groups={statusGroups} />}
            {mayCover && (
              <Panel title="Cover photo for the public website" icon={ImageIcon} id="cover">
                <EventCover eventId={id} path={event.cover_image_path} listed={!!listed} />
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
