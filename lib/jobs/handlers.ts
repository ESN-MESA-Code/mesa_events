// Job handlers by kind. Each one is idempotent: it may run again after a
// failure or a crash halfway through.
import { roleGroups, type AppRole } from "@/lib/roles";
import type { JobHandler } from "@/lib/jobs/runner";
import { cancellation, createSpace, eventChanged, eventStatusChange, joined, remindOc, rosterChange, syncSpaceMembers } from "@/lib/jobs/chat";
import { statusCard } from "@/lib/jobs/chatStatus";
import { publishDescription } from "@/lib/jobs/descriptions";
import { countPhotos, ensureFolder, photoReminder } from "@/lib/jobs/photos";
import { esnUploaded } from "@/lib/jobs/esn";
import { channelPublished } from "@/lib/jobs/publishing";
import { participantNotes, sugarDigest, thankNudge } from "@/lib/jobs/appreciation";
import { budgetReview, roomRequest } from "@/lib/jobs/orgNotes";
import { enrolCalendars, syncCalendarItem, syncMemberCalendar } from "@/lib/jobs/googleCalendar";
import { backupExport } from "@/lib/backup/job";
import { copyMaterial, syncWorkspace } from "@/lib/jobs/workspace";
import { settleLeftOver } from "@/lib/actions/series";

/** Mirrors the configured Google groups into public.role_members ('group' rows). */
export const syncRoles: JobHandler = async (_job, { admin, google, env }) => {
  const groups = roleGroups(env);
  const roles = Object.keys(groups) as AppRole[];
  if (roles.length === 0) return { skipped: "No role groups configured (GROUP_* variables)" };
  const counts: Record<string, number> = {};
  for (const role of roles) {
    const emails = await google.directory.groupMemberEmails(groups[role]!);
    const { data, error } = await admin.rpc("replace_group_role", { member_role: role, emails });
    if (error) throw new Error(`${role}: ${error.message}`);
    counts[role] = data ?? 0;
  }
  return counts;
};

export const noop: JobHandler = async (job) => ({ echoed: job.payload });

/** Events left without a series (nightly, migration 20261229000300). */
export const settleSeriesJob: JobHandler = async (_job, { admin }) => ({ settled: await settleLeftOver({ supabase: admin }) });

export const HANDLERS: Record<string, JobHandler> = {
  "directory.sync_roles": syncRoles,
  "system.noop": noop,
  "chat.create_space": createSpace,
  "chat.sync_members": syncSpaceMembers,
  "chat.status_card": statusCard,
  "chat.joined": joined,
  "chat.roster_message": rosterChange,
  "chat.event_status": eventStatusChange,
  "chat.event_changed": eventChanged,
  "chat.publish_description": publishDescription,
  "drive.ensure_folder": ensureFolder,
  "drive.count_photos": countPhotos,
  "chat.photo_reminder": photoReminder,
  "chat.esn_uploaded": esnUploaded,
  "chat.remind_oc": remindOc,
  "chat.cancellation": cancellation,
  "chat.channel_published": channelPublished,
  // Appreciation direct messages (migration 20261213003000).
  "chat.thank_nudge": thankNudge,
  "chat.sugar_digest": sugarDigest,
  "chat.participant_notes": participantNotes,
  // Round 2026-12-19: budgets, room bookings, backups.
  "chat.budget_review": budgetReview,
  "chat.room_request": roomRequest,
  "backup.export": backupExport,
  "series.settle": settleSeriesJob,
  // The event's workspace in Drive (2026-12-21).
  "drive.workspace_sync": syncWorkspace,
  "drive.workspace_copy": copyMaterial,
  // Their names until 2026-12-27, for jobs that were running then; remove in a later release.
  "drive.sync_workspace": syncWorkspace,
  "drive.copy_material": copyMaterial,
  // Members' Google calendars (2026-12-26).
  "calendar.enrol": enrolCalendars,
  "calendar.sync_member": syncMemberCalendar,
  "calendar.sync_item": syncCalendarItem,
};
