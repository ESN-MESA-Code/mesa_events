// Appreciation helpers: category colour families (contrast), semesters and
// their weeks (as the database counts them), the feature flag's env
// override, visibility texts.
import { describe, expect, it } from "vitest";
import { FAMILIES, FAMILY_STYLES, INK, NAVY, WHITE, contrast, familyStyle } from "@/lib/appreciation/colors";
import {
  nextSemester,
  previousSemester,
  semesterBounds,
  semesterIdOf,
  semesterInfo,
  semesterLabel,
  semesterWeek,
  semesterWeeks,
  weekStart,
  wrappedOpensOn,
} from "@/lib/appreciation/semester";
import { featureOverride } from "@/lib/features";
import { LEVEL_LABELS, levelExplanation } from "@/lib/appreciation/visibility";

describe("category colours", () => {
  it("has a style for each of the five families; unknown ones are social", () => {
    expect(FAMILIES).toEqual(["party", "trip", "culture", "sport", "social"]);
    expect(familyStyle("trip").color).toBe("#00AEEF");
    expect(familyStyle(null).family).toBe("social");
    expect(familyStyle("bogus").family).toBe("social");
  });

  it("uses white text only on magenta (and navy), dark ink elsewhere – all readable", () => {
    for (const f of FAMILIES) {
      const s = FAMILY_STYLES[f];
      expect(s.text === WHITE, f).toBe(f === "party");
      // Large/bold labels on patches: at least 3:1; ink on the light colours well above 4.5:1.
      expect(contrast(s.color, s.text), f).toBeGreaterThanOrEqual(f === "party" ? 4 : 4.5);
    }
    expect(contrast(NAVY, WHITE)).toBeGreaterThan(10);
    expect(contrast(INK, "#F6F3EE")).toBeGreaterThan(12);
  });
});

describe("semesters", () => {
  it("names and bounds them like the rest of the app", () => {
    expect(semesterIdOf("2026-12-13")).toBe("2026-2");
    expect(semesterIdOf("2027-03-31")).toBe("2026-2");
    expect(semesterIdOf("2027-04-01")).toBe("2027-1");
    // 22:30 UTC on 31 March is already 1 April in Berlin.
    expect(semesterIdOf(new Date("2027-03-31T22:30:00Z"))).toBe("2027-1");
    expect(semesterBounds("2026-2")).toEqual({ startsOn: "2026-10-01", endsOn: "2027-03-31" });
    expect(semesterLabel("2026-2")).toBe("Winter 2026/27");
    expect(semesterLabel("2099-2")).toBe("Winter 2099/00");
    expect(semesterLabel("2027-1")).toBe("Summer 2027");
    expect(previousSemester("2026-1")).toBe("2025-2");
    expect(nextSemester("2026-2")).toBe("2027-1");
    expect(() => semesterBounds("2026-3")).toThrow();
  });

  it("counts Monday-based weeks from the week of the first day (as public.semester_week)", () => {
    // 1 October 2026 is a Thursday: week 1 started on Monday 28 September.
    expect(semesterWeek("2026-2", "2026-10-01")).toBe(1);
    expect(semesterWeek("2026-2", "2026-10-04")).toBe(1);
    expect(semesterWeek("2026-2", "2026-10-05")).toBe(2);
    expect(semesterWeek("2026-2", "2026-12-13")).toBe(11);
    expect(semesterWeeks("2026-2")).toBe(27);
    expect(weekStart("2026-2", 1)).toBe("2026-09-28");
    expect(weekStart("2026-2", 2)).toBe("2026-10-05");
    expect(semesterInfo("2026-1")).toEqual({ id: "2026-1", label: "Summer 2026", startsOn: "2026-04-01", endsOn: "2026-09-30", weeks: 27 });
  });

  it("opens Wrapped two weeks before the end", () => {
    expect(wrappedOpensOn("2026-2")).toBe("2027-03-18");
  });
});

describe("feature flag override", () => {
  it("reads FEATURE_APPRECIATION as true / false, else leaves it to the database", () => {
    expect(featureOverride("appreciation", { FEATURE_APPRECIATION: "true" })).toBe(true);
    expect(featureOverride("appreciation", { FEATURE_APPRECIATION: " ON " })).toBe(true);
    expect(featureOverride("appreciation", { FEATURE_APPRECIATION: "false" })).toBe(false);
    expect(featureOverride("appreciation", { FEATURE_APPRECIATION: "" })).toBeNull();
    expect(featureOverride("appreciation", { FEATURE_APPRECIATION: "maybe" })).toBeNull();
    expect(featureOverride("appreciation", {})).toBeNull();
  });
});

describe("visibility texts", () => {
  it("labels the three levels and explains each", () => {
    expect(Object.values(LEVEL_LABELS)).toEqual(["Public", "Members only", "Not at all"]);
    expect(levelExplanation("quilt", "hidden")).toMatch(/unlabelled dot/);
    expect(levelExplanation("constellation", "hidden")).toMatch(/not drawn/);
    expect(levelExplanation("screens", "public")).toMatch(/public website/);
  });
});
