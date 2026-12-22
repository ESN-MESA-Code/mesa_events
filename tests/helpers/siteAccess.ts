// The website's password in the E2E run (lib/siteAccess.ts): the global
// setup sets a known password (the site stays locked, as in production
// before launch) and the teardown puts back what was there; specs that look
// at the website get the cookie a correct password leaves.
import type { BrowserContext } from "@playwright/test";
import { SERVICE_ROLE_KEY, admin } from "./local";
import { SITE_ACCESS_COOKIE, hashSitePassword, siteAccessCookieValue, verifySitePassword } from "../../lib/siteAccess";

export const E2E_SITE_PASSWORD = "e2e-website-preview-password";
const SAVED = "E2E_SITE_ACCESS_BEFORE";

/** Global setup: lock the website with the E2E password (keeps the hash when it already matches). */
export async function lockSiteForE2E() {
  const { data, error } = await admin.from("site_access").select("enabled, password_hash").eq("id", true).single();
  if (error) throw new Error(`site_access: ${error.message} – apply the migrations (npm run supabase:reset)`);
  process.env[SAVED] = JSON.stringify(data);
  const patch = verifySitePassword(E2E_SITE_PASSWORD, data.password_hash) ? { enabled: true } : { enabled: true, password_hash: hashSitePassword(E2E_SITE_PASSWORD) };
  const { error: e2 } = await admin.from("site_access").update(patch).eq("id", true);
  if (e2) throw new Error(`site_access: ${e2.message}`);
}

/** Global teardown: the password and switch as before the run. */
export async function restoreSiteAccess() {
  const saved = process.env[SAVED];
  if (!saved) return;
  await admin.from("site_access").update(JSON.parse(saved)).eq("id", true);
}

/** The cookie the server leaves after the current password (signed with the service-role key, as on the local stack). */
export async function siteAccessCookie(): Promise<string> {
  const { data } = await admin.from("site_access").select("password_hash").eq("id", true).single();
  const value = siteAccessCookieValue(data?.password_hash ?? null, SERVICE_ROLE_KEY);
  if (!value) throw new Error("No website password set – did the global setup run?");
  return value;
}

/** Opens the website for this browser context. */
export async function unlockSite(context: BrowserContext, url: string) {
  await context.addCookies([{ name: SITE_ACCESS_COOKIE, value: await siteAccessCookie(), url, httpOnly: true, sameSite: "Lax" }]);
}
