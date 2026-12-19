// Publishing (brief 2026-10-29, E; slimmed in round 2026-12-19): which
// events Comms looks after, and the per-event channel status – the
// description in the Chat space, the pretix page, ESN Activities. The
// advertising schedule is gone; Comms keeps a plain to-do list instead
// (public.comms_todos). Pure (tests/unit/publishing.test.ts).

export type ChannelState = "published" | "planned" | "skipped" | "not_planned";

/** The channels public.publication_status() reports. */
export const CHANNEL_NAMES: Record<string, string> = { chat: "Chat space", pretix: "pretix", esn: "ESN Activities" };

/** The chip on the event page: ✓ published, – not yet. */
export const STATE_MARK: Record<ChannelState, string> = { published: "✓", planned: "⏰", not_planned: "–", skipped: "⨯" };
export const STATE_LABEL: Record<ChannelState, string> = { published: "published", planned: "planned", not_planned: "not yet", skipped: "skipped" };

/** A channel's state in words: the description is "published" in the Chat space, the pretix page "set up", ESN Activities "uploaded". */
export function stateLabel(channel: string, state: ChannelState): string {
  if (state !== "published" || channel === "chat") return STATE_LABEL[state];
  return channel === "pretix" ? "set up" : "uploaded";
}

/** The events Comms looks after: from the volunteer form on, so next month's and later ones too. */
export const PUBLISHABLE_STATUSES = ["scheduled", "confirmed", "understaffed", "completed"] as const;

/**
 * Drafts – their cycle is still being planned – count once they are this
 * close (round 2026-11-09): an event early next month gets its pretix page
 * a month ahead, before its volunteer form.
 */
export const DRAFT_AHEAD_DAYS = 42;

/** Whether Comms looks after an event already: a publishable status, or a draft at most DRAFT_AHEAD_DAYS away. */
export function advertisable(e: { status: string; startsAt: string }, now: number): boolean {
  if ((PUBLISHABLE_STATUSES as readonly string[]).includes(e.status)) return true;
  return e.status === "draft" && Date.parse(e.startsAt) < now + DRAFT_AHEAD_DAYS * 86_400_000;
}

/** How many months ahead Comms' lists reach (round 2026-11-02): big events are advertised a month or two ahead. */
export const AHEAD_MONTHS = 3;

/**
 * Big events are advertised weeks ahead (round 2026-11-02). Which ones are
 * big is the Events team's call (events.big, round 2026-11-10); a new event
 * is big when it is a special event or a weekend trip.
 */
export const BIG_BY_DEFAULT_TYPES = ["special", "weekend_trip"] as const;
export const bigByDefault = (type: string | null | undefined) => (BIG_BY_DEFAULT_TYPES as readonly string[]).includes(type ?? "");
/** The Events team's mark; while it is unknown (an event not saved yet), what its type gives. */
export const isBigEvent = (e: { big?: boolean | null; type?: string | null }) => e.big ?? bigByDefault(e.type);

/** "Ana, Ben" – people by their names. */
export const namesOf = (emails: string[], team: Array<{ email: string; name: string }>) => emails.map((e) => team.find((t) => t.email === e)?.name ?? e.split("@")[0]).join(", ");
