import { describe, expect, it } from "vitest";
import {
  authorLine,
  boardHref,
  composeHelpText,
  composeHref,
  emptyBoardText,
  friendlySendError,
  mergeNotes,
  nextCursor,
  nextIndex,
  noteHref,
  noteTint,
  NOTE_TINTS,
  parseRecipient,
  reactionName,
  relativeDate,
  shouldRotate,
  showCounter,
  toggleReaction,
  unreadBadge,
  unreadPill,
} from "@/lib/sugar/ui";

const ID = "a0000000-0000-4000-8000-000000000001";

describe("compose help text (spec 'Compose' 7, exact copy)", () => {
  it("one text per visibility and signature", () => {
    expect(composeHelpText(true, false, "Jonas")).toBe("Shows on Jonas's public board. Members can react. Jonas can hide it anytime.");
    expect(composeHelpText(true, true, "Jonas")).toBe(
      "Shows on Jonas's public board. Members can react. Jonas can hide it anytime. Anonymous public notes wait for Jonas's OK first. Only HR sees the author if it is reported."
    );
    expect(composeHelpText(false, false, "Jonas")).toBe("Only Jonas sees this.");
    // Nobody picked yet: it said "them's public board" (2026-12-26).
    expect(composeHelpText(true, false, null)).toBe("Shows on their public board. Members can react. They can hide it anytime.");
    expect(composeHelpText(false, true, "Jonas")).toBe("Only Jonas sees this. Your name is hidden. Only HR sees it if the note is reported.");
  });

  it("the counter shows from 400 characters", () => {
    expect(showCounter(399)).toBe(false);
    expect(showCounter(400)).toBe(true);
  });

  it("rate limits get warm messages, other errors stay", () => {
    expect(friendlySendError("That is a lot of sugar for one day – try again tomorrow", "Jonas")).toMatch(/10 notes today/);
    expect(friendlySendError("You have already sent them 3 notes today – save some for tomorrow", "Jonas")).toBe(
      "You have already sent Jonas 3 notes today. Save some sugar for tomorrow."
    );
    expect(friendlySendError("Unknown event", "Jonas")).toBe("Unknown event");
  });
});

describe("links and prefill", () => {
  it("parses ?to= for members and teams, nothing else", () => {
    expect(parseRecipient(`member:${ID}`)).toEqual({ kind: "member", id: ID });
    expect(parseRecipient("team:admin")).toEqual({ kind: "team", id: "admin" });
    expect(parseRecipient("team:newbie")).toBeNull();
    expect(parseRecipient("member:nope")).toBeNull();
    expect(parseRecipient("")).toBeNull();
  });

  it("builds compose, board and note links", () => {
    expect(composeHref({ kind: "team", id: "events" }, ID)).toBe(`/sugar/new?to=team%3Aevents&event=${ID}`);
    expect(composeHref()).toBe("/sugar/new");
    expect(boardHref({ kind: "member", id: ID }, ID)).toBe("/sugar");
    expect(boardHref({ kind: "member", id: ID }, "x")).toBe(`/sugar/u/${ID}`);
    expect(noteHref({ id: "n1", recipient_id: null, recipient_team: "admin", visibility: "public" })).toBe("/sugar/t/admin#note-n1");
    expect(noteHref({ id: "n1", recipient_id: ID, recipient_team: null, visibility: "private" }, ID)).toBe("/sugar?tab=private#note-n1");
  });
});

describe("note cards", () => {
  const base = { source: "member" as const, author_label: "Jonas", author_name: "Jonas Weber", is_anonymous: false, event_title: null, recipient_id: ID, recipient_name: "Mia Member", is_mine: false };

  it("author lines", () => {
    expect(authorLine(base, ID)).toEqual({ from: "Jonas", to: "you" });
    expect(authorLine({ ...base, is_anonymous: true, author_label: "Anonymous", author_name: null }, "other")).toEqual({ from: "Anonymous", to: "Mia Member" });
    expect(authorLine({ ...base, source: "participant", author_label: "A participant", author_name: null, event_title: "Salzburg Trip" }, ID).from).toBe("A participant of Salzburg Trip");
    expect(authorLine({ ...base, is_mine: true, is_anonymous: true }, "other").from).toBe("You (anonymous)");
  });

  it("tints cycle through four", () => {
    expect([0, 1, 2, 3, 4].map(noteTint)).toEqual([...NOTE_TINTS, NOTE_TINTS[0]]);
  });

  it("relative dates", () => {
    const now = Date.parse("2026-12-13T12:00:00Z");
    expect(relativeDate("2026-12-13T11:59:40Z", now)).toBe("just now");
    expect(relativeDate("2026-12-13T11:30:00Z", now)).toBe("30 min ago");
    expect(relativeDate("2026-12-13T09:00:00Z", now)).toBe("3 h ago");
    expect(relativeDate("2026-12-12T10:00:00Z", now)).toBe("yesterday");
    expect(relativeDate("2026-12-09T10:00:00Z", now)).toBe("4 days ago");
    expect(relativeDate("2026-11-12T10:00:00Z", now)).toBe("12 Nov");
    expect(relativeDate("2025-11-12T10:00:00Z", now)).toBe("12 Nov 2025");
  });

  it("empty states", () => {
    expect(emptyBoardText(true, "x")).toBe("No sugar yet. Notes people write you will land here.");
    expect(emptyBoardText(false, "Jonas")).toBe("Be the first to thank Jonas.");
  });
});

describe("reactions", () => {
  it("names and optimistic toggles", () => {
    expect(reactionName("heart", 9)).toBe("Heart, 9");
    const r = { heart: 2, clap: 0, laugh: 0, sparkle: 1 };
    expect(toggleReaction(r, [], "heart")).toEqual({ reactions: { ...r, heart: 3 }, mine: ["heart"] });
    expect(toggleReaction(r, ["sparkle"], "sparkle")).toEqual({ reactions: { ...r, sparkle: 0 }, mine: [] });
  });
});

describe("homepage rotation", () => {
  it("wraps and stops when paused, alone or with reduced motion", () => {
    expect([0, 1, 2].map((i) => nextIndex(i, 3))).toEqual([1, 2, 0]);
    expect(nextIndex(0, 1)).toBe(0);
    expect(shouldRotate(3, false, false)).toBe(true);
    expect(shouldRotate(3, true, false)).toBe(false);
    expect(shouldRotate(3, false, true)).toBe(false);
    expect(shouldRotate(1, false, false)).toBe(false);
  });
});

describe("board paging", () => {
  it("merges pages without repeats; the cursor ends with a short page", () => {
    expect(mergeNotes([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }]).map((n) => n.id)).toEqual(["a", "b", "c"]);
    const page = [
      { id: "a", created_at: "2026-12-13T10:00:00Z" },
      { id: "b", created_at: "2026-12-12T10:00:00Z" },
    ];
    expect(nextCursor(page, 2)).toEqual({ before_at: "2026-12-12T10:00:00Z", before_id: "b" });
    expect(nextCursor(page, 20)).toBeNull();
  });
});

describe("unread", () => {
  it("pill and badge", () => {
    expect(unreadPill(2, 0)).toBe("2 new notes");
    expect(unreadPill(1, 3)).toBe("1 new note");
    expect(unreadPill(0, 1)).toBe("1 note waits for your OK");
    expect(unreadPill(0, 0)).toBeNull();
    expect(unreadBadge(0, 0)).toBeNull();
    expect(unreadBadge(3, 1)).toBe("4");
    expect(unreadBadge(12, 0)).toBe("9+");
  });
});
