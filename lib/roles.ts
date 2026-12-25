// Team roles come from Google Workspace groups. The group addresses are
// configuration (env), e.g. GROUP_EVENTS=events-team@esnmesa.org; the role
// sync job (lib/jobs/handlers.ts) mirrors their members into
// public.role_members, and admins can add members by hand.
import type { Database } from "@/types/database";

/**
 * 'treasurer' and 'vice_president' are retired (round 2026-12-21: the
 * Treasurer is Finance, the Vice President is on the Board); Postgres keeps
 * them in the enum, a check keeps them out of role_members.
 */
export type AppRole = Exclude<Database["public"]["Enums"]["app_role"], "treasurer" | "vice_president">;

export const APP_ROLES: AppRole[] = ["events", "comms", "finance", "executive", "board", "hr", "newbie", "admin"];

/**
 * Positions (round 2026-12-19): everyone who holds one of these is on the
 * executive board – hasRole(roles, "executive") is true for them, as
 * public.has_role('executive'). The executives group (GROUP_EXECUTIVES)
 * stays for positions without a team of their own in the app.
 */
export const POSITION_ROLES: AppRole[] = ["events", "comms", "finance", "hr", "board"];

/**
 * Roles whose members are invited to every event's Chat space, next to its
 * OC and helpers (public.chat_space_roster(), migration 20261225000100).
 * Finance joins only while it discusses the event's pricing there.
 */
export const CHAT_SPACE_ROLES: AppRole[] = ["events", "comms", "hr", "board"];

export const ROLE_GROUP_ENV: Record<AppRole, string> = {
  events: "GROUP_EVENTS",
  comms: "GROUP_COMMS",
  finance: "GROUP_FINANCE",
  executive: "GROUP_EXECUTIVES",
  board: "GROUP_BOARD",
  hr: "GROUP_HR",
  newbie: "GROUP_NEWBIES",
  admin: "GROUP_ADMINS",
};

export const ROLE_LABELS: Record<AppRole, string> = {
  events: "Events team",
  comms: "Comms team",
  finance: "Finance team",
  executive: "Executive board",
  board: "Board",
  hr: "HR",
  newbie: "Newbie",
  admin: "Admin (IT)",
};

/** The configured group address per role (roles without one are left out). */
export function roleGroups(env: Record<string, string | undefined> = process.env): Partial<Record<AppRole, string>> {
  const out: Partial<Record<AppRole, string>> = {};
  for (const role of APP_ROLES) {
    const group = env[ROLE_GROUP_ENV[role]]?.trim().toLowerCase();
    if (group) out[role] = group;
  }
  return out;
}

/** Whether `roles` include `wanted`; every position counts as executive board (as public.has_role()). */
export function hasRole(roles: readonly AppRole[], wanted: AppRole): boolean {
  if (wanted === "executive") return isExecutive(roles);
  return roles.includes(wanted);
}

/** On the executive board: any position, or the executives group (public.has_role('executive')). */
export function isExecutive(roles: readonly AppRole[]): boolean {
  return roles.includes("executive") || roles.some((r) => POSITION_ROLES.includes(r));
}

/** The Board sees every team page (public.is_board()). */
export function isBoard(roles: readonly AppRole[]): boolean {
  return roles.includes("board");
}

/**
 * Admins (IT) read every team page, as the Board does, without the Board's
 * decisions (round 2026-12-21; public.reads_every_team()).
 */
export function readsEveryTeam(roles: readonly AppRole[]): boolean {
  return isBoard(roles) || roles.includes("admin");
}

/** Roles that do not see every event: newbies. */
const NOT_TEAM: AppRole[] = ["newbie"];

/** Every position, and IT, sees every event (public.is_team()). */
export function isTeam(roles: readonly AppRole[]): boolean {
  return roles.some((r) => !NOT_TEAM.includes(r));
}

/** HR and the Board plan internal events, meetings and office hours (public.is_internal_planner()). */
export function isInternalPlanner(roles: readonly AppRole[]): boolean {
  return roles.includes("hr") || roles.includes("board");
}

/** Executive board meetings: the executives and the planners (public.sees_board_meetings()). */
export function seesBoardMeetings(roles: readonly AppRole[]): boolean {
  return isExecutive(roles) || isInternalPlanner(roles);
}
