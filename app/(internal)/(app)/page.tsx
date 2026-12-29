import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import {
  CalendarClock,
  CalendarDays,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Heart,
  FileText,
  Hand,
  HandHeart,
  Landmark,
  ListTodo,
  Lightbulb,
  MessageCircleHeart,
  MessagesSquare,
  Receipt,
  Ticket,
  Upload,
  UsersRound,
  Wallet,
  type LucideIcon,
  Sparkles,
} from "lucide-react";
import { createSessionClient, getViewer } from "@/lib/supabase/session";
import { addMonths, cycleLabel, formatCents, formatShortDate, monthOf, monthStartIso, nextMonthStartIso, nowMs } from "@/lib/dates";
import { berlinDate, berlinInputToIso, berlinTime } from "@/lib/dates";
import { TIME_ZONE } from "@/lib/env";
import { monthParam } from "@/lib/month";
import { volunteerForms } from "@/lib/eventStatus";
import { cyclesWithProgress } from "@/lib/cycleFacts";
import { APP_ROLES, hasRole, isExecutive, isInternalPlanner, roleGroups, isBoard } from "@/lib/roles";
import { STAFFED_KINDS, internalStaffing } from "@/lib/internal";
import { peopleOf } from "@/lib/internalEvents";
import { loadEsn } from "@/lib/esn/load";
import type { NextStep } from "@/lib/checklist";
import { DueLabel } from "@/components/status";
import { plural } from "@/lib/plural";
import { OrientationCard } from "@/components/Orientation";
import { dutyHref, stepHref } from "@/components/MyEventCard";
import { ComingUpCard } from "@/components/ComingUpCard";
import { answerable, loadCallsForMe } from "@/lib/bigEvents";
import { LiveCard, SectionHeader, SlotCard, TeamCard, TodoRow, queueTotal, type QueueTone, type TeamQueue } from "@/components/home";
import { StatCard } from "@/components/ui";
import { familyStyle } from "@/lib/appreciation/colors";
import { byUrgency, needsYou } from "@/lib/myEvents";
import { itemTimed, loadMyDuties, loadMyEvents, myItems } from "@/lib/myEventsLoad";
import { dutyTimed } from "@/lib/myDuties";
import { cycleTimeline, upcomingCycleMonth } from "@/lib/timeline";
import { loadTimelineDays } from "@/lib/timelineLoad";
import { AHEAD_MONTHS, PUBLISHABLE_STATUSES } from "@/lib/publishing";
import { appreciationEnabled } from "@/lib/features";
import { loadLastSugarSent, loadSugarBoard, loadSugarTeams, loadSugarUnread, type BoardRef, type SugarNote } from "@/lib/sugar/load";
import { sugarReminder } from "@/lib/sugar/reminder";
import { loadParticipantNotesWaiting } from "@/lib/feedback/notes";
import { unreadPill } from "@/lib/sugar/ui";
import { TodoCap } from "@/components/TodoCap";
import { MembershipCheck } from "@/components/duties/MembershipCheck";
import { loadDutySlots, loadMyMembership } from "@/lib/dutiesLoad";
import { dutyActions, dutyGaps } from "@/lib/duties";
import { semesterFor } from "@/lib/internal";

export const metadata: Metadata = { title: "Home" };

const DAY = 86_400_000;
/** Open slots shown on Home; the rest are on the Calendar. */
const OPEN_SLOTS = 3;
/** Open office hour and Stammtisch duties shown on Home beside them; the rest are on Volunteer → Duties. */
const OPEN_DUTIES = 2;
/** What a next step is about, as an icon. */
function stepIcon(step: Pick<NextStep, "tab" | "anchor">): LucideIcon {
  if (step.anchor === "register-receipt" || step.anchor === "your-receipts") return Receipt;
  if (step.tab === "description") return FileText;
  if (step.tab === "attendance") return ClipboardCheck;
  if (step.tab === "hand-in") return Upload;
  if (step.tab === "cash") return Wallet;
  if (step.anchor === "chat-space") return MessagesSquare;
  if (step.anchor === "decide") return CircleHelp;
  return CalendarDays;
}

