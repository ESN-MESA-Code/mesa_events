// The website's password protection as proxy.ts needs it on every website
// request (lib/siteAccess.ts). Read with the service role and kept for a
// few seconds, so a page view costs no database round trip; a change on
// Admin → Public website applies within ACCESS_TTL_MS. Fails closed: when the
// row cannot be read the site stays locked. Server only.
import { supabaseAdmin } from "@/lib/supabase/admin";
import { LOCKED, type SiteAccessState } from "@/lib/siteAccess";

export const ACCESS_TTL_MS = 10_000;
/** After a failed read, try again sooner. */
const ERROR_TTL_MS = 2_000;

let cached: { state: SiteAccessState; until: number } | null = null;

export async function siteAccessState(now = Date.now()): Promise<SiteAccessState> {
  if (cached && cached.until > now) return cached.state;
  let state: SiteAccessState = LOCKED;
  let ttl = ERROR_TTL_MS;
  try {
    const { data, error } = await supabaseAdmin().from("site_access").select("enabled, password_hash").eq("id", true).maybeSingle();
    if (error) console.error("Website access: could not read the setting, the site stays locked:", error.message);
    else if (data) {
      state = { enabled: data.enabled !== false, passwordHash: data.password_hash };
      ttl = ACCESS_TTL_MS;
    }
  } catch (err) {
    console.error("Website access: could not read the setting, the site stays locked:", err);
  }
  cached = { state, until: now + ttl };
  return state;
}

/** Forget the cached setting (after a change in this process; tests). */
export function clearSiteAccessCache() {
  cached = null;
}
