// Every event is in a series (2026-12-29): the form says which one, the page lists those with one event apart, and events
// are moved and merged there with a picker that is searched by typing.
import { USERS, admin, createCycle, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

test("a new event says which series it joins or starts; the Events team moves and merges on the series page", async ({ page, as }) => {
  const tag = Math.random().toString(36).slice(2, 7);
  const [choir, walk] = [`Choir ${tag}`, `Lantern walk ${tag}`];
  const make = async (n: string) => (await admin.from("event_formats").insert({ name: n }).select("id").single()).data!.id;
  const [choirId, walkId] = [await make(choir), await make(walk)];
  const cycle = await createCycle({ status: "planning" });
  const events: string[] = [];
  for (const [title, format, day] of [[choir, choirId, "03"], [`${choir} again`, choirId, "04"], [`Walk of the lanterns ${tag}`, choirId, "05"], [walk, walkId, "06"]] as const) {
    const e = await createEvent({ title, starts_at: `2097-03-${day}T18:00:00Z`, oc: USERS.oc, helpers: [] });
    await admin.from("events").update({ format_id: format }).eq("id", e.id);
    events.push(e.id);
  }
  try {
    await as(USERS.events);
    // The form: the same name joins, a similar one is asked about, any other starts its own.
    await page.goto(`/team/events/cycles/${cycle.id}/schedule`);
    await page.getByRole("button", { name: "Add an event", exact: true }).click();
    const hint = page.getByTestId("series-hint");
    const title = page.getByLabel("Title", { exact: true });
    await title.fill(choir);
    await title.press("Tab"); // closes the list of earlier events
    await expect(hint).toHaveText(`Joins the series ${choir}.`);
    await title.fill(`Lantern stroll ${tag}`);
    await title.press("Tab");
    await expect(hint).toContainText("Is it one of these?");
    await expect(hint).toContainText(`If not, it starts the new series “Lantern stroll ${tag}”.`);
    await hint.getByRole("button", { name: walk }).click();
    await expect(page.getByRole("combobox", { name: "Series" })).toHaveValue(new RegExp(walk));

    // The page: one event so far is listed apart, a search opens it.
    await page.goto("/team/events/formats");
    await expect(page.getByRole("button", { name: /^Only one event so far/ })).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId(`format-${walk}`)).toHaveCount(0);
    await page.getByLabel("Search series").fill(tag);
    await expect(page.getByTestId(`format-${choir}`)).toBeVisible();
    const single = page.getByTestId("single-series");
    await expect(single.getByTestId(`format-${walk}`)).toBeVisible();
    await expect(single.getByTestId(`format-${choir}`)).toHaveCount(0);

    // Two tabs; what has no category is found in the category filter.
    await expect(page.getByTestId("sorting-tabs").getByRole("link")).toHaveText(["Series", "Categories"]);
    const category = page.getByLabel("Category", { exact: true });
    await category.selectOption("none");
    await expect(category.locator("option:checked")).toHaveText(/^No category/);
    await expect(page.getByTestId(`format-${choir}`)).toBeVisible();

    // Moved: found by typing, by keyboard.
    const row = page.getByTestId(`format-${choir}`);
    await row.getByRole("button", { name: choir }).first().click();
    await row.getByRole("button", { name: new RegExp(`^Move Walk of the lanterns ${tag}`) }).click();
    const picker = row.getByTestId("move-event").getByRole("combobox");
    await picker.click();
    const rows = page.getByRole("listbox", { name: "Series" }).getByRole("option");
    await expect(rows.first()).toHaveText("A series of its own");
    await picker.fill(`walk ${tag}`);
    await expect(rows).toHaveCount(1);
    await picker.press("Enter");
    await row.getByTestId("move-event").getByRole("button", { name: "Move" }).click();
    await expect.poll(async () => (await admin.from("events").select("format_id").eq("id", events[2]!).single()).data!.format_id).toBe(walkId);
    // Two events: no longer apart.
    await expect(page.getByTestId("format-list").first().getByTestId(`format-${walk}`)).toBeVisible();
    await expect(page.getByTestId("single-series")).toHaveCount(0);
  } finally {
    await admin.from("jobs").delete().in("event_id", events);
    await admin.from("events").delete().in("id", events);
    await admin.from("planning_cycles").delete().eq("id", cycle.id);
    await admin.from("event_formats").delete().in("id", [choirId, walkId]);
  }
});

test("a series with one event that looks like another one offers to merge them", async ({ page, as }) => {
  const tag = Math.random().toString(36).slice(2, 7);
  const [into, from] = [`Glockenspiel${tag}`, `Glockenspiel${tag} concert`];
  const make = async (n: string) => (await admin.from("event_formats").insert({ name: n }).select("id").single()).data!.id;
  const [intoId, fromId] = [await make(into), await make(from)];
  const e = await createEvent({ title: from, starts_at: "2097-03-07T18:00:00Z", oc: USERS.oc, helpers: [] });
  await admin.from("events").update({ format_id: fromId }).eq("id", e.id);
  try {
    await as(USERS.events);
    await page.goto("/team/events/formats");
    await page.getByLabel("Search series").fill(from);
    const row = page.getByTestId(`format-${from}`);
    await row.getByRole("button", { name: from }).first().click();
    await expect(row.getByTestId("looks-like")).toContainText(`Looks like ${into}`);
    await row.getByRole("button", { name: "Merge them" }).click();
    await expect(row.getByRole("combobox")).toHaveValue(into);
    await row.getByRole("button", { name: "Merge", exact: true }).click();
    await expect.poll(async () => (await admin.from("event_formats").select("active, merged_into").eq("id", fromId).single()).data).toEqual({ active: false, merged_into: intoId });
    expect((await admin.from("events").select("format_id").eq("id", e.id).single()).data!.format_id).toBe(intoId);
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
    await admin.from("event_formats").delete().in("id", [fromId, intoId]);
  }
});