// "What's next for me" (round 2026-11-03 (2)), laid out anew on 2026-11-04
// (design canvas "MESA Home Redesign"): an event happening now or a duty on
// now as its own card; To do with everything else that needs the member – a
// next step overdue or due within a week, an open volunteer form, ideas others
// asked the member to join, payout details, paper receipts, a cash box to sign
// off; Help wanted with the open slots (offers, not obligations); the member's
// next events; Coming up in MESA beside them; the team queues for team
// members in their own band below. Everything about the member's own events
// is on My events; the cycle dates are on the Calendar.
//
// Everything is asked for at once (2026-12-29): only what needs another
// answer waits for it. The teams' queues take longest and follow on their own.
export default async function HomePage() {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const appreciationOn = appreciationEnabled();
  const isEvents = hasRole(viewer.roles, "events");
  const isComms = hasRole(viewer.roles, "comms");
  const isFinance = hasRole(viewer.roles, "finance");
  const isExec = isExecutive(viewer.roles);
  // Every team's queue for the Board; the executive board gets ESN Activities (round 2026-12-19).
  const board = isBoard(viewer.roles);
  // A newbie's way to membership this semester (round 2026-12-19).
  const semester = semesterFor(berlinDate(new Date(now).toISOString()));
  const isPlanner = isInternalPlanner(viewer.roles);
  const isAdmin = hasRole(viewer.roles, "admin");
  const hasTeam = isEvents || isComms || isFinance || isExec || isPlanner || isAdmin;

  // `.then` sends the question now, not when somebody waits for the answer.
  const slotsAsked = supabase.rpc("open_slots").then((r) => r.data ?? []);
  const eventsAsked = loadMyEvents(supabase, viewer.id, now, { since: now - 45 * DAY });
  // The teams' queues, loaded once: the overview's figure and the team cards.
  const queuesAsked: Promise<TeamQueue[]> = Promise.all([
    isEvents || board ? loadEventsQueue(slotsAsked) : null,
    isComms || board ? loadCommsQueue() : null,
    isFinance || board ? loadFinanceQueue() : null,
    isPlanner || board ? loadInternalQueue() : null,
    isExec ? loadEsnQueue() : null,
    isAdmin ? loadAdminQueue() : null,
  ]).then((all) => all.filter((q): q is TeamQueue => !!q && queueTotal(q) > 0));
  // An error shows where the queues are drawn; until then nobody waits for them.
  queuesAsked.catch(() => {});

  const [
    appreciation,
    membership,
    forms,
    events,
    duties,
    slots,
    slotEvents,
    { data: claims },
    { count: everAssigned },
    { data: payout },
    { data: asked },
    dutySlots,
    allCalls,
    { sugarUnread, lastSugar, newestNote },
    notesWaiting,
    comingUp,
  ] = await Promise.all([
    appreciationOn,
    viewer.roles.includes("newbie") ? loadMyMembership(supabase, semester.key) : null,
    volunteerForms(viewer.id),
    eventsAsked,
    loadMyDuties(supabase, viewer.id, now),
    slotsAsked,
    slotsAsked.then(async (open) =>
      open.length
        ? ((await supabase.from("events").select("id, title, starts_at, location, event_categories(name, emoji, family)").in("id", open.map((s) => s.event_id)).order("starts_at")).data ?? [])
        : []
    ),
    supabase
      .from("reimbursements")
      .select("id, status, payout_method, event_id, events(id, title), receipts(vendor, amount_cents)")
      .eq("claimant_id", viewer.id)
      .in("status", ["not_submitted", "beleg_received", "checked"]),
    // A member who never had an event gets the orientation (usability review #14).
    supabase.from("assignments").select("id", { count: "exact", head: true }).eq("profile_id", viewer.id),
    supabase.from("profile_payout_details").select("profile_id").eq("profile_id", viewer.id).maybeSingle(),
    supabase.from("idea_partners").select("role, event_ideas(id, title, status, profiles:proposer_id(full_name))").eq("profile_id", viewer.id).eq("status", "invited"),
    // Office hours and Stammtisch with a slot open, for Help wanted (round 2026-12-20).
    loadDutySlots(supabase, now),
    // Weekend trips and big events looking for people (round 2026-12-20).
    loadCallsForMe(supabase, viewer.id, now).catch(() => []),
    appreciationOn.then((on) => (on ? loadHomeSugar(viewer.id) : { sugarUnread: { unread: 0, pending: 0 }, lastSugar: undefined, newestNote: null })),
    // Participants' thank-yous waiting for the OC's OK (appreciation M2; the database counts only what the viewer may decide).
    Promise.all([appreciationOn, eventsAsked]).then(([on, mine]) =>
      on ? loadParticipantNotesWaiting(supabase, mine.filter((a) => a.event.status !== "dropped").map((a) => a.event.id)).catch(() => []) : []
    ),
    ComingUpCard({ viewerId: viewer.id, now }),
  ]);
  const pending = appreciation && !sugarUnread.unread ? unreadPill(0, sugarUnread.pending) : null;
  // Ideas still open (or accepted, before the roster) where someone named the member as partner.
  const partnerRequests = (asked ?? [])
    .map((a) => ({ role: a.role, idea: a.event_ideas as unknown as { id: string; title: string; status: string; profiles: { full_name: string } | null } | null }))
    .filter((r) => r.idea && ["proposed", "accepted"].includes(r.idea.status));

  const mine = events.filter((a) => a.event.status !== "dropped");
  const needed = byUrgency(
    mine.filter((a) => needsYou(a.event, a.step, now)),
    (a) => a.event,
    (a) => a.step,
    now
  );
  const neededIds = new Set(needed.map((a) => a.event.id));
  // Duties at office hours and Stammtisch: on duty now, or a cash box to sign off (round 2026-11-03 (2)).
  const neededDuties = duties.filter((d) => needsYou(dutyTimed(d.duty), d.step, now));

  // Home names only the very next one (round 2026-12-19); every step on it is in To do, the rest on My events.
  const next = myItems(mine, duties)
    .filter((x) => Date.parse(itemTimed(x).starts_at) > now)
    .sort((a, b) => itemTimed(a).starts_at.localeCompare(itemTimed(b).starts_at))[0];
  const nextHref = next ? (next.type === "event" ? `/events/${next.item.event.id}?from=home` : dutyHref(next.item)) : null;
  const nextTitle = next ? (next.type === "event" ? next.item.event.title : next.item.duty.title) : null;

  const myIds = new Set(mine.map((a) => a.event.id));
  // Weekend trips and big events looking for people (round 2026-12-20): an invitation is a to-do, an open call is help wanted.
  const calls = answerable(allCalls, now);
  const invitedCalls = calls.filter((c) => c.invited);
  const openCalls = calls.filter((c) => !c.invited);
  const claimable = slots.filter((s) => !myIds.has(s.event_id));
  const slotOf = new Map(claimable.map((s) => [s.event_id, s]));
  // Duties the viewer can take now (a newbie only helps); the same rules as Volunteer → Duties.
  const isNewbie = viewer.roles.includes("newbie");
  const openDuties = dutySlots
    .map((d) => ({ slot: d, can: dutyActions(d, viewer.id, isNewbie, now) }))
    .filter(({ can }) => can.takeOc || can.takeHelper);
  // Help wanted: the first ESN event slots and duties, by date, so the duties are not pushed off by the events.
  const helpWanted = [
    ...slotEvents.filter((e) => slotOf.has(e.id)).slice(0, OPEN_SLOTS).map((e) => {
      const s = slotOf.get(e.id);
      const cat = e.event_categories as unknown as { name: string; emoji: string; family: string } | null;
      return {
        key: e.id,
        startsAt: e.starts_at,
        card: {
          title: e.title,
          href: `/events/${e.id}?from=home`,
          need: s?.open_oc ? "Needs an OC" : `Needs ${plural(s?.open_helpers || 1, "helper")}`,
          location: e.location,
          category: cat ? `${cat.emoji ? `${cat.emoji} ` : ""}${cat.name}` : null,
          color: familyStyle(cat?.family).color,
        } as Omit<React.ComponentProps<typeof SlotCard>, "startsAt">,
      };
    }),
    ...openDuties.slice(0, OPEN_DUTIES).map(({ slot, can }) => {
      const helpers = dutyGaps(slot).helpers;
      const kind = slot.kind === "office_hour" ? "Office hour" : "Stammtisch";
      const need = [can.takeOc && "an OC", can.takeHelper && plural(helpers || 1, "helper")].filter(Boolean).join(" and ");
      return {
        key: slot.id,
        startsAt: slot.startsAt,
        card: {
          title: slot.title,
          href: "/volunteer/duties",
          // The kind only when the title does not say it already.
          kind: slot.title.toLowerCase().includes(kind.toLowerCase()) ? undefined : kind,
          need: `Needs ${need}`,
          location: slot.location || null,
          color: slot.kind === "office_hour" ? "#697080" : "#F59E0B",
          cta: { short: "Sign up", long: "Sign up" },
        } as Omit<React.ComponentProps<typeof SlotCard>, "startsAt">,
      };
    }),
    ...openCalls.map((c) => ({
      key: `call-${c.event.id}`,
      startsAt: c.event.starts_at,
      card: {
        title: c.event.title,
        href: "/volunteer/big",
        kind: c.event.type === "weekend_trip" ? "Weekend trip" : "Special event",
        need: "Looking for OCs and helpers",
        location: c.event.location,
        color: "#C026D3",
        cta: { short: "Offer", long: "Offer to help" },
      } as Omit<React.ComponentProps<typeof SlotCard>, "startsAt">,
    })),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const moreSlots = Math.max(0, claimable.length - OPEN_SLOTS);
  const moreDuties = Math.max(0, openDuties.length - OPEN_DUTIES);
  const helpLink =
    moreSlots || !moreDuties
      ? { href: "/calendar", label: moreSlots ? `${plural(moreSlots, "more")} on the Calendar` : "Calendar" }
      : { href: "/volunteer/duties", label: `${plural(moreDuties, "more duty", "more duties")}` };

  const openForms = forms.filter((f) => !f.submittedAt);
  // Saved profile details reach every open claim; without them Finance cannot pay.
  const noPayout = payout ? 0 : (claims ?? []).filter((c) => !c.payout_method).length;
  // Paper receipts not handed in, unless their event's step already says so.
  const receipts = (claims ?? []).filter((c) => c.status === "not_submitted" && !(c.event_id && neededIds.has(c.event_id)));

  const liveEvents = needed.filter((a) => a.live);
  const liveDuties = neededDuties.filter((d) => d.live);
  const todoEvents = needed.filter((a) => !a.live);
  const todoDuties = neededDuties.filter((d) => !d.live);
  const todo = todoEvents.length + todoDuties.length + openForms.length + invitedCalls.length + partnerRequests.length + (noPayout ? 1 : 0) + receipts.length + notesWaiting.length;
  const live = liveEvents.length + liveDuties.length;
  // "Pass some sugar on": after a while without a note, or when nothing else is to do. An invitation, so it is not counted.
  const reminder = lastSugar === undefined ? null : sugarReminder(lastSugar, todo, now);

  // The priorities' rows (capped at 3 + "See all").
  const todoRows: React.ReactNode[] = [
    ...todoEvents.map(({ event, step }) => (
      <TodoRow
        key={event.id}
        testId="home-step"
        linkTestId="next-step"
        href={stepHref(event.id, step, "home")}
        icon={stepIcon(step)}
        title={step.label}
        detail={
          <>
            {event.title} · {formatShortDate(event.starts_at)}
            {step.due && (
              <>
                {" · "}
                <DueLabel iso={step.due} now={now} note={step.dueNote} />
              </>
            )}
          </>
        }
        due={step.due}
        now={now}
        cta="Continue"
      />
    )),
    ...todoDuties.map((d) => (
      <TodoRow
        key={d.key}
        testId="home-duty"
        linkTestId="duty-step"
        href={dutyHref(d)}
        icon={d.step.cash ? Wallet : CalendarClock}
        title={d.step.label}
        detail={`${d.duty.title} · ${formatShortDate(d.duty.starts_at)}`}
        now={now}
      />
    )),
    // The open volunteer form is the month's one big ask: featured.
    ...openForms.map((f) => (
      <TodoRow
        key={f.id}
        testId="home-volunteer"
        href="/volunteer"
        icon={Hand}
        title={`The volunteer form for ${cycleLabel(f.month)} is open`}
        detail={<>{f.form_closes_at ? <DueLabel iso={f.form_closes_at} now={now} /> : "Open now"} · say which events you can OC or help with</>}
        due={f.form_closes_at}
        now={now}
        cta="Fill in the form"
        variant="featured"
      />
    )),
    // The Events team invited the member to help at a trip or big event (round 2026-12-20).
    ...invitedCalls.map((c) => (
      <TodoRow
        key={`call-${c.event.id}`}
        testId="home-big-invite"
        href="/volunteer/big"
        icon={Sparkles}
        title={`You're invited to help at ${c.event.title}`}
        detail={<>{formatShortDate(c.event.starts_at)}{c.call.closesAt ? <> · <DueLabel iso={c.call.closesAt} now={now} /></> : null} · the Events team asks you</>}
        due={c.call.closesAt}
        now={now}
        cta="Answer"
      />
    )),
    ...partnerRequests.map(({ role, idea }) => (
      <TodoRow
        key={idea!.id}
        testId="home-partner-request"
        href="/ideas"
        icon={Lightbulb}
        title={`${idea!.profiles?.full_name ?? "Someone"} asks you to run ${idea!.title} with them`}
        detail={`As ${role === "oc" ? "co-OC" : "helper"} – say yes or no on the Ideas page`}
        now={now}
        cta="Answer"
      />
    )),
    ...(noPayout > 0
      ? [
          <TodoRow
            key="payout"
            testId="home-claims"
            href="/me/reimbursements#payout"
            icon={Landmark}
            title="Add your IBAN or PayPal"
            detail={`Finance cannot pay ${plural(noPayout, "claim")} until you do.`}
            now={now}
            cta="Add payout details"
          />,
        ]
      : []),
    ...receipts.map((c) => {
      const e = c.events as { id: string; title: string } | null;
      const r = c.receipts as { vendor: string; amount_cents: number } | null;
      return (
        <TodoRow
          key={c.id}
          testId="home-claims"
          href={c.event_id ? `/events/${c.event_id}/hand-in?from=home#your-receipts` : "/me/reimbursements"}
          icon={Receipt}
          title="Hand the paper receipt to Finance"
          detail={`${r?.vendor} · ${formatCents(r?.amount_cents)}${e ? ` · ${e.title}` : ""}`}
          now={now}
          cta="Details"
        />
      );
    }),
    ...notesWaiting.map((n) => (
      <TodoRow
        key={`notes-${n.eventId}`}
        testId="home-participant-notes"
        href={`/events/${n.eventId}/feedback#waiting`}
        icon={MessageCircleHeart}
        title={`${n.waiting === 1 ? "A thank-you from a participant waits" : `${n.waiting} thank-yous from participants wait`} for your OK`}
        detail={n.eventTitle}
        now={now}
        cta="Review"
      />
    )),
  ];
  // The sugar invitation: an invitation, not a task – soft, last, never counted.
  const sugarRow = reminder && <TodoRow key="sugar" testId="home-sugar-reminder" href="/sugar/new" icon={Heart} title="Pass some sugar on" detail={reminder} now={now} variant="soft" />;
  if (sugarRow && todo > 0) todoRows.push(sugarRow);

  const openSlots = claimable.length + openDuties.length;
  const upcomingMine = myItems(mine, duties).filter((x) => Date.parse(itemTimed(x).starts_at) > now).length;
  const firstName = viewer.name.split(" ")[0];
  const berlinNow = new TZDate(now, TIME_ZONE);
  const hour = berlinNow.getHours();
  const greeting = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const mostUrgent = [...todoEvents.map((a) => a.step.due), ...openForms.map((f) => f.form_closes_at)].filter((d): d is string => !!d).sort()[0];

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* The welcome (product redesign 2026-12-20): the date, a greeting by the time of day, one line about the community; the next event and the newest sugar in small type. */}
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:gap-8">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-gray-500">{format(berlinNow, "EEEE, d MMMM")}</p>
          <h1 className="mt-1 text-[1.625rem] font-bold leading-tight tracking-tight text-gray-900 sm:text-[2rem]">
            {greeting}, {firstName}! <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-1 text-[15px] text-gray-500">Here&apos;s what&apos;s happening in your ESN community.</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-col gap-1.5 text-sm text-gray-600 md:max-w-[45%] md:items-end">
          <p className="flex min-w-0 max-w-full items-baseline gap-1 whitespace-nowrap" data-testid="home-next">
            <CalendarDays className="h-4 w-4 shrink-0 self-center text-gray-400" aria-hidden="true" />
            {next && nextHref ? (
              <>
                <span className="shrink-0">Next:</span>
                <Link href={nextHref} className="min-w-0 truncate font-semibold text-gray-900 hover:text-esn">
                  {nextTitle}
                </Link>
                <span className="shrink-0 tabular-nums">
                  · {formatShortDate(itemTimed(next).starts_at)}, {berlinTime(itemTimed(next).starts_at)}
                </span>
              </>
            ) : (
              <span className="truncate">{mine.length || duties.length ? "Nothing else coming up for you" : "Nothing planned for you yet"}</span>
            )}
          </p>
          {/* Sugar (round 2026-12-20): a short quote of the newest note, or what waits for the viewer's OK. */}
          {(newestNote || pending || (appreciation && sugarUnread.unread > 0)) && (
            <Link href="/sugar" className="hidden min-w-0 max-w-full items-center gap-1.5 rounded-md hover:text-esn md:flex" data-testid="sugar-excerpt">
              <Heart className="h-4 w-4 shrink-0 text-esn-magenta" strokeWidth={2.4} aria-hidden="true" />
              {newestNote ? (
                <>
                  <span className="min-w-0 truncate italic">“{noteExcerpt(newestNote)}”</span>
                  <span className="shrink-0 text-gray-500">– {newestNote.author_label}</span>
                  {sugarUnread.unread > 1 && <span className="shrink-0 font-semibold text-esn-magenta">+{sugarUnread.unread - 1}</span>}
                </>
              ) : (
                <span className="truncate font-medium">{pending ?? unreadPill(sugarUnread.unread, 0)}</span>
              )}
            </Link>
          )}
        </div>
      </header>

      {liveEvents.map(({ event, step }) => (
        <LiveCard
          key={event.id}
          testId="home-step"
          label="Happening now"
          title={event.title}
          titleHref={stepHref(event.id, step, "home")}
          titleTestId="next-step"
          stepLabel={step.label}
          primary={{ href: `/events/${event.id}/attendance?from=home`, label: "Open attendance (QR code)", testId: "happening-now" }}
          secondary={{ href: `/events/${event.id}?from=home`, label: "Event page" }}
        />
      ))}
      {liveDuties.map((d) => (
        <LiveCard
          key={d.key}
          testId="home-duty"
          label="On duty now"
          title={d.duty.title}
          titleHref={dutyHref(d)}
          titleTestId="duty-step"
          stepLabel={d.step.label}
          primary={d.step.cash ? { href: dutyHref(d), label: "Open the cash box" } : undefined}
        />
      ))}

      {/* The overview: three real counts, each a way into its section. */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4" data-testid="home-stats">
        <StatCard
          label="Your to-dos"
          value={todo}
          hint={todo ? (mostUrgent ? `Next deadline ${formatShortDate(mostUrgent)}` : "Most urgent first") : "You're all caught up"}
          icon={ListTodo}
          tone={todo ? "blue" : "green"}
          href="#priorities"
        />
        <StatCard
          label="Open volunteer slots"
          value={openSlots}
          hint={openSlots ? "ESN events, office hours & Stammtisch" : "Every slot is taken"}
          icon={HandHeart}
          tone="orange"
          href={claimable.length || !openDuties.length ? "#help-wanted" : "/volunteer/duties"}
        />
        {hasTeam ? (
          <Suspense fallback={<StatCard label="Waiting in your teams" value={<span aria-hidden="true">…</span>} hint="Counting" icon={UsersRound} tone="green" href="#coming-up-title" />}>
            <TeamsStat asked={queuesAsked} />
          </Suspense>
        ) : (
          <StatCard
            label="Your upcoming events"
            value={upcomingMine}
            hint={nextTitle ?? "Claim a slot to join one"}
            icon={Ticket}
            tone="green"
            href="/me"
          />
        )}
      </div>

      {/* Two columns on wide screens (about 2 : 1): the member's own things, then the teams and what comes up in MESA. One column on phones, priorities first. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          {todo > 0 ? (
            <section id="priorities" aria-labelledby="todo-title" className="scroll-mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card" data-testid="home-needs-you">
              <div className="px-5 pb-3 pt-5 sm:px-6">
                <SectionHeader id="todo-title" title="Your priorities" count={todo} note="Most urgent first" />
              </div>
              <TodoCap rows={todoRows} />
            </section>
          ) : (
            <section id="priorities" aria-label="Your priorities" className="scroll-mt-6 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-card" data-testid="home-needs-you">
              <div className="flex items-center gap-3 bg-success-soft px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-sm" aria-hidden="true">
                  <CircleCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-emerald-900">{live ? "Nothing else waiting for you" : "Nothing waiting for you"}</p>
                  <p className="text-sm text-emerald-800/80">You&apos;re all caught up – have a look at the open slots below.</p>
                </div>
              </div>
              {sugarRow && <ul className="border-t border-emerald-100">{sugarRow}</ul>}
            </section>
          )}

          {!everAssigned && <OrientationCard hasPayout={!!payout} />}
          {membership?.newbie && <MembershipCheck m={membership} semester={semester.name} compact />}

          {helpWanted.length > 0 && (
            <section id="help-wanted" aria-labelledby="help-title" className="scroll-mt-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card" data-testid="home-open-slots">
              <div className="px-5 pb-3 pt-5 sm:px-6">
                <SectionHeader id="help-title" title="Help wanted" note="Claim an open slot" link={helpLink} />
              </div>
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {helpWanted.map((h) => (
                  <SlotCard key={h.key} startsAt={h.startsAt} {...h.card} />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          {hasTeam && (
            <Suspense fallback={<div className="h-40 rounded-2xl bg-gray-200/80 motion-safe:animate-pulse" role="status" aria-label="Loading your teams" />}>
              <TeamsCard asked={queuesAsked} />
            </Suspense>
          )}
          <aside className="min-w-0">
            {comingUp}
          </aside>
        </div>
      </div>
    </div>
  );
}

/** The overview's figure for the team pages: everything waiting there. */
async function TeamsStat({ asked }: { asked: Promise<TeamQueue[]> }) {
  const queues = await asked;
  const waiting = queues.reduce((n, q) => n + queueTotal(q), 0);
  return (
    <StatCard
      label="Waiting in your teams"
      value={waiting}
      hint={waiting ? queues.map((q) => q.title).join(" · ") : "Nothing waiting"}
      icon={UsersRound}
      tone={waiting ? "magenta" : "green"}
      href={queues[0]?.href ?? "#coming-up-title"}
    />
  );
}

/** The queues of the viewer's teams; nothing when none has something waiting. */
async function TeamsCard({ asked }: { asked: Promise<TeamQueue[]> }) {
  const queues = await asked;
  if (!queues.length) return null;
  return (
    <section aria-labelledby="teams-title" className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card" data-testid="home-teams">
      <div className="px-5 pb-3 pt-5 sm:px-6">
        <SectionHeader id="teams-title" title="Waiting in your teams" />
      </div>
      <div className="divide-y divide-gray-100 border-t border-gray-100">
        {queues.map((q) => (
          <TeamCard key={q.key} queue={q} />
        ))}
      </div>
    </section>
  );
}

/** Latest sugar and the unread pill (appreciation M1); the newest note on the viewer's own boards, quoted in the greeting row while something is unread. */
async function loadHomeSugar(viewerId: string) {
  const supabase = await createSessionClient();
  const [sugarUnread, lastSugar] = await Promise.all([
    loadSugarUnread(supabase).catch(() => ({ unread: 0, pending: 0 })),
    // Unknown (an error): no reminder rather than a wrong one.
    loadLastSugarSent(supabase).catch(() => undefined),
  ]);
  if (!sugarUnread.unread) return { sugarUnread, lastSugar, newestNote: null };
  const newestNote = await loadSugarTeams(supabase)
    .then((teams) => {
      // The viewer's own board and their teams' boards (unread counts both), both tabs.
      const boards: BoardRef[] = [{ kind: "member", id: viewerId }, ...teams.filter((t) => t.mine).map((t) => ({ kind: "team" as const, id: t.team }))];
      return Promise.all(boards.flatMap((b) => (["public", "private"] as const).map((tab) => loadSugarBoard(supabase, b, tab, null, 1).catch(() => ({ notes: [] as SugarNote[] })))));
    })
    .then((pages) => pages.flatMap((pg) => pg.notes).filter((n) => !n.is_mine).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0] ?? null)
    .catch(() => null);
  return { sugarUnread, lastSugar, newestNote };
}

async function loadEventsQueue(slotsAsked: PromiseLike<unknown[]>): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const [{ data: cycles }, slots, days] = await Promise.all([
    supabase.from("planning_cycles").select("id, month, status, form_closes_at, description_deadline, dates_set_at").order("month"),
    slotsAsked,
    loadTimelineDays(supabase),
  ]);
  // Done cycles drop out (review 2026-10-29 A4); only last month to two months ahead count (usability review #11).
  const progress = (await cyclesWithProgress(supabase, cycles ?? [])).filter((c) => !c.progress.done);
  const now = nowMs();
  const thisMonth = monthOf(new Date(now).toISOString());
  const near = progress.filter((c) => c.month >= addMonths(thisMonth, -1) && c.month <= addMonths(thisMonth, 2));
  // The month the timeline plans now needs a cycle (round 2026-11-02).
  const upcoming = upcomingCycleMonth(now, days);
  const missing = !(cycles ?? []).some((c) => c.month === upcoming);
  const late = Date.parse(cycleTimeline(upcoming, days).formOpens) < now;
  const lateCycles = near.filter((c) => c.progress.late);
  return {
    key: "events",
    title: "Events team",
    dot: "bg-esn",
    href: "/team/events",
    testId: "queue-events",
    figures: [
      ...(missing ? [{ label: `No cycle for ${cycleLabel(upcoming)} yet – plan it`, value: 1, tone: (late ? "red" : "amber") as QueueTone, href: "/team/events?new=1" }] : []),
      ...lateCycles.map((c) => ({
        label: `${cycleLabel(c.month)} is behind`,
        note: c.progress.current ? `${c.progress.steps.find((s) => s.state === "current")!.label}: ${c.progress.action}` : c.progress.summary,
        value: 1,
        tone: "red" as QueueTone,
        href: `/team/events/cycles/${c.id}`,
      })),
      { label: "Upcoming events short of people", value: slots.length, tone: "amber", href: "/team/events" },
    ],
  };
}

async function loadCommsQueue(): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const now = nowMs();
  const endOfToday = berlinInputToIso(`${berlinDate(new Date(now + DAY).toISOString())}T00:00`);
  const [{ data }, { data: noPretix }, { count: todos }] = await Promise.all([
    supabase.rpc("description_overview"),
    // Upcoming events without their pretix page (round 2026-11-02; a field on the event since 2026-12-19).
    supabase
      .from("events")
      .select("id")
      .in("status", [...PUBLISHABLE_STATUSES])
      .eq("source", "platform")
      .is("pretix_url", null)
      .gt("starts_at", new Date(now).toISOString())
      .lt("starts_at", monthStartIso(addMonths(monthOf(new Date(now).toISOString()), AHEAD_MONTHS + 1))),
    // Advertising to-dos due by the end of today, not ticked off (round 2026-12-19).
    supabase.from("comms_todos").select("id", { count: "exact", head: true }).is("done_at", null).lt("due_at", endOfToday),
  ]);
  // Only what can still be done: no missed events, Late only while the event is ahead (review 2026-10-29 A6).
  const rows = (data ?? []).filter((r) => !r.missed).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  // Each figure leads to the month of its first event, filtered to that stage (brief 2026-10-29, C).
  const link = (list: typeof rows, show: string) => (list.length ? `/team/comms?month=${monthParam(monthOf(list[0].starts_at))}&show=${show}` : undefined);
  const review = rows.filter((r) => r.status === "submitted");
  const late = rows.filter((r) => r.late);
  return {
    key: "comms",
    title: "Comms",
    dot: "bg-esn-magenta",
    href: link([...review, ...late].sort((a, b) => a.starts_at.localeCompare(b.starts_at)), "needs") ?? "/team/comms",
    testId: "queue-comms",
    figures: [
      { label: "Descriptions awaiting review", value: review.length, href: link(review, "review") },
      { label: "Descriptions late", value: late.length, tone: "red", href: link(late, "write") },
      // Approved descriptions go to the Chat space by themselves; then the pretix page (round 2026-11-03).
      { label: "pretix pages to set up", value: (noPretix ?? []).length, tone: "amber", href: "/team/comms/pretix" },
      { label: "Posts due today", value: todos ?? 0, tone: "amber", href: "/team/comms/todo" },
    ],
  };
}

