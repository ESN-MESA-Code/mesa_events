import { folderUsable } from "@/lib/driveProblems";
import type { Metadata } from "next";
import Link from "@/components/Link";
import { loadEventForPage } from "@/lib/events";
import { formatCents, formatShortDate, berlinDate, daysSpanned, nowMs } from "@/lib/dates";
import { kindsFor, receiptsStatus, type ClaimStatus, type ExpenseKind, type Rule, maskEmail, maskIban } from "@/lib/reimbursement";
import { ClaimItem } from "@/components/ClaimItem";
import { Badge, Card, EmptyState, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Callout } from "@/components/EventKit";
import { ActionButton } from "@/components/ActionButton";
import { withdrawReceipt } from "@/app/actions/handin";
import { PhotoFolder, PreapprovalForm, ReceiptForm } from "./HandInClient";
import { Fold } from "@/components/Fold";
import { HandInSteps, StepPanel, type StepState, type StepTab } from "./HandInSteps";
import { photosIn } from "@/lib/photos";
import { plural } from "@/lib/plural";
import { EventReportForm } from "./EventReport";
import { AttendanceReport } from "../AttendanceReport";
import type { AttendanceOutcome } from "@/lib/reliability";
import { coerceFields } from "@/lib/description/template";
import { EsnUpload } from "@/components/EsnUpload";
import { loadEsn } from "@/lib/esn/load";
import { ESN_STATUS_LABEL, type EventReport } from "@/lib/esn/formData";
import { hasRole, isBoard, isInternalPlanner } from "@/lib/roles";
import { loadFeedbackSummary } from "@/lib/feedback/load";
import { VERDICTS } from "@/lib/playbook";
import { ArrowRight, Banknote, Plus, CalendarClock, Camera, ClipboardList, ExternalLink, Globe2, NotebookPen, Receipt, UserX } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const metadata: Metadata = { title: "Hand-in" };


