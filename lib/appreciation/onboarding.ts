// The first-start steps: how visible to be (spec "First start (onboarding)",
// with the appreciation features on), then Academy or app (2026-12-26). The
// member area (app/(internal)/(app)/layout.tsx) sends members who have not
// been through them to /welcome?next=<where they were going>; /welcome lives outside
// the member area, so the gate cannot loop, and /login, /confidentiality and
// /api are never behind it. Pure (tests/unit/onboarding.test.ts).

export const WELCOME_PATH = "/welcome";

/** A same-site path to continue to after the step ("/" for anything else). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (/[\r\n]/.test(next)) return "/";
  const path = next.split(/[?#]/)[0]!;
  // Never back into the step itself or to pages it must not stand in front of.
  if (path === WELCOME_PATH || path.startsWith("/api/") || path.startsWith("/login") || path.startsWith("/auth/")) return "/";
  return next;
}

/** The step's address for a member on their way to `path`. */
export function welcomeHref(path: string | null | undefined): string {
  const next = safeNext(path);
  return next === "/" ? WELCOME_PATH : `${WELCOME_PATH}?next=${encodeURIComponent(next)}`;
}

/** Whether the visibility step is still to come. */
export function needsOnboarding(enabled: boolean, visibility: { onboardingCompletedAt: string | null } | null): boolean {
  return enabled && !!visibility && !visibility.onboardingCompletedAt;
}

/** The first-start step to show at /welcome, or null when the member is through. */
export function firstStartStep(enabled: boolean, visibility: { onboardingCompletedAt: string | null } | null, startChosen: boolean): "visibility" | "start" | null {
  return needsOnboarding(enabled, visibility) ? "visibility" : startChosen ? null : "start";
}
