// The final review before production (2026-12-26): pages that scrolled
// sideways on phones, an event that gets a new date, HR's internal events,
// and what happens without a connection.
import { USERS, admin, createCycle, createEvent, daysFromNow, hoursFromNow } from "../helpers/local";
import { isoToBerlinInput } from "@/lib/dates";
import { expect, runJobs, test } from "./fixtures";

const events: string[] = [];
const cycles: string[] = [];
test.afterAll(async () => {
  if (events.length) await admin.from("events").delete().in("id", events);
  if (cycles.length) await admin.from("planning_cycles").delete().in("id", cycles);
});
const made = <T extends { id: string }>(ev: T) => (events.push(ev.id), ev);

test("no page of a month, a team or a member scrolls sideways on a phone", async ({ as }) => {
  const cycle = await createCycle({ status: "allocated" });
  cycles.push(cycle.id);
  made(await createEvent({ title: "A quite long event title with an Eisstockschützenverein in it", cycle_id: cycle.id, status: "scheduled", starts_at: `${cycle.month.slice(0, 8)}12T18:00:00Z`, oc: USERS.oc, helpers: [USERS.helper] }));
  const month = `/team/events/cycles/${cycle.id}`;
  const visits = {
    events: [`${month}/dates`, `${month}/ideas`, `${month}/schedule`, `${month}/form`, `${month}/roster`, `${month}/descriptions`, `${month}/hand-in`, "/team/events", "/team/events/big", "/team/events/formats", "/team/shared"],
    finance: ["/team/finance", "/team/finance/claims", "/team/finance/budgets", "/team/finance/cash", "/team/finance/policies"],
    hr: ["/team/internal", "/team/internal/rooms", "/team/internal/activity", "/team/internal/roster", "/team/internal/events"],
    comms: ["/team/comms", "/team/comms/pretix", "/team/comms/todo", "/team/esn-activities"],
    admin: ["/admin"],
    member: ["/", "/me", "/calendar", "/ideas", "/volunteer", "/volunteer/duties", "/me/reimbursements", "/academy"],
  } as const;
  for (const [who, paths] of Object.entries(visits)) {
    const page = await as(USERS[who as keyof typeof visits]);
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${who} ${path}`).toBeLessThanOrEqual(0);
    }
  }
});

test("on a phone the calendar panel is not under the tab bar: its button works", async ({ as }) => {
  const page = await as(USERS.member);
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto("/calendar");
  const panel = page.getByTestId("calendar-subscribe").filter({ visible: true });
  await panel.getByRole("button", { name: "Subscribe" }).click();
  await panel.getByRole("button", { name: /Get my calendar link|Make a new link/ }).click({ timeout: 5_000 });
  await expect(panel.getByTestId("feed-url")).toHaveValue(/\/api\/calendar\/mesa_cal_/);
  await panel.getByRole("button", { name: "Turn off" }).click({ timeout: 5_000 });
  await page.getByTestId("confirm-yes").click();
  await expect(panel.getByTestId("feed-url")).toHaveCount(0);
});

test("the Events team gives a confirmed event a new time: the team is told, the description says it is out of date", async ({ as, baseURL }) => {
  const ev = made(await createEvent({ title: `Moving quiz ${Date.now()}`, starts_at: daysFromNow(9), oc: USERS.oc, helpers: [USERS.helper] }));
  await admin.from("events").update({ chat_space_name: `spaces/E2E${ev.id.slice(0, 8)}`, chat_space_url: "https://chat.google.com/room/E2E", chat_space_requested_at: new Date().toISOString() }).eq("id", ev.id);
  await admin.from("fake_chat_spaces").insert({ name: `spaces/E2E${ev.id.slice(0, 8)}`, display_name: "old", request_id: `e2e-${ev.id}` });
  const old = isoToBerlinInput(ev.starts_at);
  await admin.from("descriptions").insert({ event_id: ev.id, fields: { title: ev.title, dateIso: old.slice(0, 10), time: old.slice(11) } });

  // The OC cannot.
  const page = await as(USERS.oc);
  await page.goto(`/events/${ev.id}`);
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await expect(page.getByTestId("move-event")).toHaveCount(0);

  await as(USERS.events);
  await page.goto(`/events/${ev.id}`);
  await page.getByTestId("move-event").getByRole("button", { name: "Change date or time…" }).click();
  const to = `${isoToBerlinInput(daysFromNow(10)).slice(0, 10)}T20:15`;
  await page.getByLabel("Starts").fill(to);
  await page.getByLabel("Ends (optional)").fill(to.replace("20:15", "20:00"));
  await page.getByRole("button", { name: "Move it" }).click();
  await expect(page.getByTestId("move-event-form")).toContainText("The end must be after the start.");
  await page.getByLabel("Ends (optional)").fill(to.replace("20:15", "23:00"));
  await page.getByRole("button", { name: "Move it" }).click();
  await expect(page.getByRole("dialog").or(page.getByRole("alertdialog"))).toContainText("The team is told in the Chat space");
  await page.getByTestId("confirm-yes").click();
  await expect(page.getByTestId("move-event")).toContainText("20:15");

  await admin.from("jobs").update({ run_after: new Date(Date.now() - 1000).toISOString() }).eq("idempotency_key", `chat.event_changed:${ev.id}`);
  await runJobs(baseURL!);
  const { data: told } = await admin.from("fake_chat_messages").select("text").eq("space", `spaces/E2E${ev.id.slice(0, 8)}`).like("text", "⏰%");
  expect(told).toHaveLength(1);
  expect(told![0].text).toContain("20:15");
  expect(told![0].text).toContain(`<users/${USERS.helper.email}>`);

  await as(USERS.oc);
  await page.goto(`/events/${ev.id}/description?stage=basics`);
  const notice = page.getByTestId("date-mismatch");
  await expect(notice).toContainText("20:15");
  await notice.getByRole("button").click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("preview")).toContainText("20:15");
});

test("HR cancels its own internal event and removes a draft", async ({ as }) => {
  const make = async (title: string, status: "confirmed" | "draft") => {
    const ev = made(await createEvent({ title: `${title} ${Date.now()}`, status, starts_at: daysFromNow(12), oc: status === "confirmed" ? USERS.oc : null }));
    await admin.from("events").update({ audience: "members" }).eq("id", ev.id);
    return ev;
  };
  const party = await make("Members' party", "confirmed");
  const draft = await make("Members' draft", "draft");
  const page = await as(USERS.hr);
  await page.goto(`/events/${party.id}`);
  await page.getByRole("button", { name: "Cancel the event…" }).click();
  await page.getByTestId("cancel-event-form").getByRole("button", { name: "Cancel the event" }).click();
  await page.getByTestId("confirm-yes").click();
  await expect(page.getByTestId("cancelled-banner")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reopen the event" })).toBeVisible();

  await page.goto(`/team/internal/events/${draft.id}`);
  await page.getByTestId("track-remove").click();
  await page.getByTestId("confirm-yes").click();
  await expect(page).toHaveURL(/\/team\/internal\/events$/);
  await expect(page.getByText(draft.title)).toHaveCount(0);
  expect((await admin.from("events").select("status").eq("id", draft.id).single()).data!.status).toBe("dropped");
});

test("without a connection: a button says so and the page stays; the attendance form does not call the link wrong", async ({ as, browser, baseURL }) => {
  const ev = made(await createEvent({ title: `Offline ${Date.now()}`, starts_at: hoursFromNow(0.5), oc: USERS.oc, helpers_needed: 3 }));
  const page = await as(USERS.member);
  await page.goto(`/events/${ev.id}`);
  await page.getByRole("button", { name: /Claim a helper slot/ }).click();
  await page.context().setOffline(true);
  await page.getByTestId("confirm-yes").click();
  await expect(page.getByText("This did not reach MESA.", { exact: false })).toBeVisible();
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await page.context().setOffline(false);

  const { data: list } = await admin.from("attendance_lists").select("public_token").eq("event_id", ev.id).single();
  const guest = await browser.newContext({ baseURL });
  const form = await guest.newPage();
  await form.route("**/rest/v1/rpc/get_public_event", (r) => r.abort());
  await form.goto(`/event/${list!.public_token}`);
  // The client tries a few times before it gives up.
  await expect(form.getByRole("heading", { name: "No connection" })).toBeVisible({ timeout: 30_000 });
  await form.unroute("**/rest/v1/rpc/get_public_event");
  await form.getByRole("button", { name: "Try again" }).click();
  await expect(form.getByRole("heading", { name: ev.title })).toBeVisible();
  // The labels belong to their fields.
  await form.getByLabel(/^First name/).fill("Ana");
  await form.getByLabel(/^Last name/).fill("Costa");
  await form.getByLabel(/^Nationality/).fill("Portugal");
  await form.getByLabel("LMU", { exact: true }).check();
  await form.getByLabel("Erasmus+", { exact: true }).check();
  await form.getByLabel("Yes", { exact: true }).check();
  await form.getByLabel(/I accept the participation terms/).check();
  await form.route("**/rest/v1/rpc/sign_in", (r) => r.abort());
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(form.getByText("you are not on the list yet", { exact: false })).toBeVisible({ timeout: 30_000 });
  await expect(form.getByLabel(/^First name/)).toHaveValue("Ana");
  await form.unroute("**/rest/v1/rpc/sign_in");
  await form.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(form.getByText("has been recorded", { exact: false })).toBeVisible();
  await guest.close();
});

test("by keyboard: past the bar in one press, and the focus comes back from the idea dialog", async ({ as }) => {
  const page = await as(USERS.member);
  await page.goto("/ideas");
  await expect(page.locator("h1").first()).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();

  const propose = page.locator('a[href="#propose"]').first();
  await propose.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(propose).toBeFocused();
});
