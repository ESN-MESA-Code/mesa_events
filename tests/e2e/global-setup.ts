// Playwright's global setup: remove leftovers of an earlier run (review 2026-10-29 A7).
import { cleanTestData } from "../helpers/global-cleanup";
import { USERS, admin } from "../helpers/local";
import { lockSiteForE2E } from "../helpers/siteAccess";

export default async function setup() {
  await cleanTestData("before E2E");
  // The seeded test members are through the first-start steps (visibility,
  // Academy or app), so every spec lands where it goes; sugar.spec.ts resets
  // them for one member to test the steps themselves.
  const { error } = await admin
    .from("profiles")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .in("id", Object.values(USERS).map((u) => u.id))
    .is("onboarding_completed_at", null);
  if (error) throw new Error(`onboarding for test members: ${error.message}`);
  const start = await admin.from("profiles").update({ first_start: "app" }).in("id", Object.values(USERS).map((u) => u.id)).is("first_start", null);
  if (start.error) throw new Error(`first start for test members: ${start.error.message}`);
  // Sugar, feedback and show mode need the appreciation switch, off after the migrations
  // (20261213000100). A local demo has it on; CI starts from the seed, where it is off.
  const flag = await admin.from("app_settings").upsert({ key: "appreciation", value: true });
  if (flag.error) throw new Error(`appreciation switch: ${flag.error.message}`);
  // The website stays behind its password, with a password the specs know (tests/e2e/site-access.spec.ts).
  await lockSiteForE2E();
}
