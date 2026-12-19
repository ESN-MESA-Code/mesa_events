// Publishing, slimmed down (round 2026-12-19): which events Comms looks
// after, which are big, and the channel words on the event page.
import { describe, expect, it } from "vitest";
import { DRAFT_AHEAD_DAYS, advertisable, isBigEvent, stateLabel } from "@/lib/publishing";

describe("the events Comms looks after (round 2026-11-09)", () => {
  const now = Date.parse("2026-11-09T10:00:00Z");
  const inDays = (d: number) => new Date(now + d * 86_400_000).toISOString();
  it("drafts only within six weeks; fixed events always; cancelled never", () => {
    expect(advertisable({ status: "draft", startsAt: inDays(30) }, now)).toBe(true);
    expect(advertisable({ status: "draft", startsAt: inDays(DRAFT_AHEAD_DAYS + 1) }, now)).toBe(false);
    expect(advertisable({ status: "scheduled", startsAt: inDays(80) }, now)).toBe(true);
    expect(advertisable({ status: "cancelled", startsAt: inDays(3) }, now)).toBe(false);
  });
});

describe("big events (round 2026-11-10)", () => {
  it("special events and weekend trips by default; the Events team's mark wins", () => {
    expect(["special", "weekend_trip"].every((type) => isBigEvent({ type }))).toBe(true);
    expect(["standard", "day_trip", null].some((type) => isBigEvent({ type }))).toBe(false);
    expect(isBigEvent({ type: "standard", big: true })).toBe(true);
    expect(isBigEvent({ type: "weekend_trip", big: false })).toBe(false);
    expect(isBigEvent({ type: "special", big: null })).toBe(true);
  });
});

describe("channel words", () => {
  it("published in the Chat space, set up on pretix, uploaded to ESN Activities", () => {
    expect(stateLabel("chat", "published")).toBe("published");
    expect(stateLabel("pretix", "published")).toBe("set up");
    expect(stateLabel("esn", "published")).toBe("uploaded");
    expect(stateLabel("pretix", "not_planned")).toBe("not yet");
  });
});
