import { describe, expect, it } from "vitest";
import { firstStartStep, needsOnboarding, safeNext, welcomeHref } from "@/lib/appreciation/onboarding";

describe("visibility step gate", () => {
  it("continues only to same-site pages, never back to itself, login or the API", () => {
    expect(safeNext("/sugar?tab=private")).toBe("/sugar?tab=private");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil")).toBe("/");
    expect(safeNext("/welcome?next=/x")).toBe("/");
    expect(safeNext("/api/jobs/run")).toBe("/");
    expect(safeNext("/login")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });

  it("builds the step's address", () => {
    expect(welcomeHref("/")).toBe("/welcome");
    expect(welcomeHref("/calendar?show=internal")).toBe("/welcome?next=%2Fcalendar%3Fshow%3Dinternal");
    expect(welcomeHref("/welcome")).toBe("/welcome");
  });

  it("shows the step once: only with the feature on, for members who have not completed it", () => {
    expect(needsOnboarding(true, { onboardingCompletedAt: null })).toBe(true);
    expect(needsOnboarding(true, { onboardingCompletedAt: "2026-12-13T10:00:00Z" })).toBe(false);
    expect(needsOnboarding(false, { onboardingCompletedAt: null })).toBe(false);
    expect(needsOnboarding(true, null)).toBe(false);
  });

  it("then asks where to start, also with the feature off, until it is answered", () => {
    expect(firstStartStep(true, { onboardingCompletedAt: null }, false)).toBe("visibility");
    expect(firstStartStep(true, { onboardingCompletedAt: "2026-12-13T10:00:00Z" }, false)).toBe("start");
    expect(firstStartStep(false, null, false)).toBe("start");
    expect(firstStartStep(true, { onboardingCompletedAt: "2026-12-13T10:00:00Z" }, true)).toBeNull();
  });
});
