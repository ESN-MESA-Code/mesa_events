// Appreciation M3/M4 (Together): the Quilt shows every event in its week with
// the right dots and no per-person counts; a hidden member's name is nowhere
// on the page; a public show link works without login, only with public
// data, and expires; notes appear on public screens only as the recipient's
// "screens" setting allows.
import { TEST_TAG, USERS, admin, as as clientAs, createEvent, daysFromNow } from "../helpers/local";
import { LOCAL_ENV } from "../../scripts/local-supabase.mjs";
import { DEFAULT_SHOW, showQuery } from "@/lib/together/show";
import { showLinkSecret, signShowLink } from "@/lib/together/showLink";
import { expect, test } from "./fixtures";

const PEOPLE = [USERS.oc.id, USERS.helper.id, USERS.volunteer1.id];
type Visibility = { id: string; visibility_quilt: string; visibility_constellation: string; visibility_screens: string };
let profilesBefore: Visibility[] = [];
let flagBefore: unknown = false;
let eventId = "";
let noteId = "";

// The dev server's secret: SHOW_LINK_SECRET, else derived from the service role key.
const secret = () => showLinkSecret({ SHOW_LINK_SECRET: process.env.SHOW_LINK_SECRET, SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? LOCAL_ENV.SUPABASE_SERVICE_ROLE_KEY });

test.beforeAll(async () => {
  flagBefore = (await admin.from("app_settings").select("value").eq("key", "appreciation").maybeSingle()).data?.value ?? false;
  await admin.from("app_settings").upsert({ key: "appreciation", value: true });
  profilesBefore = ((await admin.from("profiles").select("id, visibility_quilt, visibility_constellation, visibility_screens").in("id", PEOPLE)).data ?? []) as Visibility[];
  await admin.from("profiles").update({ visibility_quilt: "public", visibility_constellation: "public", visibility_screens: "public", onboarding_completed_at: new Date().toISOString() }).in("id", PEOPLE);
  const e = await createEvent({ title: "Together E2E Lake Day", status: "completed", starts_at: daysFromNow(-2), oc: USERS.oc, helpers: [USERS.helper, USERS.volunteer1] });
  eventId = e.id;
});

test.afterAll(async () => {
  if (noteId) await admin.from("sugar_notes").delete().eq("id", noteId);
  for (const p of profilesBefore) await admin.from("profiles").update(p as never).eq("id", p.id);
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", "Together E2E%");
  await admin.from("app_settings").upsert({ key: "appreciation", value: flagBefore as never });
});

test("the Quilt shows every event in its week with the right dots, and no per-person counts", async ({ page, as }) => {
  await as(USERS.member);
  await page.goto("/together");
  const { data } = await (await clientAs(USERS.member)).rpc("together_data", {});
  const events = (data as { events: { id: string; week: number; contributors: { role: string }[] }[] }).events;
  expect(events.some((e) => e.id === eventId)).toBe(true);
  for (const e of events) {
    const patch = page.locator(`[data-testid="quilt-patch"][data-event="${e.id}"]`);
    await expect(patch).toHaveAttribute("data-week", String(e.week));
    await expect(patch).toHaveAttribute("data-oc", String(e.contributors.filter((c) => c.role === "oc").length));
    await expect(patch).toHaveAttribute("data-helpers", String(e.contributors.filter((c) => c.role === "helper").length));
  }
  const ours = page.locator(`[data-testid="quilt-patch"][data-event="${eventId}"]`);
  await expect(ours).toHaveAccessibleName(/Together E2E Lake Day, .+, 1 organiser, 2 helpers/);
  await expect(ours.locator("[data-dot]")).toHaveCount(3);
  // Selecting it shows who made it – names, never how often someone helped.
  await ours.click();
  const detail = page.getByTestId("quilt-detail").first();
  await expect(detail).toContainText(USERS.oc.name.split(" ")[0]!);
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/\b\d+\s*(events?|times)\s+(helped|organised)/i);
  expect(text).not.toMatch(/\brank(ed|ing)?\b|leaderboard|top helper/i);
  // The list view holds the same events.
  await page.goto("/together?view=list");
  await expect(page.getByTestId("quilt-list-item").filter({ hasText: "Together E2E Lake Day" })).toHaveCount(1);
});

