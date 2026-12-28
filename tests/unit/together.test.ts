// Appreciation helpers that stay after round 2026-12-19 (the Quilt, the
// Constellation and show mode are gone): notifications, seeded randomness
// (the note cards on the website).
import { describe, expect, it } from "vitest";
import { isUnreachable, participantNotesMessage, sugarDigestMessage, thankNudgeMessage } from "@/lib/together/notifications";
import { hashString, seededRandom } from "@/lib/together/random";

describe("notifications", () => {
  it("texts without private content", () => {
    expect(thankNudgeMessage("Salzburg Trip", "https://x/sugar/new?event=1")).toMatch(/Want to thank someone from \*?Salzburg Trip\*?\?/);
    expect(sugarDigestMessage({ public: 0, private: 0 }, "u")).toBeNull();
    const digest = sugarDigestMessage({ public: 2, private: 1 }, "https://x/sugar");
    expect(digest).toMatch(/3/);
    expect(digest).toContain("https://x/sugar");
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
  });
});
