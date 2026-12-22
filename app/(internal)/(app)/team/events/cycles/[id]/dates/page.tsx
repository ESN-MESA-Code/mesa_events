import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CalendarClock } from "lucide-react";
import { requirePageRole } from "@/lib/access";
import { createSessionClient } from "@/lib/supabase/session";
import { cycleLabel, formatDateTime, isoToBerlinInput, monthLabel } from "@/lib/dates";
import { cycleTimeline, usualTimeline } from "@/lib/timeline";
import { loadTimelineDays } from "@/lib/timelineLoad";
import { hasRole } from "@/lib/roles";
import { Alert, Badge } from "@/components/ui";
import { Panel } from "@/components/Panel";
import { DatesForm, type DateRow } from "./DatesForm";

export const metadata: Metadata = { title: "Dates" };

// The month's own dates, the first step of planning it (2026-12-22): ideas
// due, the volunteer form's opening and closing, descriptions due – the usual
// days (Admin → Settings) unless this month needs others. Changeable while the
// month is planning; then the form's closing and the description deadline are
// changed on their own tabs.
export default async function DatesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const viewer = await requirePageRole(["events"], { boardMayRead: true, hide: true });
  const supabase = await createSessionClient();
  const [{ data: cycle }, days] = await Promise.all([
    supabase.from("planning_cycles").select("id, month, status, dates_set_at, dates_set_by, form_closes_at, description_deadline").eq("id", id).maybeSingle(),
    loadTimelineDays(supabase),
  ]);
  if (!cycle) notFound();
  const own = cycleTimeline(cycle.month, days);
  const usual = usualTimeline(cycle.month, days);
  const planning = cycle.status === "planning";
  const canEdit = hasRole(viewer.roles, "events") && planning;
  const row = (key: DateRow["key"], label: string, hint: string, at: string, usualAt: string): DateRow => ({
    key,
    label,
    hint,
    value: isoToBerlinInput(at),
    usual: isoToBerlinInput(usualAt),
    usualLabel: formatDateTime(usualAt),
  });
  const rows: DateRow[] = [
    row("ideas_due", "Ideas due", "Members propose ideas for the month until then.", own.ideasDue, usual.ideasDue),
    row("form_opens", "Volunteer form opens", "It opens by itself with the events on the schedule (or open it earlier).", own.formOpens, usual.formOpens),
    row("form_closes", "Volunteer form closes", "Then the allocation runs and the roster is confirmed.", own.formCloses, usual.formCloses),
    row("descriptions_due", "Descriptions due", "The OCs are reminded the day before.", own.descriptionsDue, usual.descriptionsDue),
  ];
  const confirmed = !!cycle.dates_set_at && cycle.dates_set_by !== "migration";

  return (
    <div className="space-y-6">
      <Panel
        title={`Dates for ${monthLabel(cycle.month)}`}
        icon={CalendarClock}
        description={`When ${cycleLabel(cycle.month)} is planned. Prefilled with the usual days – change what this month needs, then confirm.`}
        aside={
          <Badge tone={cycle.dates_set_at ? "green" : "amber"} data-testid="dates-state">
            {cycle.dates_set_at ? "Confirmed" : "To confirm"}
          </Badge>
        }
      >
        <div className="space-y-4">
          {!planning && (
            <Alert tone="info">
              The volunteer form has opened, so these dates are fixed. Change the form&apos;s closing on the Volunteer form tab and the description deadline on the
              Descriptions tab.
            </Alert>
          )}
          <DatesForm cycleId={cycle.id} month={monthLabel(cycle.month)} rows={rows} confirmed={!!cycle.dates_set_at} canEdit={canEdit} />
          {confirmed && (
            <p className="text-xs text-gray-500">
              Confirmed {formatDateTime(cycle.dates_set_at!)} by {cycle.dates_set_by}.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}
