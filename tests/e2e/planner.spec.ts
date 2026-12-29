// Planning a month (2026-12-29): the calendar with its ideas beside it, one side panel, and the series that comes along
// with an earlier event picked in the title – for the Events team and in the idea form.
import { USERS, admin, createCycle, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

test("an earlier event picked in the title brings its series; ideas are decided beside the calendar", async ({ page, as }) => {
  const tag = Math.random().toString(36).slice(2, 7);
  const [name, ideaTitle] = [`Kazoo choir ${tag}`, `Lampion parade ${tag}`];
  const { data: series } = await admin.from("event_formats").insert({ name, helpers_needed: 4, location: "Music hall" }).select("id").single();
  const past = await createEvent({ title: `${name} spring`, status: "completed", starts_at: "2026-05-05T18:30:00Z", oc: USERS.oc, helpers: [] });
  await admin.from("events").update({ format_id: series!.id }).eq("id", past.id);
  await admin.from("descriptions").upsert({ event_id: past.id, status: "published", published_at: "2026-05-01T10:00:00Z", approved_fields: { title: `${name} spring`, hook: "a night of kazoos", intro: "Bring yours." } });
  const cycle = await createCycle({ status: "planning" });
  const month = cycle.month.slice(0, 7);
  await admin.from("event_ideas").insert({ title: ideaTitle, pitch: "Lights along the river.", proposed_date: `${month}-10`, proposer_id: USERS.member.id, wants_to_oc: true });
  const planned = async (title: string) => (await admin.from("events").select("starts_at, helpers_needed, location, format_id, event_formats(name)").eq("cycle_id", cycle.id).eq("title", title).maybeSingle()).data;
  try {
    // The idea form: the title's list, then a title typed by hand.
    await as(USERS.member);
    await page.goto("/ideas#propose");
    const form = page.getByTestId("idea-form");
    await form.getByLabel("Title").fill(`kazoo ${tag}`);
    await page.getByTestId("title-suggestions").getByRole("option", { name: new RegExp(name) }).click();
    await expect(form.getByRole("combobox", { name: "Series" })).toHaveValue(name);
    await form.getByRole("button", { name: "It's something new" }).click();
    await expect(form.getByRole("combobox", { name: "Series" })).toHaveValue("New – it starts its own series");
    await form.getByLabel("Title").fill(name.toUpperCase());
    await expect(form.getByRole("combobox", { name: "Series" })).toHaveValue(name);

    // A day's "+": the date is there, the pick fills in the rest, what was typed stays.
    await as(USERS.events);
    await page.goto(`/team/events/cycles/${cycle.id}/schedule`);
    await page.getByTestId(`cal-day-${month}-20`).getByRole("button", { name: /^Add an event on/ }).click();
    const panel = page.getByTestId("event-panel");
    await panel.getByLabel("Helpers needed").fill("7");
    await panel.getByLabel("Title").fill(`kazoo ${tag}`);
    await panel.getByRole("option", { name: new RegExp(name) }).click();
    await expect(panel.getByRole("combobox", { name: "Series" })).toHaveValue(name);
    await expect(panel.getByLabel("Starts", { exact: true })).toHaveValue(`${month}-20T20:30`);
    await expect(panel.getByLabel("Helpers needed")).toHaveValue("7");
    await panel.getByRole("button", { name: "Add event" }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.getByTestId(`cal-event-${name}`)).toBeVisible();
    expect(await planned(name)).toMatchObject({ format_id: series!.id, helpers_needed: 7, location: "Music hall" });

    // An idea dropped on that day: it opens there, says what else is on, and is added only when confirmed.
    const from = (await page.getByTestId(`tray-idea-${ideaTitle}`).boundingBox())!;
    const to = (await page.getByTestId(`cal-day-${month}-20`).boundingBox())!;
    await page.mouse.move(from.x + 30, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y + 40, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
    await page.mouse.up();
    const idea = page.getByTestId("idea-panel");
    await expect(idea).toContainText("Lights along the river.");
    await expect(idea.getByLabel("Starts", { exact: true })).toHaveValue(`${month}-20T19:00`);
    await expect(idea.getByTestId("clashes")).toContainText(`Also that day: ${name}`);
    expect(await planned(ideaTitle)).toBeNull();
    await idea.getByRole("button", { name: "Add to schedule" }).click();
    await expect(idea).toHaveCount(0);
    await expect(page.getByTestId("idea-tray")).toHaveCount(0);
    expect(await planned(ideaTitle)).toMatchObject({ event_formats: { name: ideaTitle } });

    // Edited where it stands.
    await page.getByTestId(`cal-event-${ideaTitle}`).click();
    await panel.getByLabel("Starts", { exact: true }).fill(`${month}-21T18:00`);
    await panel.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId(`cal-day-${month}-21`)).toContainText(ideaTitle);
    await page.getByRole("button", { name: "List" }).click();
    await expect(page.getByTestId(`schedule-${ideaTitle}`)).toBeVisible();
  } finally {
    const { data: made } = await admin.from("events").select("id, format_id").eq("cycle_id", cycle.id);
    const ids = [past.id, ...(made ?? []).map((e) => e.id)];
    await admin.from("event_ideas").delete().eq("title", ideaTitle);
    await admin.from("jobs").delete().in("event_id", ids);
    await admin.from("events").delete().in("id", ids);
    await admin.from("planning_cycles").delete().eq("id", cycle.id);
    await admin.from("event_formats").delete().in("id", [series!.id, ...(made ?? []).flatMap((e) => (e.format_id ? [e.format_id] : []))]);
  }
});
