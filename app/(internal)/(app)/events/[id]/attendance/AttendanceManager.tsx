"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/components/Link";
import { supabase } from "@/lib/supabase/client";
import { useParticipants } from "@/hooks/useParticipants";
import QRCodeDisplay from "@/components/attendance/QRCodeDisplay";
import AttendanceTable from "@/components/attendance/AttendanceTable";
import EventSummary from "@/components/attendance/EventSummary";
import { eventOver, listState, signinsOpenAt } from "@/lib/attendance/window";
import { formatDateTime } from "@/lib/dates";
import { BarChart3, CalendarClock, CheckCircle2, Lock, PenLine, QrCode, Radio, Smartphone, Users } from "lucide-react";
import { Alert, Button, Input, buttonVariants } from "@/components/ui";
import { RiskNotice } from "@/components/attendance/RiskNotice";
import { Panel } from "@/components/Panel";
import { cn } from "@/lib/utils";
import { useAction } from "@/components/ActionButton";
import { signOffList } from "@/app/actions/attendance";
import type { Event, EventStats } from "@/types/attendance";
import { plural } from "@/lib/plural";

// MESAttendance's event page, inside the event: the list's state, sign-off,
// summary for Finance, QR code and kiosk, and the live names.
export function AttendanceManager({
  event,
  canSignOff,
  canOrganise,
  ocEmail,
  isExecutive,
  canEditDescription,
  attendanceUrl,
}: {
  event: Event;
  canSignOff: boolean;
  canOrganise: boolean;
  ocEmail: string | null;
  isExecutive: boolean;
  /** Writes the description, where the risk notice is (2026-12-25). */
  canEditDescription: boolean;
  /** The public sign-in form's absolute address, from the server (usability review #24: no hydration mismatch). */
  attendanceUrl: string;
}) {
  const { participants, loading: loadingParticipants, error: participantsError, live } = useParticipants(event.id);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [signingOff, setSigningOff] = useState(false);
  const [headcount, setHeadcount] = useState("");
  const [, setTick] = useState(0);
  const { run, pending, error, setError, confirm } = useAction();

  const fetchStats = useCallback(async () => {
    const { data } = await supabase.rpc("event_summary", { event: event.id });
    setStats((data as EventStats | null) ?? null);
  }, [event.id]);

  // Re-render every minute, so the page follows the sign-in window.
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  // The counts follow the live list and the sign-off.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetches, then sets
    fetchStats();
  }, [fetchStats, participants.length, event.signed_off_at]);

  const state = listState(event);
  const canSeeNames = state !== "closed" || isExecutive;
  const locked = (stats?.signins ?? 0) > 0;
  // The sign-off (2026-12-25, it was easy to miss): once sign-ins are closed or the event is over, a card right
  // under the state with the headcount and the button. Before that only "Sign off now" beside the state.
  const canFinish = canSignOff && !event.signed_off_at;
  const finishDue = canFinish && (state === "closed" || (state === "open" && eventOver(event.event_date, event.ends_at)));
  const finishCard = finishDue || (canFinish && state === "open" && signingOff);

  // Closing the list cannot be undone: the dialog says how many signed in (usability review #6).
  const signOffForm = (
    <form
      id="sign-off"
      data-testid="finish-card"
      aria-label="Sign the list off"
      className="scroll-mt-4 space-y-4 rounded-2xl border-2 border-esn/40 bg-esn/5 p-4 shadow-sm sm:p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const counted = Number(headcount);
        if (headcount.trim() === "" || !Number.isInteger(counted) || counted < 0 || counted > 10000) {
          setError("Please enter how many people you counted.");
          return;
        }
        const signins = stats?.signins ?? participants.length;
        const ok = await confirm({
          title: `Close the list with ${plural(signins, "sign-in")}?`,
          body: `You counted ${counted}. Participants can't sign in afterwards, and only executives see the names from then on.`,
          confirmLabel: "Sign off & close",
          danger: state === "open",
        });
        if (ok) run(signOffList, { event_id: event.id, headcount: counted }, () => setSigningOff(false), "Attendance list signed off.");
      }}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-esn text-white" aria-hidden="true">
          <PenLine className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-gray-900">{state === "closed" || finishDue ? "Sign the list off" : "Sign off before the event is over?"}</h2>
          <p className="text-sm text-gray-600">
            {state === "open" ? "Nobody can sign in afterwards, and only executives see the names from then on." : "Finance needs the headcount. Only executives see the names from then on."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">How many people did you count at the event?</span>
          <Input type="number" inputMode="numeric" min={0} max={10000} value={headcount} onChange={(e) => setHeadcount(e.target.value)} className="w-32 bg-white" />
        </label>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          <Button disabled={pending} className="max-sm:w-full">
            {pending ? "Signing off…" : state === "open" ? "Sign off & close sign-ins" : "Sign the list off"}
          </Button>
          {!finishDue && (
            <Button type="button" variant="outline" className="max-sm:w-full" onClick={() => setSigningOff(false)}>
              Cancel
            </Button>
          )}
        </div>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </form>
  );

  const opensAt = formatDateTime(signinsOpenAt(event.event_date).toISOString());
  const signedOff = !!event.signed_off_at;
  const hero = signedOff
    ? { icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600", title: "Attendance list signed off", text: `on ${formatDateTime(event.signed_off_at!)} by ${event.signed_off_by} · ${event.headcount} counted` }
    : state === "upcoming"
      ? { icon: CalendarClock, tone: "bg-esn/5 text-esn", title: `Sign-ins open ${opensAt}`, text: "Participants scan the QR code at the event. You sign the list off afterwards." }
      : state === "open"
        ? { icon: Radio, tone: "bg-emerald-50 text-emerald-600", title: "Participants can sign in now", text: `Show the QR code at the start. ${canFinish ? "Sign the list off once the event is over – otherwise it" : "It"} closes 24 hours after the start.` }
        : {
            icon: Lock,
            tone: "bg-amber-50 text-amber-700",
            title: "Sign-ins are closed",
            text: canSignOff ? "Enter how many people you counted and sign the list off below." : `Only the OC${ocEmail ? ` (${ocEmail})` : ""} can sign this list off.`,
          };
  const HeroIcon = hero.icon;
  // No QR code once sign-ins are closed (overhaul 2026-12-20: the state above says so already).
  const qr = canOrganise && state !== "closed";
  // Names nobody here may see: one line in the summary instead of an empty panel.
  const names = canSeeNames && (canOrganise || isExecutive);
  // Before sign-ins open the counts and names are empty: not shown (overhaul 2026-12-20).
  const lists = state !== "upcoming" || participants.length > 0;

  return (
    // Overhaul 2026-12-20: where the list stands at the top left, the QR code beside it, the counts and
    // names below it. On phones: state, QR code, names. No step track – it repeated the times above.
    <div className={cn("grid items-start gap-5", qr && "lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]")}>
      {/* Where the list stands, and under it the sign-off once it is due (also on phones: before the QR code). */}
      <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
      <section id={finishCard ? undefined : "sign-off"} aria-label="Attendance list" className="scroll-mt-4 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start gap-4 p-4 sm:p-5">
          <span className={cn("relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", hero.tone)} aria-hidden="true">
            <HeroIcon className="h-6 w-6" />
            {state === "open" && !signedOff && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500 ring-2 ring-white" />}
          </span>
          <div className="min-w-0 flex-1">
            <span
              data-testid="list-state"
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                signedOff ? "bg-emerald-50 text-emerald-800" : state === "open" ? "bg-emerald-700 text-white" : state === "upcoming" ? "bg-esn/10 text-esn" : "border border-amber-200 bg-amber-50 text-amber-800"
              )}
            >
              {signedOff ? "✓ Signed off" : state === "open" ? "Open for sign-ins" : state === "upcoming" ? "Not open yet" : "Closed – awaiting sign-off"}
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-gray-900">{hero.title}</h2>
            <p className="text-sm text-gray-600">{hero.text}</p>
          </div>
          {canFinish && state === "open" && !finishCard && (
            <Button size="sm" variant="outline" className="max-sm:w-full" onClick={() => setSigningOff(true)}>
              Sign off now
            </Button>
          )}
        </div>
        {event.risk_notice && (
          <div className="space-y-1.5 border-t border-gray-100 px-4 py-3 sm:px-5">
            <RiskNotice text={event.risk_notice} />
            <p className="text-xs text-gray-500">
              Participants agree to it when they sign in.
              {canEditDescription && !locked && !signedOff && (
                <>
                  {" "}
                  <Link href={`/events/${event.id}/description?stage=extras`} className="font-medium text-esn hover:underline">
                    Change it in the description
                  </Link>
                </>
              )}
            </p>
          </div>
        )}
      </section>
      {finishCard && signOffForm}
      </div>

      {/* On phones the QR code comes right after the state, before the names. */}
        {qr && (
          <div className="space-y-5 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <Panel title="Attendance QR code" icon={QrCode}>
              <div className="flex flex-col items-center">
                <QRCodeDisplay url={attendanceUrl} title={event.title} />
                {state === "open" && (
                  <div className="mt-4 w-full border-t border-gray-100 pt-4 text-center">
                    <Link href={`/kiosk/${event.id}`} className={cn(buttonVariants(), "w-full")}>
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                      Sign in on this device
                    </Link>
                    <p className="mt-2 text-xs text-gray-500">For participants without a phone or internet: opens the form on your device and clears it after each person.</p>
                  </div>
                )}
              </div>
            </Panel>
          </div>
        )}
      {lists && (
        <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-2">
          <Panel
            title="Summary"
            icon={BarChart3}
            description={names ? "Finance sees these counts, not the names." : state === "closed" ? "Finance sees these counts. Only executives see the names now." : "Finance sees these counts. Only the OC and helpers see the names."}
          >
            <EventSummary event={event} stats={stats} />
          </Panel>

          {names && (
          <Panel
            title="Participants"
            icon={Users}
            count={stats?.signins ?? participants.length}
            countTone="blue"
            aside={isExecutive && state === "closed" ? <span className="text-xs text-gray-500">Visible to you as an executive</span> : state === "open" && live ? <LiveDot /> : undefined}
          >
            {loadingParticipants ? (
              <p className="text-sm text-gray-500">Loading participants…</p>
            ) : (
              <>
                {participantsError && (
                  <Alert tone="error" className="mb-3">
                    {participantsError}
                  </Alert>
                )}
                {!live && state === "open" && !participantsError && <p className="mb-2 text-xs text-gray-500">No live connection – the list updates every 15 seconds.</p>}
                <AttendanceTable participants={participants} />
              </>
            )}
          </Panel>
          )}
        </div>
      )}

    </div>
  );
}

/** The list follows sign-ins as they happen. */
function LiveDot() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
      Live
    </span>
  );
}
