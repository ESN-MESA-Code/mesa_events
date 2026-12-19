import { describe, expect, it } from "vitest";
import { isActive, navItems } from "@/lib/nav";

const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("navigation", () => {
  it("members: personal pages only; Volunteer always (duties), marked while a form waits", () => {
    expect(labels(navItems([]).personal)).toEqual(["Home", "My events", "Expenses", "Volunteer", "Ideas", "Calendar"]);
    expect(navItems([]).team).toEqual([]);
    expect(navItems([]).personal[3]).toEqual({ href: "/volunteer", label: "Volunteer" });
    expect(navItems([], { open: true, submitted: false }).personal[3]).toEqual({ href: "/volunteer", label: "Volunteer", badge: "1" });
    expect(navItems([], { open: true, submitted: true }).personal[3]).toEqual({ href: "/volunteer", label: "Volunteer" });
  });

  it("round 2026-12-19: every position is executive board (Team dashboard, ESN Activities); the Board sees every team page", () => {
    expect(labels(navItems(["events"]).team)).toEqual(["Team dashboard", "Events", "ESN Activities"]);
    expect(labels(navItems(["comms"]).team)).toEqual(["Team dashboard", "Comms", "ESN Activities"]);
    expect(labels(navItems(["treasurer"]).team)).toEqual(["Team dashboard", "Finance", "ESN Activities"]);
    expect(labels(navItems(["hr"]).team)).toEqual(["Team dashboard", "HR", "ESN Activities"]);
    expect(labels(navItems(["vice_president"]).team)).toEqual(["Team dashboard", "HR", "ESN Activities"]);
    // A board position without a team in the app.
    expect(labels(navItems(["executive"]).team)).toEqual(["Team dashboard", "ESN Activities"]);
    expect(labels(navItems(["board"]).team)).toEqual(["Team dashboard", "Events", "Comms", "Finance", "HR", "ESN Activities"]);
    expect(labels(navItems(["admin"]).team)).toEqual(["Admin"]);
    expect(labels(navItems(["newbie"]).team)).toEqual([]);
    expect(labels(navItems(["board"]).personal)).not.toContain("Finance");
  });

  it("the ranking is gone; with appreciation on: Sugar with its unread badge and the Sugar queue for Board/HR", () => {
    expect(navItems([]).personal.map((i) => i.href)).not.toContain("/leaderboard");
    const on = navItems([], undefined, { unread: 2, pending: 1 });
    expect(labels(on.personal)).toEqual(["Home", "My events", "Expenses", "Volunteer", "Ideas", "Calendar", "Sugar"]);
    expect(on.personal[6]).toEqual({ href: "/sugar", label: "Sugar", badge: "3", badgeLabel: "2 new notes, 1 waiting for your OK" });
    expect(navItems([], undefined, { unread: 0, pending: 0 }).personal[6]).toEqual({ href: "/sugar", label: "Sugar" });
    expect(navItems([], undefined, { unread: 12, pending: 0 }).personal[6]!.badge).toBe("9+");
    expect(labels(navItems(["board"], undefined, { unread: 0, pending: 0 }).team)).toContain("Sugar queue");
    expect(labels(navItems(["hr"], undefined, { unread: 0, pending: 0 }).team)).toEqual(["Team dashboard", "HR", "ESN Activities", "Sugar queue"]);
    expect(labels(navItems(["events"], undefined, { unread: 0, pending: 0 }).team)).not.toContain("Sugar queue");
    // Off: nothing of it.
    expect(labels(navItems(["board"]).team)).not.toContain("Sugar queue");
  });

  it("Home is active only on the Home page", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/calendar", "/")).toBe(false);
    expect(isActive("/team/events/cycles/x", "/team/events")).toBe(true);
    expect(isActive("/team/eventsx", "/team/events")).toBe(false);
    // Reimbursements live under /me but are their own item.
    expect(isActive("/me/reimbursements", "/me")).toBe(false);
    expect(isActive("/me/reimbursements", "/me/reimbursements")).toBe(true);
    expect(isActive("/me", "/me")).toBe(true);
  });
});