// After the event: photos (in the event's Drive folder), the attendance
// list closed, the event report (for ESN Activities), every receipt
// registered and the paper Beleg handed to Finance. Comms, Events and
// executives also see the event's ESN Activities status here. One column of
// folding steps (round 2026-11-03 (2)) instead of a status card above two
// columns of open forms; next to it how far along it is and what to know
// (redesign 2026-11-08).
export default async function HandInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, supabase, viewer, isStaff, isTeam, isOc, isEvents, myAssignment } = await loadEventForPage(id);
  if (!isStaff && !isTeam) {
    return (
      <Card>
        <EmptyState>The hand-in is for the event&apos;s OC and helpers.</EmptyState>
      </Card>
    );
  }

  // An internal event (members only, round 2026-12-21) is not an ESN activity: no ESN Activities step.
  const seesEsn = event.audience !== "members" && (hasRole(viewer.roles, "comms") || isEvents || hasRole(viewer.roles, "executive"));
  const [{ data: list }, { data: photos }, { data: claims }, { data: summary }, { data: policyId }, { data: preapprovals }, { data: pots }, { data: report }, { data: prefill }, esn] = await Promise.all([
    supabase.from("attendance_lists").select("signed_off_at, headcount").eq("event_id", id).maybeSingle(),
    supabase
      .from("event_photo_folders")
      .select("folder_url, folder_path, photo_count, counted_at, count_error, drive_problem, marked_uploaded_at, marked_uploaded_by, no_photos_at, no_photos_by, no_photos_reason")
      .eq("event_id", id)
      .maybeSingle(),
    supabase
      .from("reimbursements")
      .select("id, status, suggested_cents, approved_cents, flags, payout_method, rejected_reason, checked_at, paid_at, receipts(expense_kind, vendor, amount_cents, purchased_on, beleg_received_at)")
      .eq("event_id", id)
      .eq("claimant_id", viewer.id)
      .order("created_at"),
    supabase.rpc("event_claims_summary", { event: id }),
    supabase.rpc("policy_for", { day: berlinDate(event.starts_at) }),
    supabase.from("preapprovals").select("id, description, estimated_cents, status, note").eq("event_id", id).eq("requester_id", viewer.id),
    // What the approved budget sets aside for the team's claims (round 2026-12-21; replaces trip budgets).
    supabase.rpc("event_budget_pots", { event: id }),
    supabase.from("event_reports").select("*").eq("event_id", id).maybeSingle(),
    supabase.rpc("event_report_prefill", { event: id }),
    seesEsn ? loadEsn(supabase, [id]).then((m) => m.get(id) ?? null) : Promise.resolve(null),
  ]);
  const { data: myPayout } = await supabase.from("profile_payout_details").select("iban, paypal_email").eq("profile_id", viewer.id).maybeSingle();
  const payoutLabel = myPayout ? (myPayout.iban ? `bank account ${maskIban(myPayout.iban)}` : `PayPal ${maskEmail(myPayout.paypal_email ?? "")}`) : null;
  const pre = (prefill ?? [])[0];
  // "Who was missing?" (optional, the OC's or the Events team's, after the start): the team and what was reported.
  const mayReportMissing = (isOc || isEvents) && Date.parse(event.starts_at) <= nowMs() && !["cancelled", "dropped", "draft"].includes(event.status);
  const [{ data: teamRows }, { data: missing }] = mayReportMissing
    ? await Promise.all([
        supabase.from("assignments").select("id, role, profile_id, profiles(full_name)").eq("event_id", id).eq("status", "active"),
        supabase.from("attendance_reports").select("assignment_id, outcome, note").eq("event_id", id),
      ])
    : [{ data: [] }, { data: [] }];
  const team = (teamRows ?? []).filter((a) => a.profile_id !== viewer.id);
  const missingReports = missing ?? [];
  const reportOf = new Map(missingReports.map((r) => [r.assignment_id, { outcome: r.outcome as AttendanceOutcome, note: r.note }]));
  // The goal written in the description's ESN Activities stage, shown with "reached" (round 2026-12-20).
  const { data: desc } = await supabase.from("descriptions").select("fields, approved_fields").eq("event_id", id).maybeSingle();
  const reportGoal = coerceFields(desc?.approved_fields ?? desc?.fields).esnGoal;
  // The OC or the Events team; HR and the Board on their internal events (round 2026-12-21).
  const canReport = isOc || isEvents || (event.audience === "members" && isInternalPlanner(viewer.roles));
  // Members only, but the album is open to others: its address only for who can undo that (the database says who).
  const { data: fixUrl } = photos?.drive_problem === "guests" ? await supabase.rpc("held_photo_folder", { event: id }) : { data: null };
  const isAdmin = hasRole(viewer.roles, "admin");
  const { data: candidateUrl } = isAdmin && photos?.drive_problem ? await supabase.rpc("folder_candidate", { event: id, folder_kind: "photos" }) : { data: null };
  const { data: rules } = policyId ? await supabase.from("reimbursement_rules").select("*").eq("policy_id", policyId as string) : { data: [] };
  const eventType = event.type as Exclude<Rule["event_type"], "any">;
  const kinds = kindsFor((rules ?? []) as Rule[], eventType);
  const s = (summary ?? {}) as { receipts?: number; belege_missing?: number };
  const started = Date.parse(event.starts_at) <= nowMs();
  // What participants said could be better, to add to the debrief: only for the OC and the Board (as on the Feedback tab).
  const comments = started && (isOc || isBoard(viewer.roles)) ? ((await loadFeedbackSummary(supabase, id))?.comments ?? []).map((c) => c.text) : [];
  // Receipts and photos from the day of the event on (Berlin).
  const handInOpen = berlinDate(new Date(nowMs()).toISOString()) >= berlinDate(event.starts_at);
  // The steps after the event, each one row that unfolds where it is done
  // (round 2026-11-03 (2)): done ones stay folded, the viewer's first open
  // one starts unfolded. Attendance and the report are the OC's – a helper
  // sees them as such, not as their own to-dos.
  const ocOnly = myAssignment?.role === "helper" && !isEvents;
  const stateOf = (done: boolean, own = true): StepState => (done ? "done" : !started ? "later" : own ? "todo" : "others");
  const myClaims = claims ?? [];
  const photosDone = photosIn(photos);
  const states = {
    attendance: stateOf(!!list?.signed_off_at, !ocOnly),
    photos: stateOf(photosDone),
    report: stateOf(!!report, !ocOnly),
    receipts: stateOf(!!s.receipts && !s.belege_missing, !!myAssignment),
    esn: esn ? (esn.status.state === "uploaded" ? "done" : esn.status.state === "ready" && hasRole(viewer.roles, "executive") ? "todo" : "later") : "later",
  } satisfies Record<string, StepState>;
  // One bar of steps (round 2026-12-20): the first of the viewer's open steps is shown first.
  const tabs: StepTab[] = [
    { id: "attendance", short: "Attendance", icon: <ClipboardList />, state: states.attendance },
    { id: "photos", short: "Photos", icon: <Camera />, state: states.photos },
    ...(mayReportMissing && team.length > 0 ? [{ id: "attendance-report", short: "Who was missing", icon: <UserX />, state: (missingReports.length ? "done" : "optional") as StepState }] : []),
    { id: "receipts", short: "Receipts", icon: <Receipt />, state: states.receipts },
    { id: "event-report", short: "Report & debrief", icon: <NotebookPen />, state: states.report },
    ...(esn ? [{ id: "esn-activities", short: "ESN Activities", icon: <Globe2 />, state: states.esn }] : []),
  ];
  const initialStep = (handInOpen && tabs.find((t) => t.state === "todo" && (t.id !== "receipts" || !!myAssignment))?.id) || tabs.find((t) => t.state !== "done")?.id || "attendance";

  return (
    <div className="space-y-4">
      <div className="min-w-0 space-y-4">
      {!handInOpen && (
        <Callout tone="info" icon={CalendarClock} title={`Hand-in opens on ${formatShortDate(event.starts_at)}`} data-testid="receipts-later">
          Hand-in opens on the day of the event ({formatShortDate(event.starts_at)}). Keep every paper receipt until then.
        </Callout>
      )}
      <HandInSteps steps={tabs} initial={initialStep}>
          <Step
            id="attendance"
            icon={ClipboardList}
            title="Attendance list"
            state={states.attendance}
            detail={list?.signed_off_at ? `Signed off (${list.headcount} counted)` : started ? "Not signed off yet" : "On the day"}
            link={{ href: `/events/${id}/attendance`, label: list?.signed_off_at ? "Open" : states.attendance === "todo" ? "Sign off →" : "Open" }}
          />

          <Step
            id="photos"
            icon={Camera}
            title="Photos in Drive"
            state={states.photos}
            detail={photos?.photo_count ? plural(photos.photo_count, "file") : photos?.no_photos_at ? "No photos taken" : photos?.marked_uploaded_at ? "Ticked by hand" : started ? "None yet" : "After the event"}
            extra={
              photos?.folder_url && folderUsable(photos.drive_problem) && (
                <a href={photos.folder_url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-esn")}>
                  Open folder
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )
            }
          >
            {handInOpen || (isAdmin && photos?.drive_problem) ? (
              <>
                <PhotoFolder eventId={id} folder={photos ? { ...photos, candidate_url: candidateUrl ?? null } : null} fixUrl={fixUrl ?? null} isAdmin={isAdmin} canRepair={["confirmed", "understaffed", "completed"].includes(event.status) && (isAdmin || (started && isStaff))} canTick={isOc || isEvents} canCheck={isStaff || isTeam} canDeclare={started && (isStaff || isEvents)} />
                {photos?.drive_problem !== "guests" && (
                  <ul className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
                    <Tip icon={Camera}>Photos go into the event&apos;s own Drive folder – the app counts them by itself.</Tip>
                  </ul>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-500">The event&apos;s photo folder in Drive opens on the day of the event.</p>
            )}
          </Step>

          {/* Optional, the OC's (round 2026-12-20; on the overview before): only who was not there is marked. */}
          {mayReportMissing && team.length > 0 && (
            <Step
              id="attendance-report"
              testId="missing-status"
              icon={UserX}
              title="Who was missing?"
              state={missingReports.length ? "done" : "optional"}
              detail={missingReports.length ? `${plural(missingReports.length, "person")} reported missing` : "Only if someone of the team wasn't there"}
            >
              <AttendanceReport
                eventId={id}
                members={team
                  .filter((a) => a.profile_id !== viewer.id)
                  .sort((a, b) => (a.role === b.role ? 0 : a.role === "oc" ? -1 : 1))
                  .map((a) => ({
                    assignmentId: a.id,
                    name: (a.profiles as { full_name: string } | null)?.full_name ?? "?",
                    role: a.role as "oc" | "helper",
                    report: reportOf.get(a.id) ?? null,
                  }))}
              />
            </Step>
          )}

          <Step
            id="receipts"
            testId="receipts-status"
            icon={Receipt}
            title="Receipts and paper receipts"
            state={states.receipts}
            detail={receiptsStatus({
              mine: myClaims.length,
              myMissing: myClaims.filter((c) => c.status === "not_submitted").length,
              all: s.receipts ?? 0,
              allMissing: s.belege_missing ?? 0,
              onTeam: !!myAssignment,
            })}
          >
            {myAssignment && (
              <>
                {myClaims.length > 0 && (
                  <ul id="your-receipts" className="scroll-mt-4 divide-y divide-gray-100 text-sm [&>li]:py-3 [&>li:first-child]:pt-0" data-testid="my-claims">
                    {myClaims.map((c) => {
                      const r = c.receipts as { expense_kind: ExpenseKind; vendor: string; amount_cents: number; purchased_on: string; beleg_received_at: string | null } | null;
                      return (
                        <li key={c.id}>
                          <ClaimItem
                            claim={{
                              id: c.id,
                              status: c.status as ClaimStatus,
                              kind: r?.expense_kind ?? null,
                              vendor: r?.vendor ?? "",
                              purchasedOn: r?.purchased_on ?? null,
                              receiptCents: r?.amount_cents ?? null,
                              suggestedCents: c.suggested_cents,
                              approvedCents: c.approved_cents,
                              flags: c.flags,
                              belegReceivedAt: r?.beleg_received_at ?? null,
                              checkedAt: c.checked_at,
                              paidAt: c.paid_at,
                              rejectedReason: c.rejected_reason,
                            }}
                          >
                            {/* The card's status line says where it stands; no badge or note repeating it (review 2026-10-29 B5). */}
                            {((!c.payout_method && !myPayout) || c.status === "not_submitted") && (
                              <div className="flex flex-wrap items-center gap-3 text-xs">
                                {/* Saved details reach every claim; only without them is there anything to add – once, on Expenses. */}
                                {!c.payout_method && !myPayout && (
                                  <Link href="/me/reimbursements#payout" className="text-amber-800 underline">
                                    ⚠️ Add your IBAN or PayPal
                                  </Link>
                                )}
                                {c.status === "not_submitted" && (
                                  <ActionButton action={withdrawReceipt} input={{ claim_id: c.id }} variant="ghost" confirm="Withdraw this receipt?">
                                    Withdraw
                                  </ActionButton>
                                )}
                              </div>
                            )}
                          </ClaimItem>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {handInOpen && (
                  <Fold id="register-receipt" defaultOpen={!myClaims.length} className="group/form scroll-mt-4 overflow-hidden rounded-xl border border-gray-200 shadow-sm">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-esn transition-colors hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-esn/[0.07] transition-transform group-open/form:rotate-45" aria-hidden="true">
                        <Plus className="h-4 w-4" />
                      </span>
                      Register a receipt
                    </summary>
                    <div className="border-t border-gray-100 p-4">
                      {kinds.length ? (
                        <ReceiptForm
                          eventId={id}
                          role={myAssignment.role as "oc" | "helper"}
                          eventType={eventType}
                          rules={(rules ?? []) as Rule[]}
                          kinds={kinds}
                          tripDays={daysSpanned(event.starts_at, event.ends_at)}
                          pots={Object.fromEntries((pots ?? []).map((p) => [p.kind, p.left_cents]))}
                          preapprovals={(preapprovals ?? []).filter((p) => p.status === "approved").map((p) => ({ id: p.id, label: `${p.description} (${formatCents(p.estimated_cents)})` }))}
                          defaultDate={berlinDate(event.starts_at)}
                          profilePayout={payoutLabel}
                        />
                      ) : (
                        <EmptyState>No reimbursement rules apply to this event.</EmptyState>
                      )}
                    </div>
                  </Fold>
                )}
                {event.type === "weekend_trip" && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-esn">Attractions or museums the budget does not cover? Ask Finance first</summary>
                    <div className="mt-2 space-y-3">
                      <p className="text-gray-600">Attractions and museums on weekend trips are reimbursed when the approved budget has a line for them, or with Finance&apos;s approval before you buy.</p>
                      <PreapprovalForm eventId={id} />
                      <ul className="space-y-1">
                        {(preapprovals ?? []).map((p) => (
                          <li key={p.id}>
                            {p.description} ({formatCents(p.estimated_cents)}) –{" "}
                            <Badge tone={p.status === "approved" ? "green" : p.status === "rejected" ? "red" : "gray"}>{p.status}</Badge>
                            {p.note && <span className="text-xs text-gray-500"> {p.note}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                )}
              </>
            )}
            <ul className="space-y-2 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
              <Tip icon={Receipt}>
                Every expense needs its paper receipt (<strong className="font-semibold text-gray-800">Beleg</strong>) handed to Finance – without it nothing is paid.
              </Tip>
              <Tip icon={Banknote}>
                Once Finance has your paper receipt and approves, they transfer the money to the IBAN or PayPal saved under{" "}
                <Link href="/me/reimbursements" className="font-semibold text-esn hover:underline">
                  Expenses
                </Link>
                .
              </Tip>
            </ul>
          </Step>

          {/* The report for ESN Activities and the debrief for the next team: one form, the last step (2026-12-21; the debrief was on the Playbook). */}
          <Step id="event-report" testId="report-status" icon={NotebookPen} title="Report & debrief" state={states.report} detail={report ? "Written" : ocOnly ? "The OC writes it" : started ? "Not written yet" : "After the event"}>
            <p className="text-sm text-gray-600">One per event, by the OC: how it went for ESN Activities, and what the next team should know.</p>
            {!started ? (
              <p className="text-sm text-gray-500">The report is written after the event has started.</p>
            ) : canReport && ["confirmed", "understaffed", "completed"].includes(event.status) ? (
              <EventReportForm
                eventId={id}
                report={(report as EventReport | null) ?? null}
                signedOff={pre?.headcount != null}
                goal={reportGoal}
                comments={comments}
                helpersNeeded={event.helpers_needed}
              />
            ) : report ? (
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm" data-testid="event-report">
                <dt className="text-gray-500">International</dt>
                <dd>{report.intl_participants}</dd>
                <dt className="text-gray-500">Local</dt>
                <dd>{report.local_participants}</dd>
                <dt className="text-gray-500">Organizers</dt>
                <dd>{report.organizers}</dd>
                <dt className="text-gray-500">Goals reached</dt>
                <dd>{report.goals_reached ? "Yes" : "No"}</dd>
                <dt className="text-gray-500">Went well</dt>
                <dd className="break-words">{report.went_well}</dd>
                {report.could_be_better && (
                  <>
                    <dt className="text-gray-500">Could be better</dt>
                    <dd className="whitespace-pre-line break-words">{report.could_be_better}</dd>
                  </>
                )}
                {report.verdict && (
                  <>
                    <dt className="text-gray-500">Run it again?</dt>
                    <dd>{VERDICTS.find((v) => v.value === report.verdict)?.label}</dd>
                  </>
                )}
                {report.recommendations && (
                  <>
                    <dt className="text-gray-500">Next time</dt>
                    <dd className="whitespace-pre-line break-words">{report.recommendations}</dd>
                  </>
                )}
              </dl>
            ) : (
              <EmptyState>The OC has not written the report yet.</EmptyState>
            )}
          </Step>

          {esn && (
            <Step id="esn-activities" icon={Globe2} title="ESN Activities" state={states.esn} detail={ESN_STATUS_LABEL[esn.status.state]}>
              <EsnUpload eventId={id} status={esn.status} canSet={hasRole(viewer.roles, "executive")} />
            </Step>
          )}
      </HandInSteps>
      </div>

    </div>
  );
}

function Tip({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-esn" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}




/**
 * One step of the hand-in, shown when it is chosen in the bar (round 2026-12-20;
 * folding rows before): what it is and where it stands – the bar shows done or
 * to do – then where it is done, or a link to its tab.
 */
function Step({
  id,
  testId,
  icon: Icon,
  title,
  state,
  detail,
  extra,
  link,
  children,
}: {
  id: string;
  testId?: string;
  icon: LucideIcon;
  title: string;
  state: StepState;
  detail: React.ReactNode;
  extra?: React.ReactNode;
  link?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <StepPanel id={id} testId={testId} state={state}>
      {/* The step's title row: what it is, where it stands, and its action as a button (filled while it is the viewer's to do). */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-5 sm:px-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-esn/[0.06] text-esn" aria-hidden="true">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-gray-900">{title}</span>
          <span className="block text-sm text-gray-500">{detail}</span>
        </span>
        {extra}
        {link && (
          <Link href={link.href} className={cn(buttonVariants({ variant: state === "todo" ? "default" : "outline", size: "sm" }), "shrink-0")}>
            {link.label.replace(/ →$/, "")}
            {state === "todo" && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </Link>
        )}
      </div>
      {children ? <div className="space-y-4 px-5 pb-6 pt-5 sm:px-6">{children}</div> : <div className="pb-5" />}
    </StepPanel>
  );
}
