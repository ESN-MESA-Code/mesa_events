// Home's invitation to thank someone (2026-12-14: giving sugar starts on the
// Sugar page; this row is the one reminder elsewhere). Pure
// (tests/unit/sugarReminder.test.ts).

const DAY = 86_400_000;
/** Without a note for this long, Home reminds the member. */
export const SUGAR_REMINDER_DAYS = 14;

/**
 * The reminder's line, or null for none. It shows when the member has not
 * written a note for two weeks (or never), and whenever nothing else is to do.
 */
export function sugarReminder(lastSent: string | null, otherTodos: number, now: number): string | null {
  if (!lastSent) return "You haven't thanked anyone yet. Who made your last event better?";
  const days = Math.floor((now - new Date(lastSent).getTime()) / DAY);
  if (days >= SUGAR_REMINDER_DAYS) {
    const weeks = Math.floor(days / 7);
    return `Your last note was ${weeks} weeks ago. Who deserves a thank-you?`;
  }
  return otherTodos === 0 ? "Nothing else to do – a good moment to thank someone." : null;
}
