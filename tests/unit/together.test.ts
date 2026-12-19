// Appreciation helpers that stay after round 2026-12-19 (the Quilt, the
// Constellation and show mode are gone): notifications, seeded randomness
// (the note cards on the website) and Semester Wrapped.
import { describe, expect, it } from "vitest";
import { isUnreachable, participantNotesMessage, sugarDigestMessage, thankNudgeMessage, wrappedReadyMessage } from "@/lib/together/notifications";
import { hashString, seededRandom } from "@/lib/together/random";
import { notesLine, storyPages, wrappedKicker, wrappedTitle } from "@/lib/together/wrapped";
import type { WrappedData } from "@/lib/together/load";

describe("notifications", () => {
  it("texts without private content", () => {
    expect(thankNudgeMessage("Salzburg Trip", "https://x/sugar/new?event=1")).toMatch(/Want to thank someone from \*?Salzburg Trip\*?\?/);
    expect(sugarDigestMessage({ public: 0, private: 0 }, "u")).toBeNull();
    const digest = sugarDigestMessage({ public: 2, private: 1 }, "https://x/sugar");
    expect(digest).toMatch(/3/);
    expect(digest).toContain("https://x/sugar");
    expect(wrappedReadyMessage("Winter 2026/27", "https://x/wrapped")).toMatch(/Your Semester Wrapped is here\./);
    expect(participantNotesMessage(0, "Trip", "u")).toBeNull();
    expect(participantNotesMessage(2, "Trip", "u")).toMatch(/2/);
    expect(isUnreachable(new Error("Chat DM failed (403)"))).toBe(true);
    expect(isUnreachable(new Error("Google Chat is not configured"))).toBe(true);
    expect(isUnreachable(new Error("boom"))).toBe(false);
  });
});

describe("seeded randomness", () => {
  it("seeded random is deterministic", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    const r1 = seededRandom("x");
    const r2 = seededRandom("x");
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });});

describe("Wrapped", () => {
  it("Wrapped texts", () => {
    expect(wrappedKicker("Winter 2026/27")).toBe("Winter 26/27 · Wrapped");
    expect(wrappedKicker("Summer 2026")).toBe("Summer 26 · Wrapped");
    expect(wrappedTitle("Lena")).toBe("Lena's semester");
    expect(wrappedTitle("James")).toBe("James' semester");
    expect(notesLine(0, 0)).toMatch(/No sugar notes yet/);
    expect(notesLine(5, 2)).toBe("5 sugar notes landed on your board, 2 of them from event participants.");
    const w = { available: true, events_count: 3, people_worked_with: 1, first_time_oc: { event_id: "e", title: "Trip", starts_at: "" }, notes_received: 1, notes_from_participants: 0 } as Extract<WrappedData, { available: true }>;
    expect(storyPages(w).map((p) => p.key)).toEqual(["events", "people", "oc", "notes"]);
    expect(storyPages({ ...w, first_time_oc: null }).map((p) => p.key)).toEqual(["events", "people", "notes"]);
  });
});