/**
 * HR and the Board (and IT, who look): the next four
 * weeks' Stammtisch and office hours without an OC or short of helpers, next
 * month with nothing planned yet, and university rooms to book.
 */
async function loadInternalQueue(): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const now = nowMs();
  const nextMonth = addMonths(monthOf(new Date(now).toISOString()), 1);
  const [{ data: soon }, { count: planned }, { count: rooms }] = await Promise.all([
    supabase
      .from("internal_events")
      .select("id, kind, helpers_needed")
      .eq("status", "scheduled")
      .in("kind", STAFFED_KINDS)
      .gte("starts_at", new Date(now).toISOString())
      .lte("starts_at", new Date(now + 28 * DAY).toISOString()),
    supabase.from("internal_events").select("id", { count: "exact", head: true }).gte("starts_at", monthStartIso(nextMonth)).lt("starts_at", nextMonthStartIso(nextMonth)),
    // University rooms the OCs asked for (round 2026-12-19).
    supabase.from("room_requests").select("id", { count: "exact", head: true }).eq("status", "requested"),
  ]);
  const people = await peopleOf(supabase, (soon ?? []).map((e) => e.id));
  const staffing = (soon ?? []).map((e) => {
    const list = people.get(e.id) ?? [];
    return internalStaffing(list.some((p) => p.role === "oc"), list.filter((p) => p.role === "helper").length, e.helpers_needed);
  });
  const noOc = staffing.filter((s) => s === "no_oc").length;
  // Helpers missing whether or not there is an OC (review 2026-12-12).
  const short = (soon ?? []).filter((e) => (people.get(e.id) ?? []).filter((p) => p.role === "helper").length < e.helpers_needed).length;
  return {
    key: "internal",
    title: "HR",
    dot: "bg-esn-accent",
    href: "/team/internal",
    testId: "queue-internal",
    figures: [
      { label: "Rooms to book", value: rooms ?? 0, href: "/team/internal/rooms" },
      { label: `Nothing planned for ${cycleLabel(nextMonth)} yet – plan it`, value: planned ? 0 : 1, tone: "amber", href: `/team/internal?view=month&month=${monthParam(nextMonth)}` },
      { label: "Duties without an OC (next 4 weeks)", value: noOc, tone: "red", href: "/team/internal/roster?only=open" },
      { label: "Duties short of helpers (next 4 weeks)", value: short, tone: "amber", href: "/team/internal/roster?only=open" },
    ],
  };
}

