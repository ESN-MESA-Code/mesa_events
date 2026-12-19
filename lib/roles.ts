// Team roles come from Google Workspace groups. The group addresses are
// configuration (env), e.g. GROUP_EVENTS=events-team@esnmesa.org; the role
// sync job (lib/jobs/handlers.ts) mirrors their members into
// public.role_members, and admins can add members by hand.
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export const APP_ROLES: AppRole[] = ["events", "comms", "finance", "treasurer", "executive", "board", "hr", "vice_president", "newbie", "admin"];

/**
 * Positions (round 2026-12-19): everyone who holds one of these is on the
 * executive board – hasRole(roles, "executive") is true for them, as
 * public.has_role('executive'). The executives group (GROUP_EXECUTIVES)
 * stays for positions without a team of their own in the app.
 */
export const POSITION_ROLES: AppRole[] = ["events", "comms", "finance", "treasurer", "hr", "vice_president", "board"];

/**
 * Roles whose members are invited to every event's Chat space, next to its
 * OC and helpers (public.chat_space_roster(), migration 20261107000300).
 */
export const CHAT_SPACE_ROLES: AppRole[] = ["events", "comms", "finance", "treasurer", "executive", "vice_president"];

export const ROLE_GROUP_ENV: Record<AppRole, string> = {
  events: "GROUP_EVENTS",
  comms: "GROUP_COMMS",
  finance: "GROUP_FINANCE",
  treasurer: "GROUP_TREASURER",
  executive: "GROUP_EXECUTIVES",
  board: "GROUP_BOARD",
  hr: "GROUP_HR",
  vice_president: "GROUP_VICE_PRESIDENT",
  newbie: "GROUP_NEWBIES",
  admin: "GROUP_ADMINS",
};

export const ROLE_LABELS: Record<AppRole, string> = {
  events: "Events team",
  comms: "Comms team",
  finance: "Finance team",
  treasurer: "Treasurer",
  executive: "Executive board",
  board: "Board",
  hr: "HR",
  vice_president: "Vice President",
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

/**
 * Whether `roles` include `wanted`; the Treasurer counts as Finance and
 * every position as executive board (as public.has_role()).
 */
export function hasRole(roles: readonly AppRole[], wanted: AppRole): boolean {
  if (wanted === "executive") return isExecutive(roles);
  return roles.includes(wanted) || (wanted === "finance" && roles.includes("treasurer"));
}

/** On the executive board: any position, or the executives group (public.has_role('executive')). */
export function isExecutive(roles: readonly AppRole[]): boolean {
  return roles.includes("executive") || roles.some((r) => POSITION_ROLES.includes(r));
}

/** The Board sees every team page (public.is_board()). */
export function isBoard(roles: readonly AppRole[]): boolean {
  return roles.includes("board");
}

/** Roles that do not see every event: IT and newbies. */
const NOT_TEAM: AppRole[] = ["admin", "newbie"];

/** Every position sees every event (public.is_team()). */
export function isTeam(roles: readonly AppRole[]): boolean {
  return roles.some((r) => !NOT_TEAM.includes(r));
}

/** HR and the Vice President plan internal events, meetings and office hours (public.is_internal_planner()). */
export function isInternalPlanner(roles: readonly AppRole[]): boolean {
  return roles.includes("hr") || roles.includes("vice_president");
}

/** Executive board meetings: the executives and the planners (public.sees_board_meetings()). */
export function seesBoardMeetings(roles: readonly AppRole[]): boolean {
  return isExecutive(roles) || isInternalPlanner(roles);
}
