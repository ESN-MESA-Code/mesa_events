// Visibility settings of the appreciation visuals (spec "Privacy settings
// and onboarding"): one level per visual, default Public; set by the member
// only (set_my_visibility(), complete_onboarding(), migration 20261213000100).
import type { Db } from "@/lib/supabase/session";
import type { Database } from "@/types/database";

export type VisibilityLevel = Database["public"]["Enums"]["visibility_level"];
export const VISIBILITY_LEVELS = ["public", "members", "hidden"] as const satisfies readonly VisibilityLevel[];
export type VisibilitySetting = "quilt" | "constellation" | "screens";

/** Slider labels (index = the range input's value). */
export const LEVEL_LABELS: Record<VisibilityLevel, string> = { public: "Public", members: "Members only", hidden: "Not at all" };

export const SETTING_LABELS: Record<VisibilitySetting, string> = {
  quilt: "Semester Quilt",
  constellation: "Constellation map",
  screens: "My sugar notes on our website",
};

/** The one-line explanation under each slider. */
export function levelExplanation(setting: VisibilitySetting, level: VisibilityLevel): string {
  if (setting === "screens") {
    return level === "public"
      ? "Public notes to or from you can appear on the Together page of our website, with your first name."
      : level === "members"
        ? "Notes to or from you stay inside the app – never on our website."
        : "Notes to or from you never appear outside your Sugar Board. Your board stays as it is.";
  }
  const where = setting === "quilt" ? "the Quilt" : "the Constellation";
  return level === "public"
    ? `Your first name shows on ${where} on our public website and on screens.`
    : level === "members"
      ? `Your name shows only in presentations for members; on our public website you are an unnamed ${setting === "quilt" ? "dot" : "star"}.`
      : setting === "quilt"
        ? "Nobody sees your name: you are an unlabelled dot."
        : "You are not drawn on the Constellation.";
}

export interface MyVisibility {
  quilt: VisibilityLevel;
  constellation: VisibilityLevel;
  screens: VisibilityLevel;
  /** null until the member saw the visibility step: show it before Home. */
  onboardingCompletedAt: string | null;
}

/** The signed-in member's settings; null for non-members. */
export async function loadMyVisibility(supabase: Db): Promise<MyVisibility | null> {
  const { data, error } = await supabase.rpc("my_visibility");
  if (error) throw new Error(`visibility: ${error.message}`);
  const row = data?.[0];
  if (!row) return null;
  return {
    quilt: row.visibility_quilt,
    constellation: row.visibility_constellation,
    screens: row.visibility_screens,
    onboardingCompletedAt: row.onboarding_completed_at,
  };
}