/** The executive board: events of the last half year still to upload to activities.esn.org (as the ESN Activities page counts them). */
async function loadEsnQueue(): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const now = nowMs();
  const { data: happened } = await supabase
    .from("events")
    .select("id")
    .in("status", ["confirmed", "understaffed", "completed"])
    .eq("source", "platform")
    .eq("audience", "everyone")
    .gte("starts_at", monthStartIso(addMonths(monthOf(new Date(now).toISOString()), -6)))
    .lte("starts_at", new Date(now).toISOString());
  const esn = await loadEsn(supabase, (happened ?? []).map((e) => e.id));
  const states = [...esn.values()].map((x) => x.status.state);
  return {
    key: "esn",
    title: "ESN Activities",
    dot: "bg-esn-orange",
    href: "/team/esn-activities",
    testId: "queue-esn",
    figures: [
      { label: "Events ready to upload", value: states.filter((s) => s === "ready").length, href: "/team/esn-activities" },
      { label: "Events still missing details", value: states.filter((s) => s === "not_ready").length, tone: "amber", href: "/team/esn-activities" },
    ],
  };
}

/** IT: background jobs that failed (retrying or given up) and role groups without an address. */
async function loadAdminQueue(): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const [{ data: jobs }, { count: feedback }] = await Promise.all([
    supabase.from("jobs").select("status").in("status", ["failed", "dead"]),
    // Feedback on the app nobody has handled yet (round 2026-12-20).
    supabase.from("app_feedback").select("id", { count: "exact", head: true }).is("done_at", null),
  ]);
  const dead = (jobs ?? []).filter((j) => j.status === "dead").length;
  const groups = roleGroups();
  return {
    key: "admin",
    title: "Admin",
    dot: "bg-gray-500",
    href: "/admin",
    testId: "queue-admin",
    figures: [
      { label: "Jobs that gave up", value: dead, tone: "red", href: "/admin" },
      { label: "Feedback to read", value: feedback ?? 0, tone: "blue", href: "/admin#feedback" },
      { label: "Jobs retrying", value: (jobs ?? []).length - dead, tone: "amber", href: "/admin" },
      { label: "Role groups not configured", value: APP_ROLES.filter((r) => !groups[r]).length, tone: "amber", href: "/admin" },
    ],
  };
}

