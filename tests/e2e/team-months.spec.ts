// Comms and Events one month at a time (brief 2026-10-29, C): switching
// months (arrows, list, remembered choice), the stage filters with counts,
// the inline actions (Review, Set up pretix – round 2026-11-03; reminders
// are automatic), late as a mark, each event's advertising to-dos (round
// 2026-12-19), the phone track, and the Events page's month with its events.
import { USERS, admin, createEvent, hoursFromNow, TEST_TAG } from "../helpers/local";
import { expect, freshMonth, test } from "./fixtures";

const fields = (title: string) => ({
  title,
  dateIso: "2045-01-10",
  time: "19:00",
  venue: "Shamrock Munich, Trautenwolfstraße 6, 80802 Munich",
  price: "free",
  hook: "a test",
  intro: "A test event. Nothing more.",
  program: "Testing",
  bring: "Nothing",
  closing: "see you",
  esnType: "10",
  esnObjectives: "413,426",
  esnGoal: "Bring internationals and locals together.",
});

test("Comms: a month by stage, filters, inline actions, switching months", async ({ page, as }) => {
  const month = freshMonth();
  const other = `${Number(month.slice(0, 4)) + 1}${month.slice(4)}`;
  const tag = Math.random().toString(36).slice(2, 7);
  const day = (m: string, d: number) => `${m}-${String(d).padStart(2, "0")}T18:00:00Z`;
  const { data: cycles } = await admin
    .from("planning_cycles")
    .insert([
      // The deadline has passed: undone descriptions are late.
      { month: `${month}-01`, status: "confirmed", description_deadline: hoursFromNow(-2), created_by: TEST_TAG },
      { month: `${other}-01`, status: "confirmed", created_by: TEST_TAG },
    ])
    .select("id, month");
  const cycleOf = (m: string) => cycles!.find((c) => c.month.startsWith(m))!.id;
  const ev = async (title: string, status: string | null, d: number, m = month) => {
    const e = await createEvent({ title: `${title} ${tag}`, cycle_id: cycleOf(m), starts_at: day(m, d), oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 1 });
    if (status) await admin.from("descriptions").upsert({ event_id: e.id, status, fields: fields(e.title), approved_fields: fields(e.title), ...(status === "approved" || status === "published" ? { approved_text: `${e.title} – approved text` } : {}), ...(status === "published" ? { published_at: new Date().toISOString() } : {}) });
    return e;
  };
  const review = await ev("Review me", "submitted", 10);
  // Approved: in the Chat space by itself (round 2026-11-03) – next is pretix.
  const approved = await ev("Approved one", "approved", 11);
  await admin.from("events").update({ chat_space_requested_at: new Date().toISOString(), chat_space_name: `spaces/FAKEMONTH${tag.toUpperCase()}` }).eq("id", approved.id);
  // Submitted once, sent back: late, but not cancelled at the deadline (never-submitted ones are, round 2026-10-30).
  const late = await ev("Late one", "changes_requested", 12);
  await admin.from("descriptions").update({ submitted_at: hoursFromNow(-30) }).eq("event_id", late.id);
  const pretixOne = await ev("Pretix one", "published", 13);
  const planned = await ev("Planned one", "published", 14);
  const waiting = await ev("Waiting one", "published", 15);
  // pretix set up for two (a field on the event since round 2026-12-19); one has an advertising to-do.
  for (const e of [planned, waiting]) await admin.from("events").update({ pretix_url: `https://pretix.eu/esnmesa/${e.id.slice(0, 8)}/`, pretix_slug: e.id.slice(0, 8) }).eq("id", e.id);
  await admin.from("comms_todos").insert({ event_id: planned.id, what: "Instagram story", assignee_email: USERS.comms.email, due_at: hoursFromNow(24) });
  const nextYear = await ev("Next year", "submitted", 5, other);

  await as(USERS.comms);
  await page.goto(`/team/comms?month=${month}`);
  await expect(page.getByTestId("comms-progress")).toHaveText("5 of 6 descriptions in · 2 of 6 upcoming on pretix");
  // Needs Comms (default): review, pretix (two), the late one – not the ones waiting for their event.
  const rows = page.getByTestId("comms-rows");
  await expect(page.getByTestId("filter-needs")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("filter-needs")).toContainText("4");
  await expect(page.getByTestId("filter-review")).toContainText("In review 1");
  await expect(page.getByTestId("filter-pretix")).toContainText("pretix to set up 2");
  await expect(page.getByTestId("filter-advertise")).toHaveCount(0);
  await expect(page.getByTestId("filter-waiting")).toContainText("Waiting for the event 2");
  await expect(page.getByTestId("filter-publish")).toHaveCount(0);
  await expect(rows.locator("> li")).toHaveCount(4);
  await expect(rows).not.toContainText(waiting.title);
  const row = (id: string) => page.getByTestId(`comms-row-${id}`);
  await expect(row(late.id)).toContainText("late");
  await expect(row(review.id).locator('[aria-current="step"]')).toHaveText(/In review$/);
  await expect(row(review.id).getByRole("link", { name: "Review", exact: true })).toHaveAttribute("href", `/events/${review.id}/description?from=comms`);
  // The track: approved is done, then pretix; no Publish button, no ESN Activities.
  await expect(row(approved.id).locator('[aria-current="step"]')).toHaveText(/pretix page$/);
  await expect(row(approved.id).getByRole("button", { name: "Publish" })).toHaveCount(0);
  await expect(row(approved.id).getByTestId("stage-track")).not.toContainText("ESN Activities");
  await expect(row(pretixOne.id).getByRole("link", { name: "Set up pretix", exact: true })).toHaveAttribute("href", `/team/comms/pretix?event=${pretixOne.id}#pretix-${pretixOne.id}`);
  // Each row lists the event's advertising to-dos, or says nothing is planned (round 2026-12-19).
  await expect(row(pretixOne.id).getByTestId("row-todos")).toContainText("nothing planned yet");
  await expect(row(pretixOne.id).getByTestId("row-plan")).toHaveAttribute("href", `/team/comms/todo?event=${pretixOne.id}`);

  // No reminder button: the OC is reminded automatically (round 2026-11-03).
  await expect(row(late.id).getByTestId("row-action")).toHaveText("The OC writes it – reminded automatically");
  await page.getByTestId("filter-waiting").click();
  await expect(rows).toContainText(waiting.title);
  await expect(row(waiting.id)).toContainText("Ready – the event is on");
  await expect(row(planned.id).getByTestId("row-todos")).toContainText("Instagram story");
  await expect(page).toHaveURL(new RegExp(`month=${month}&show=waiting`));

  // Switching months: the arrow, the list; the choice is remembered.
  await page.getByTestId("month-arrow-next").click();
  await expect(page).toHaveURL(new RegExp(`month=${other}`));
  await expect(page.getByTestId("comms-rows")).toContainText(nextYear.title);
  await page.getByLabel("Month", { exact: true }).selectOption(month);
  await expect(page).toHaveURL(new RegExp(`month=${month}`));
  await page.goto("/team/comms");
  // The remembered month is the one shown; the address only gets ?month= when it is not the month the page opens on anyway.
  await expect(page.getByLabel("Month", { exact: true })).toHaveValue(month);

  // Phones: the track is the current stage and "n of 5"; nothing scrolls sideways.
  await as(USERS.comms);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/team/comms?month=${month}&show=all`);
  await expect(row(review.id).getByTestId("stage-compact")).toHaveText("In review 2 of 5");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await admin.from("fake_chat_messages").delete().like("text", `%${tag}%`);
});

test("Events: the month's overview, every month's open steps, planning a new month", async ({ page, as }) => {
  const month = freshMonth();
  const tag = Math.random().toString(36).slice(2, 7);
  const { data: cycle } = await admin.from("planning_cycles").insert({ month: `${month}-01`, status: "confirmed", created_by: TEST_TAG }).select("id").single();
  const short = await createEvent({ title: `Short ${tag}`, cycle_id: cycle!.id, starts_at: `${month}-08T18:00:00Z`, oc: USERS.oc, helpers: [], helpers_needed: 2 });
  const full = await createEvent({ title: `Full ${tag}`, cycle_id: cycle!.id, starts_at: `${month}-09T18:00:00Z`, oc: USERS.oc, helpers: [USERS.helper], helpers_needed: 1 });
  await admin.from("descriptions").upsert({ event_id: full.id, status: "submitted" });

  // ?month= opens the month on its current step's tab (round 2026-11-03).
  await as(USERS.events);
  await page.goto(`/team/events?month=${month}`);
  await page.waitForURL(new RegExp(`/team/events/cycles/${cycle!.id}/descriptions$`));
  await expect(page.getByTestId("cycle-stepper").locator('[aria-current="step"]')).toHaveText(/Descriptions\s*by \d+ \w+$/);
  await expect(page.getByTestId(`month-event-${short.id}`).getByTestId("staffing")).toHaveText(`OC ${USERS.oc.name} · 0/2 helpers`);
  await expect(page.getByTestId(`month-event-${full.id}`).getByTestId("description")).toHaveText("Description: Waiting for Comms review");
  await expect(page.getByTestId("cycle-descriptions").locator("li")).toHaveCount(2);
  await expect(page.getByTestId("descriptions-oc")).toContainText(short.title);
  await expect(page.getByTestId("descriptions-comms")).toContainText(full.title);
  // The Events page lists the open step of every month.
  await page.goto("/team/events");
  await expect(page.getByTestId(`todo-${month}-descriptions`)).toContainText("Set the deadline");

  // The Board reads the month, without planning (round 2026-12-19: not every executive).
  await as(USERS.board);
  await page.goto(`/team/events?month=${month}`);
  await expect(page.getByTestId("cycle-descriptions")).toContainText(full.title);
  await page.goto("/team/events");
  await expect(page.getByRole("link", { name: "+ Plan a new month" })).toHaveCount(0);

  // Planning the next month starts from the Events page.
  await as(USERS.events);
  await page.goto("/team/events");
  await page.getByRole("link", { name: "+ Plan a new month" }).click();
  await expect(page.getByTestId("new-cycle")).toBeVisible();
  await expect(page.getByLabel("New cycle: events in")).toBeVisible();
});

test("Comms' advertising to-dos: add one for an event, tick it off (round 2026-12-19)", async ({ page, as }) => {
  const tag = Math.random().toString(36).slice(2, 7);
  const e = await createEvent({ title: `To-do event ${tag}`, status: "scheduled", starts_at: hoursFromNow(24 * 5), oc: USERS.oc });
  try {
    await as(USERS.comms);
    // From the event's row ("+ Plan"): the form opens with the event chosen.
    await page.goto(`/team/comms/todo?event=${e.id}`);
    const form = page.getByTestId("todo-form");
    await expect(form.getByLabel("Event")).toHaveValue(e.id);
    await form.getByLabel("What and where").fill(`Telegram post ${tag}`);
    await form.getByRole("button", { name: "Add" }).click();
    const item = page.getByTestId("todo-open").getByTestId("todo-row").filter({ hasText: `Telegram post ${tag}` });
    await expect(item).toContainText(e.title);
    await item.getByTestId("todo-check").check();
    await expect(page.getByTestId("todo-done").getByTestId("todo-row").filter({ hasText: `Telegram post ${tag}` })).toBeVisible();
    expect((await admin.from("comms_todos").select("done_by").eq("event_id", e.id).single()).data).toEqual({ done_by: USERS.comms.email });
    // Events reads the list but cannot add.
    await as(USERS.events);
    await page.goto("/team/comms/todo");
    await expect(page.getByTestId("todo-add")).toHaveCount(0);
  } finally {
    await admin.from("events").delete().eq("id", e.id);
  }
});