test("a hidden member's name is absent from the Together pages", async ({ page, as }) => {
  await admin.from("profiles").update({ visibility_quilt: "hidden", visibility_constellation: "hidden", visibility_screens: "hidden" }).eq("id", USERS.helper.id);
  try {
    await as(USERS.member);
    for (const path of ["/together", "/together?view=list", "/together?view=sky"]) {
      await page.goto(path);
      const html = await page.content();
      expect(html, path).not.toContain(USERS.helper.name);
      expect(html, path).not.toContain(USERS.helper.id);
    }
    // Still counted as a dot (an unnamed helper) on the patch.
    await page.goto("/together");
    await expect(page.locator(`[data-testid="quilt-patch"][data-event="${eventId}"]`)).toHaveAttribute("data-helpers", "2");
  } finally {
    await admin.from("profiles").update({ visibility_quilt: "public", visibility_constellation: "public", visibility_screens: "public" }).eq("id", USERS.helper.id);
  }
});

test("a public show link works without login and expires", async ({ browser, baseURL, as, page }) => {
  // A member makes the link in the setup.
  await as(USERS.member);
  await page.goto("/show/setup");
  await page.getByTestId("show-start").click();
  await page.waitForURL(/\/show\?.*sig=/);
  const url = page.url();

  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto(url);
  const stage = anonPage.getByTestId("show-stage");
  await expect(stage).toBeVisible();
  await expect(stage).toHaveAttribute("data-audience", "public");
  const refresh = await anonPage.request.get(`${baseURL}/show/data?${new URL(url).searchParams.toString()}`);
  expect(refresh.status()).toBe(200);
  expect((await refresh.json()).data.audience).toBe("public");

  // Tampered: no data.
  const tampered = new URL(url);
  tampered.searchParams.set("window", tampered.searchParams.get("window") === "semester" ? "two_weeks" : "semester");
  await anonPage.goto(tampered.toString());
  await expect(anonPage.getByTestId("show-expired")).toContainText("does not work");
  await expect(anonPage.getByTestId("show-stage")).toHaveCount(0);

  // Older than 24 hours: expired, before any data is served.
  const old = signShowLink(DEFAULT_SHOW, Date.now() - 25 * 3_600_000, secret());
  await anonPage.goto(`/show?${old.url}`);
  await expect(anonPage.getByTestId("show-expired")).toContainText("expired");
  expect((await anonPage.request.get(`${baseURL}/show/data?${old.url}`)).status()).toBe(410);

  // Members only needs a session.
  await anonPage.goto(`/show?${showQuery({ ...DEFAULT_SHOW, audience: "members" })}`);
  await expect(anonPage).toHaveURL(/\/login/);
  await anon.close();
});

test("public show data includes notes only as the recipient's screens setting allows", async ({ request, baseURL }) => {
  const { data: id, error } = await (await clientAs(USERS.member)).rpc("send_sugar", { recipient_member: USERS.helper.id, message: "Together E2E: thanks for the lake day!" });
  expect(error).toBeNull();
  noteId = id as string;
  const link = signShowLink({ ...DEFAULT_SHOW, window: "semester" }, Date.now(), secret());
  const notes = async () => ((await (await request.get(`${baseURL}/show/data?${link.url}`)).json()).data.notes as { body: string }[]).map((n) => n.body);

  await admin.from("profiles").update({ visibility_screens: "members" }).eq("id", USERS.helper.id);
  expect(await notes()).not.toContain("Together E2E: thanks for the lake day!");
  await admin.from("profiles").update({ visibility_screens: "hidden" }).eq("id", USERS.helper.id);
  expect(await notes()).not.toContain("Together E2E: thanks for the lake day!");
  await admin.from("profiles").update({ visibility_screens: "public" }).eq("id", USERS.helper.id);
});
