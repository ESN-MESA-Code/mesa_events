// Feature flags. `appreciation` (Sugar Board, feedback, Quilt, show mode,
// the public site's appreciation content) is the app_settings row
// `appreciation` (migration 20261213000100, off by default), read through
// public.feature_enabled() – which anon may call, so public pages can check
// it too. FEATURE_APPRECIATION=true|false overrides it for the app on
// local/staging; the database's public views (site_*), show_data('public')
// and the feedback RPCs follow only the database setting.
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export const FEATURES = ["appreciation"] as const;
export type Feature = (typeof FEATURES)[number];

const ENV_OVERRIDE: Record<Feature, string> = { appreciation: "FEATURE_APPRECIATION" };

/** The environment's override: true / false, or null when not set (or not a boolean word). */
export function featureOverride(feature: Feature, env: Record<string, string | undefined> = process.env): boolean | null {
  const raw = env[ENV_OVERRIDE[feature]]?.trim().toLowerCase();
  if (!raw) return null;
  if (["true", "1", "on", "yes"].includes(raw)) return true;
  if (["false", "0", "off", "no"].includes(raw)) return false;
  return null;
}

/** The database's setting through any client (session, anon or service role); false when unreadable. */
export async function featureEnabledInDb(supabase: SupabaseClient<Database>, feature: Feature): Promise<boolean> {
  const { data, error } = await supabase.rpc("feature_enabled", { feature });
  return !error && data === true;
}

/** Whether a feature is on for this request: the env override, else the database (cached per request). */
export const featureEnabled = cache(async (feature: Feature): Promise<boolean> => {
  const override = featureOverride(feature);
  if (override !== null) return override;
  const { createSessionClient } = await import("@/lib/supabase/session");
  return featureEnabledInDb(await createSessionClient(), feature);
});

/** Server: whether the appreciation features are on (FEATURE_APPRECIATION, else app_settings.appreciation). */
export function appreciationEnabled(): Promise<boolean> {
  return featureEnabled("appreciation");
}