async function loadFinanceQueue(): Promise<TeamQueue> {
  const supabase = await createSessionClient();
  const [{ data: claims }, { count: budgets }] = await Promise.all([
    supabase.from("reimbursements").select("status, claimant_id, payout_details(reimbursement_id)").in("status", ["not_submitted", "beleg_received", "checked"]),
    // Event budgets to approve (round 2026-12-19).
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  // One transfer per person with approved claims and bank details (round 2026-12-20).
  const toPay = new Set((claims ?? []).filter((c) => c.status === "checked" && c.payout_details).map((c) => c.claimant_id));
  return {
    key: "finance",
    title: "Finance",
    dot: "bg-esn-green",
    href: "/team/finance",
    testId: "queue-finance",
    figures: [
      { label: "Budgets to review", value: budgets ?? 0, href: "/team/finance/budgets" },
      { label: "Claims to check", value: (claims ?? []).filter((c) => c.status === "beleg_received").length, href: "/team/finance/claims?step=check" },
      { label: "Transfers to make", value: toPay.size, href: "/team/finance/claims?step=pay" },
      { label: "Paper receipts to receive", value: (claims ?? []).filter((c) => c.status === "not_submitted").length, tone: "amber", href: "/team/finance/claims?step=check" },
    ],
  };
}

/** A note's words on one line for the greeting row; a drawing without words says so. */
function noteExcerpt(n: SugarNote): string {
  const text = n.body.replace(/\s+/g, " ").trim();
  return text || (n.drawing_svg ? "a drawing" : "…");
}
