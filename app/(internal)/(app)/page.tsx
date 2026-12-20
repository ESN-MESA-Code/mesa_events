import type { Metadata } from "next";
import Link from "next/link";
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
  Landmark,
  Lightbulb,
  MessageCircleHeart,
  MessagesSquare,
  Receipt,
  TriangleAlert,
  Upload,
  Wallet,
  type LucideIcon,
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
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";
import { OrientationCard } from "@/components/Orientation";
import { dutyHref, stepHref } from "@/components/MyEventCard";
import { ComingUpCard } from "@/components/ComingUpCard";
import { LiveCard, SectionHeader, SlotCard, TodoRow } from "@/components/home";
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
export default async function HomePage() {
  const viewer = (await getViewer())!;
  const supabase = await createSessionClient();
  const now = nowMs();
  const appreciation = await appreciationEnabled();
  const isEvents = hasRole(viewer.roles, "events");
  const isComms = hasRole(viewer.roles, "comms");
  const isFinance = hasRole(viewer.roles, "finance");
  const isExec = isExecutive(viewer.roles);
  // Every team's queue for the Board; the executive board gets ESN Activities (round 2026-12-19).
  const board = isBoard(viewer.roles);
  // A newbie's way to membership this semester (round 2026-12-19).
  const semester = semesterFor(berlinDate(new Date(now).toISOString()));
  const membership = viewer.roles.includes("newbie") ? await loadMyMembership(supabase, semester.key) : null;

  const [forms, events, duties, { data: slots }, { data: claims }, { count: everAssigned }, { data: payout }, { data: asked }, dutySlots] = await Promise.all([
    volunteerForms(viewer.id),
    loadMyEvents(supabase, viewer.id, now, { since: now - 45 * DAY }),
    loadMyDuties(supabase, viewer.id, now),
    supabase.rpc("open_slots"),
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
  ]);
  // Latest sugar and the unread pill (appreciation M1).
  const [sugarUnread, lastSugar] = appreciation
    ? await Promise.all([
        loadSugarUnread(supabase).catch(() => ({ unread: 0, pending: 0 })),
        // Unknown (an error): no reminder rather than a wrong one.
        loadLastSugarSent(supabase).catch(() => undefined),
      ])
    : [{ unread: 0, pending: 0 }, undefined];
  // The newest note on the viewer's own board, quoted in the greeting row while something is unread (round 2026-12-20: no pill).
  const newestNote =
    appreciation && sugarUnread.unread > 0
      ? await loadSugarTeams(supabase)
          .then((teams) => {
            // The viewer's own board and their teams' boards (unread counts both), both tabs.
            const boards: BoardRef[] = [{ kind: "member", id: viewer.id }, ...teams.filter((t) => t.mine).map((t) => ({ kind: "team" as const, id: t.team }))];
            return Promise.all(boards.flatMap((b) => (["public", "private"] as const).map((tab) => loadSugarBoard(supabase, b, tab, null, 1).catch(() => ({ notes: [] as SugarNote[] })))));
          })
          .then((pages) => pages.flatMap((pg) => pg.notes).filter((n) => !n.is_mine).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))[0] ?? null)
          .catch(() => null)
      : null;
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
  // Participants' thank-yous waiting for the OC's OK (appreciation M2; the database counts only what the viewer may decide).
  const notesWaiting = appreciation ? await loadParticipantNotesWaiting(supabase, mine.map((a) => a.event.id)).catch(() => []) : [];
  // Duties at office hours and Stammtisch: on duty now, or a cash box to sign off (round 2026-11-03 (2)).
  const neededDuties = duties.filter((d) => needsYou(dutyTimed(d.duty), d.step, now));

  // Home names only the very next one (round 2026-12-19); every step on it is in To do, the rest on My events.
  const next = myItems(mine, duties)
    .filter((x) => Date.parse(itemTimed(x).starts_at) > now)
    .sort((a, b) => itemTimed(a).starts_at.localeCompare(itemTimed(b).starts_at))[0];
  const nextHref = next ? (next.type === "event" ? `/events/${next.item.event.id}?from=home` : dutyHref(next.item)) : null;
  const nextTitle = next ? (next.type === "event" ? next.item.event.title : next.item.duty.title) : null;

  const myIds = new Set(mine.map((a) => a.event.id));
  const claimable = (slots ?? []).filter((s) => !myIds.has(s.event_id));
  const { data: slotEvents } = claimable.length
    ? await supabase.from("events").select("id, title, starts_at").in("id", claimable.map((s) => s.event_id)).order("starts_at")
    : { data: [] };
  const slotOf = new Map(claimable.map((s) => [s.event_id, s]));
  // Duties the viewer can take now (a newbie only helps); the same rules as Volunteer → Duties.
  const isNewbie = viewer.roles.includes("newbie");
  const openDuties = dutySlots
    .map((d) => ({ slot: d, can: dutyActions(d, viewer.id, isNewbie, now) }))
    .filter(({ can }) => can.takeOc || can.takeHelper);
  // Help wanted: the first ESN event slots and duties, by date, so the duties are not pushed off by the events.
  const helpWanted = [
    ...(slotEvents ?? []).slice(0, OPEN_SLOTS).map((e) => {
      const s = slotOf.get(e.id);
      return { key: e.id, startsAt: e.starts_at, card: { title: e.title, href: `/events/${e.id}?from=home`, need: s?.open_oc ? "Needs an OC" : `Needs ${plural(s?.open_helpers || 1, "helper")}` } };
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
          cta: { short: "Sign up", long: "Sign up" },
        },
      };
    }),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const moreSlots = Math.max(0, claimable.length - OPEN_SLOTS);
  const moreDuties = Math.max(0, openDuties.length - OPEN_DUTIES);
  const helpLink =
    moreSlots || !moreDuties
      ? { href: "/calendar", label: moreSlots ? `${plural(moreSlots, "more")} on the Calendar →` : "Calendar →" }
      : { href: "/volunteer/duties", label: `${plural(moreDuties, "more duty", "more duties")} →` };

  const openForms = forms.filter((f) => !f.submittedAt);
  // Saved profile details reach every open claim; without them Finance cannot pay.
  const noPayout = payout ? 0 : (claims ?? []).filter((c) => !c.payout_method).length;
  // Paper receipts not handed in, unless their event's step already says so.
  const receipts = (claims ?? []).filter((c) => c.status === "not_submitted" && !(c.event_id && neededIds.has(c.event_id)));

  const liveEvents = needed.filter((a) => a.live);
  const liveDuties = neededDuties.filter((d) => d.live);
  const todoEvents = needed.filter((a) => !a.live);
  const todoDuties = neededDuties.filter((d) => !d.live);
  const todo = todoEvents.length + todoDuties.length + openForms.length + partnerRequests.length + (noPayout ? 1 : 0) + receipts.length + notesWaiting.length;
  const live = liveEvents.length + liveDuties.length;
  // "Pass some sugar on": after a while without a note, or when nothing else is to do. An invitation, so it is not counted.
  const reminder = lastSugar === undefined ? null : sugarReminder(lastSugar, todo, now);
  const isPlanner = isInternalPlanner(viewer.roles);
  const isAdmin = hasRole(viewer.roles, "admin");
  const hasTeam = isEvents || isComms || isFinance || isExec || isPlanner || isAdmin;

  // To do's rows (capped at 3 + "See all" with the appreciation features on).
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
      />
    )),
  ];
  const sugarRow = reminder && <TodoRow key="sugar" testId="home-sugar-reminder" href="/sugar/new" icon={Heart} title="Pass some sugar on" detail={reminder} now={now} />;
  if (sugarRow && todo > 0) todoRows.push(sugarRow);

  return (
    <div className="space-y-6">
      {/* One row (round 2026-12-20): the greeting, then the day and the next event in small type, cut to fit. */}
      <div className="flex items-center gap-x-4">
        <div className="flex min-w-0 flex-1 items-baseline gap-x-3">
          <h1 className="shrink-0 text-2xl font-extrabold tracking-tight text-gray-900">Hi {viewer.name.split(" ")[0]}</h1>
          <p className="flex min-w-0 items-baseline gap-1 whitespace-nowrap text-sm text-gray-600" data-testid="home-next">
            <span className="hidden shrink-0 sm:inline">{format(new TZDate(now, TIME_ZONE), "EEEE, d MMMM")} ·</span>
            {next && nextHref ? (
              <>
                <span className="shrink-0">Next:</span>
                <Link href={nextHref} className="min-w-0 truncate font-semibold text-gray-900 hover:text-esn">
                  {nextTitle}
                </Link>
                <span className="shrink-0">
                  · {formatShortDate(itemTimed(next).starts_at)}, {berlinTime(itemTimed(next).starts_at)}
                </span>
              </>
            ) : (
              <span className="truncate">{mine.length || duties.length ? "Nothing else coming up for you" : "Nothing planned for you yet"}</span>
            )}
          </p>
        </div>
        {/* Sugar in the greeting row (round 2026-12-20; a black pill before): a short quote of the newest note, or what waits for the viewer's OK. */}
        {(newestNote || pending || (appreciation && sugarUnread.unread > 0)) && (
          <Link
            href="/sugar"
            className="hidden min-w-0 max-w-[45%] shrink items-center gap-1.5 text-sm text-gray-600 hover:text-esn md:flex"
            data-testid="sugar-excerpt"
          >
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

      {!everAssigned && <OrientationCard hasPayout={!!payout} />}
      {membership?.newbie && <MembershipCheck m={membership} semester={semester.name} compact />}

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

      {/* The member's own things on the left; the teams' figures and what is coming in MESA on the right (round 2026-12-19: calmer Home). */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6">
          {todo > 0 ? (
            <section aria-labelledby="todo-title" className="overflow-hidden rounded-2xl border border-gray-200 bg-white" data-testid="home-needs-you">
              <div className="px-4 pb-2 pt-4 sm:px-5">
                <SectionHeader id="todo-title" title="To do" count={todo} note="Most urgent first" />
              </div>
              <TodoCap rows={todoRows} />
            </section>
          ) : (
            <section aria-label="To do" className="overflow-hidden rounded-2xl border border-emerald-200 bg-white" data-testid="home-needs-you">
              <p className="flex items-center gap-2 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 sm:px-5">
                <CircleCheck className="h-5 w-5" aria-hidden="true" />
                {live ? "Nothing else waiting for you" : "Nothing waiting for you"}
              </p>
              {sugarRow && <ul className="border-t border-emerald-100">{sugarRow}</ul>}
            </section>
          )}

          {helpWanted.length > 0 && (
            // Headings inside the cards, like To do and Coming up (round 2026-12-20: some sat on the background).
            <section aria-labelledby="help-title" className="overflow-hidden rounded-2xl border border-gray-200 bg-white" data-testid="home-open-slots">
              <div className="px-4 pb-2 pt-4 sm:px-5">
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
            <section aria-labelledby="teams-title" className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white has-[[data-queue]]:block" data-testid="home-teams">
              <div className="px-4 pb-2 pt-4 sm:px-5">
                <SectionHeader id="teams-title" title="Waiting in your teams" />
              </div>
              <div className="divide-y divide-gray-100 border-t border-gray-100">
                {(isEvents || board) && <EventsQueue />}
                {(isComms || board) && <CommsQueue />}
                {(isFinance || board) && <FinanceQueue />}
                {(isPlanner || board) && <InternalQueue />}
                {isExec && <EsnQueue />}
                {isAdmin && <AdminQueue />}
              </div>
            </section>
          )}
          <aside className="min-w-0">
            <ComingUpCard viewerId={viewer.id} now={now} />
          </aside>
        </div>
      </div>
    </div>
  );
}

/** A team's card in the band; `clear` when nothing in it waits (figures at zero are hidden). */
function QueueCard({ title, dot, href, testId, clear, children }: { title: string; dot: string; href: string; testId: string; clear?: boolean; children: React.ReactNode }) {
  // Nothing waiting: the team is left out (round 2026-12-19, a calmer Home); its page has the rest.
  if (clear) return null;
  return (
    <div className="flex flex-col gap-1.5 px-4 py-3 sm:px-5" data-testid={testId} data-queue>
      <div className="flex items-center gap-2.5">
        <span className={cn("h-2.5 w-2.5 rounded-[3px]", dot)} aria-hidden="true" />
        <h3 className="font-bold text-gray-900">{title}</h3>
        <Link href={href} className="ml-auto text-sm font-semibold text-esn hover:underline">
          Open →
        </Link>
      </div>
      {children}
    </div>
  );
}

const FIGURE_TONE = { blue: "text-esn", amber: "text-amber-700", red: "text-red-700" };

function Figure({ label, value, tone, href }: { label: string; value: number; tone?: keyof typeof FIGURE_TONE; href?: string }) {
  if (!value) return null;
  const body = (
    <>
      {label}
      <span className={cn("ml-auto pl-3 font-bold tabular-nums", FIGURE_TONE[tone ?? "blue"])}>{value}</span>
    </>
  );
  const row = "-mx-2 flex items-center rounded-md px-2 py-1 text-sm text-gray-700";
  return href ? (
    <Link href={href} className={cn(row, "hover:bg-gray-50")}>
      {body}
    </Link>
  ) : (
    <p className={row}>{body}</p>
  );
}

async function EventsQueue() {
  const supabase = await createSessionClient();
  const [{ data: cycles }, { data: slots }, days] = await Promise.all([
    supabase.from("planning_cycles").select("id, month, status, form_closes_at, description_deadline").order("month"),
    supabase.rpc("open_slots"),
    loadTimelineDays(supabase),
  ]);
  // Done cycles drop out (review 2026-10-29 A4); only last month to two months ahead are listed, the rest behind "more" (usability review #11).
  const progress = (await cyclesWithProgress(supabase, cycles ?? [])).filter((c) => !c.progress.done);
  const now = nowMs();
  const thisMonth = monthOf(new Date(now).toISOString());
  const near = progress.filter((c) => c.month >= addMonths(thisMonth, -1) && c.month <= addMonths(thisMonth, 2));
  // The month the timeline plans now needs a cycle (round 2026-11-02).
  const upcoming = upcomingCycleMonth(now, days);
  const missing = !(cycles ?? []).some((c) => c.month === upcoming);
  const late = Date.parse(cycleTimeline(upcoming, days).formOpens) < now;
  const short = (slots ?? []).length;
  const lateCycles = near.filter((c) => c.progress.late);
  return (
    <QueueCard title="Events team" dot="bg-esn" href="/team/events" testId="queue-events" clear={!missing && !short && !lateCycles.length}>
      {missing && (
        <Link
          href="/team/events?new=1"
          className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:underline", late ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900")}
        >
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          No cycle for {cycleLabel(upcoming)} yet – plan it
        </Link>
      )}
      {lateCycles.length > 0 && (
        <ul>
          {lateCycles.map((c) => (
            <li key={c.id}>
              <Link href={`/team/events/cycles/${c.id}`} className="-mx-2 block rounded-md px-2 py-1 hover:bg-gray-50">
                <span className={cn("block text-sm font-semibold", c.progress.late ? "text-red-700" : "text-gray-900")}>{cycleLabel(c.month)}</span>
                <span className="block text-[13px] text-gray-600">{c.progress.current ? `${c.progress.steps.find((s) => s.state === "current")!.label}: ${c.progress.action}` : c.progress.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Figure label="Upcoming events short of people" value={short} tone="amber" href="/team/events" />
    </QueueCard>
  );
}

async function CommsQueue() {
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
  const pretix = noPretix ?? [];
  // Only what can still be done: no missed events, Late only while the event is ahead (review 2026-10-29 A6).
  const rows = (data ?? []).filter((r) => !r.missed).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  // Each figure leads to the month of its first event, filtered to that stage (brief 2026-10-29, C).
  const link = (list: typeof rows, show: string) => (list.length ? `/team/comms?month=${monthParam(monthOf(list[0].starts_at))}&show=${show}` : undefined);
  const review = rows.filter((r) => r.status === "submitted");
  const late = rows.filter((r) => r.late);
  const clear = !review.length && !late.length && !pretix.length && !todos;
  return (
    <QueueCard title="Comms" dot="bg-esn-magenta" href={link([...review, ...late].sort((a, b) => a.starts_at.localeCompare(b.starts_at)), "needs") ?? "/team/comms"} testId="queue-comms" clear={clear}>
      <Figure label="Awaiting review" value={review.length} href={link(review, "review")} />
      <Figure label="Late" value={late.length} tone="red" href={link(late, "write")} />
      {/* Approved descriptions go to the Chat space by themselves; then the pretix page (round 2026-11-03). */}
      <Figure label="pretix pages to set up" value={pretix.length} tone="amber" href="/team/comms/pretix" />
      <Figure label="Posts due today" value={todos ?? 0} tone="amber" href="/team/comms/todo" />
    </QueueCard>
  );
}

/**
 * HR and the Vice President (and the executives, who look): the next four
 * weeks' Stammtisch and office hours without an OC or short of helpers, and
 * next month with nothing planned yet.
 */
async function InternalQueue() {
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
  const empty = !planned;
  return (
    <QueueCard title="Internal" dot="bg-esn-accent" href="/team/internal" testId="queue-internal" clear={!noOc && !short && !empty && !rooms}>
      <Figure label="Rooms to book" value={rooms ?? 0} href="/team/internal/rooms" />
      {empty && (
        <Link href={`/team/internal?view=month&month=${monthParam(nextMonth)}`} className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:underline">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          Nothing planned for {cycleLabel(nextMonth)} yet – plan it
        </Link>
      )}
      {(noOc > 0 || short > 0) && <p className="text-[13px] text-gray-600">Stammtisch and office hours in the next 4 weeks</p>}
      <Figure label="Without an OC" value={noOc} tone="red" href="/team/internal/roster?only=open" />
      <Figure label="Short of helpers" value={short} tone="amber" href="/team/internal/roster?only=open" />
    </QueueCard>
  );
}

/** The executive board: events of the last half year still to upload to activities.esn.org (as the ESN Activities page counts them). */
async function EsnQueue() {
  const supabase = await createSessionClient();
  const now = nowMs();
  const { data: happened } = await supabase
    .from("events")
    .select("id")
    .in("status", ["confirmed", "understaffed", "completed"])
    .eq("source", "platform")
    .gte("starts_at", monthStartIso(addMonths(monthOf(new Date(now).toISOString()), -6)))
    .lte("starts_at", new Date(now).toISOString());
  const esn = await loadEsn(supabase, (happened ?? []).map((e) => e.id));
  const states = [...esn.values()].map((x) => x.status.state);
  const ready = states.filter((s) => s === "ready").length;
  const notReady = states.filter((s) => s === "not_ready").length;
  return (
    <QueueCard title="ESN Activities" dot="bg-esn-orange" href="/team/esn-activities" testId="queue-esn" clear={!ready && !notReady}>
      <Figure label="Ready to upload" value={ready} href="/team/esn-activities" />
      <Figure label="Still missing details" value={notReady} tone="amber" href="/team/esn-activities" />
    </QueueCard>
  );
}

/** IT: background jobs that failed (retrying or given up) and role groups without an address. */
async function AdminQueue() {
  const supabase = await createSessionClient();
  const { data: jobs } = await supabase.from("jobs").select("status").in("status", ["failed", "dead"]);
  const dead = (jobs ?? []).filter((j) => j.status === "dead").length;
  const retrying = (jobs ?? []).length - dead;
  const groups = roleGroups();
  const unset = APP_ROLES.filter((r) => !groups[r]).length;
  return (
    <QueueCard title="Admin" dot="bg-gray-500" href="/admin" testId="queue-admin" clear={!dead && !retrying && !unset}>
      <Figure label="Jobs that gave up" value={dead} tone="red" href="/admin" />
      <Figure label="Jobs retrying" value={retrying} tone="amber" href="/admin" />
      <Figure label="Role groups not configured" value={unset} tone="amber" href="/admin" />
    </QueueCard>
  );
}

async function FinanceQueue() {
  const supabase = await createSessionClient();
  const [{ data: claims }, { data: batches }, { count: budgets }] = await Promise.all([
    supabase.from("reimbursements").select("status, batch_id").in("status", ["not_submitted", "beleg_received", "checked"]),
    supabase.from("payout_batches").select("id").eq("status", "open"),
    // Event budgets to approve (round 2026-12-19).
    supabase.from("event_budgets").select("event_id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  const open = new Set((batches ?? []).map((b) => b.id));
  const toPay = new Set((claims ?? []).filter((c) => c.status === "checked" && c.batch_id && open.has(c.batch_id)).map((c) => c.batch_id));
  const receive = (claims ?? []).filter((c) => c.status === "not_submitted").length;
  const check = (claims ?? []).filter((c) => c.status === "beleg_received").length;
  return (
    <QueueCard title="Finance" dot="bg-esn-green" href="/team/finance" testId="queue-finance" clear={!receive && !check && !toPay.size && !budgets}>
      <Figure label="Budgets to review" value={budgets ?? 0} href="/team/finance/budgets" />
      <Figure label="Paper receipts to receive" value={receive} tone="amber" />
      <Figure label="Claims to check" value={check} />
      <Figure label="Batches to pay" value={toPay.size} />
    </QueueCard>
  );
}

/** A note's words on one line for the greeting row; a drawing without words says so. */
function noteExcerpt(n: SugarNote): string {
  const text = n.body.replace(/\s+/g, " ").trim();
  return text || (n.drawing_svg ? "a drawing" : "…");
}
