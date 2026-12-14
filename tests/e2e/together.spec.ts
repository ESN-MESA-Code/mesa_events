// Appreciation M4 (show mode). Together itself is a page of the public website
// (public-site.spec.ts); the app only lets executives present it. A public
// show link works without login, only with public data, and expires; hidden
// members are unnamed in it; notes appear on public screens only as the
// recipient's "screens" setting allows.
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
  // Only events with an approved description are public.
  await admin.from("descriptions").upsert({ event_id: e.id, status: "approved", approved_text: "A day at the lake.", approved_at: new Date().toISOString(), fields: {} });
});

test.afterAll(async () => {
  if (noteId) await admin.from("sugar_notes").delete().eq("id", noteId);
  for (const p of profilesBefore) await admin.from("profiles").update(p as never).eq("id", p.id);
  await admin.from("events").delete().eq("created_by", TEST_TAG).like("title", "Together E2E%");
  await admin.from("app_settings").upsert({ key: "appreciation", value: flagBefore as never });
});

test("Together is not in the app; only executives can present it", async ({ page, as }) => {
  await as(USERS.member);
  expect((await page.goto("/together"))?.status()).toBe(404);
  await page.goto("/sugar");
  await expect(page.getByTestId("present-together")).toHaveCount(0);
  await page.goto("/show/setup");
  await expect(page.getByTestId("show-start")).toHaveCount(0);

  await as(USERS.executive);
  await page.goto("/sugar");
  await page.getByTestId("present-together").click();
  await expect(page.getByTestId("show-start")).toBeVisible();
});

test("a hidden member's name is not in the public show data, but still counted", async ({ request, baseURL }) => {
  await admin.from("profiles").update({ visibility_quilt: "hidden", visibility_constellation: "hidden", visibility_screens: "hidden" }).eq("id", USERS.helper.id);
  try {
    const link = signShowLink({ ...DEFAULT_SHOW, window: "semester" }, Date.now(), secret());
    const res = await request.get(`${baseURL}/show/data?${link.url}`);
    expect(res.status()).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(USERS.helper.name);
    expect(text).not.toContain(USERS.helper.id);
    const events = JSON.parse(text).data.quilt as { event_id: string; contributors: { role: string }[] }[];
    expect(events.find((e) => e.event_id === eventId)!.contributors.filter((c) => c.role === "helper")).toHaveLength(2);
  } finally {
    await admin.from("profiles").update({ visibility_quilt: "public", visibility_constellation: "public", visibility_screens: "public" }).eq("id", USERS.helper.id);
  }
});

test("a public show link works without login and expires", async ({ browser, baseURL, as, page }) => {
  // An executive makes the link in the setup.
  await as(USERS.executive);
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
