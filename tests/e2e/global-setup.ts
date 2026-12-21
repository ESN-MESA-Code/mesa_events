// Playwright's global setup: remove leftovers of an earlier run (review 2026-10-29 A7).
import { cleanTestData } from "../helpers/global-cleanup";
import { USERS, admin } from "../helpers/local";
import { lockSiteForE2E } from "../helpers/siteAccess";

export default async function setup() {
  await cleanTestData("before E2E");
  // The seeded test members have seen the first-start visibility step
  // (appreciation M1), so every spec lands where it goes; sugar.spec.ts
  // resets it for one member to test the step itself.
  const { error } = await admin
    .from("profiles")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .in("id", Object.values(USERS).map((u) => u.id))
    .is("onboarding_completed_at", null);
  if (error) throw new Error(`onboarding for test members: ${error.message}`);
  // The website stays behind its password, with a password the specs know (tests/e2e/site-access.spec.ts).
  await lockSiteForE2E();
}
