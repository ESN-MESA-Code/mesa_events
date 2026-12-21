import { hasRole, isBoard, isExecutive, isInternalPlanner, readsEveryTeam, type AppRole } from "@/lib/roles";

export interface NavItem {
  href: string;
  label: string;
  /** A small count or mark next to the label (e.g. the open volunteer form). */
  badge?: string;
  /** What the badge means, for screen readers ("2 new notes"); default "needs your answer". */
  badgeLabel?: string;
}

export interface Navigation {
  /** What the member does for themself. */
  personal: NavItem[];
  /** Team pages (a separate group). */
  team: NavItem[];
}

/** The volunteer form as the navigation sees it. */
export type VolunteerNav = { open: boolean; submitted: boolean };

/** The appreciation features (lib/features.ts) when they are on: the Sugar badge. */
export type AppreciationNav = { unread: number; pending: number };

/** "2 new notes", "1 note waits for your OK", or both – the Sugar badge's meaning. */
function sugarBadgeLabel({ unread, pending }: AppreciationNav): string {
  const parts = [unread && `${unread} new ${unread === 1 ? "note" : "notes"}`, pending && `${pending} waiting for your OK`].filter(Boolean);
  return parts.join(", ");
}

/**
 * The main navigation for a member with `roles` (pages check access again).
 * Volunteer is always there (round 2026-12-19: office hours and Stammtisch
 * to sign up for), marked while a form is open and not answered.
 * The Board and IT (admins) see every team page (read-only where they
 * cannot act); the executive board – every position – gets the shared Team dashboard.
 * Order (round 2026-11-03 (2)): the member's own things first – their events,
 * reimbursements, the open form – then the pages to browse.
 * The ranking ("Ranking", /leaderboard) is gone (appreciation M1, 2026-12-13);
 * with the appreciation features on, Sugar (unread badge) takes its place,
 * and Board/HR get the Sugar queue among the team pages. The Quilt and the
 * Constellation are on the public website only (2026-12-14).
 */
export function navItems(roles: readonly AppRole[], volunteer: VolunteerNav = { open: false, submitted: false }, appreciation: AppreciationNav | null = null): Navigation {
  const personal: NavItem[] = [
    { href: "/", label: "Home" },
    { href: "/me", label: "My events" },
    // Claims follow the money, not the events.
    { href: "/me/reimbursements", label: "Expenses" },
    { href: "/volunteer", label: "Volunteer", ...(volunteer.open && !volunteer.submitted ? { badge: "1" } : {}) },
    { href: "/ideas", label: "Ideas" },
    { href: "/calendar", label: "Calendar" },
  ];
  if (appreciation) {
    const n = appreciation.unread + appreciation.pending;
    personal.push({ href: "/sugar", label: "Sugar", ...(n > 0 ? { badge: n > 9 ? "9+" : String(n), badgeLabel: sugarBadgeLabel(appreciation) } : {}) });
  }
  // Round 2026-12-19: the Board sees every team page; the executive board
  // (every position) shares one Team dashboard across positions. Round
  // 2026-12-21: IT (admins) sees every team page too.
  const board = isBoard(roles);
  const everyTeam = readsEveryTeam(roles);
  const exec = isExecutive(roles);
  const team: NavItem[] = [];
  if (exec) team.push({ href: "/team/shared", label: "Team dashboard" });
  if (hasRole(roles, "events") || everyTeam) team.push({ href: "/team/events", label: "Events" });
  if (hasRole(roles, "comms") || everyTeam) team.push({ href: "/team/comms", label: "Comms" });
  if (hasRole(roles, "finance") || everyTeam) team.push({ href: "/team/finance", label: "Finance" });
  // Internal events, meetings, office hours and room bookings: HR and the Board (round 2026-10-30, 2026-12-19, 2026-12-21).
  if (isInternalPlanner(roles) || everyTeam) team.push({ href: "/team/internal", label: "HR" });
  // Uploading to ESN Activities is the executive board's (round 2026-10-30).
  if (exec) team.push({ href: "/team/esn-activities", label: "ESN Activities" });
  // Reported sugar notes and participant notes awaiting approval: Board and HR (appreciation M1).
  if (appreciation && (board || roles.includes("hr"))) team.push({ href: "/admin/sugar", label: "Sugar queue" });
  if (hasRole(roles, "admin")) team.push({ href: "/admin", label: "Admin" });
  return { personal, team };
}

/** Whether `href` is the current section ("/" and My events only on the page itself – Expenses sits under /me). */
export function isActive(pathname: string, href: string): boolean {
  return href === "/" || href === "/me" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
