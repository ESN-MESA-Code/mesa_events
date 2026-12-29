// The text of a series (2026-12-27): saved from an event's description, offered to the next run, which gets the words
// but its own time, place and price, and has to fill in the gaps.
import { USERS, admin, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

test("a description becomes the series' text, and the next run starts from it", async ({ page, as }) => {
  const name = `Lake walk ${Math.random().toString(36).slice(2, 7)}`;
  const { data: series } = await admin.from("event_formats").insert({ name }).select("id").single();
  const first = await createEvent({ title: name, starts_at: "2097-03-10T09:00:00Z", oc: USERS.oc, helpers: [] });
  const next = await createEvent({ title: `${name} again`, starts_at: "2097-05-12T10:30:00Z", oc: USERS.oc, helpers: [] });
  try {
    await admin.from("events").update({ format_id: series!.id }).in("id", [first.id, next.id]);
    await admin.from("events").update({ location: "Tegernsee", price_cents: 500 }).eq("id", next.id);
    await admin.from("descriptions").insert({
      event_id: first.id,
      fields: { title: name, dateIso: "2097-03-10", time: "10:00", venue: "Old meadow", price: "99.00", hook: "a walk around the lake", intro: "Join us. It is lovely.", program: "Train at 08:12\nWalk", bring: "Water 💧", closing: "walk with you!" },
    });

    await as(USERS.comms);
    await page.goto(`/events/${first.id}/description`);
    await page.getByTestId("series-text-open").first().click();
    const dialog = page.getByTestId("series-text-dialog");
    await expect(dialog.getByLabel("Are you ready for …?")).toHaveValue("a walk around the lake");
    await expect(dialog.getByTestId("series-text-gaps")).toHaveText(/^No gaps/);
    await dialog.getByLabel("What will happen?").fill("Train at [fill in: train time]\nWalk");
    await expect(dialog.getByTestId("series-text-gaps")).toHaveText("1 gap for the next organisers: train time");
    await dialog.getByRole("button", { name: "Save the text" }).click();
    await expect(dialog).toBeHidden();

    await as(USERS.oc);
    await page.goto(`/events/${next.id}/description`);
    await expect(page.getByTestId("series-text-start")).toContainText(name);
    await page.getByRole("button", { name: `Use the ${name} text` }).click();
    await expect.poll(async () => (await admin.from("descriptions").select("fields").eq("event_id", next.id).maybeSingle()).data?.fields ?? null).toMatchObject({
      hook: "a walk around the lake",
      program: "Train at [fill in: train time]\nWalk",
      title: `${name} again`,
      dateIso: "2097-05-12",
      time: "12:30",
      venue: "Tegernsee",
      price: "5.00",
    });
    await page.getByTestId("stage-program").click();
    await expect(page.getByText("Fill in what is new this time: train time.").first()).toBeVisible();
    // The OC of an event does not change what everybody starts from.
    await expect(page.getByTestId("series-text-open")).toHaveCount(0);

    // Comms finds the series from its own page and changes the text there; the series itself is the Events team's.
    await as(USERS.comms);
    await page.goto("/team/comms");
    await page.getByTestId("comms-tabs").getByRole("link", { name: "Series texts" }).click();
    await page.getByLabel("Search series").fill(name);
    const theirs = page.getByTestId(`format-${name}`);
    await theirs.getByRole("button", { name }).first().click();
    await expect(theirs.getByRole("button", { name: /Edit details|Merge|Hide|Move/ })).toHaveCount(0);
    await expect(page.getByTestId("sorting-tabs")).toHaveCount(0);
    await theirs.getByRole("button", { name: "Edit text" }).click();
    await theirs.getByLabel("Intro").fill("Join us at the lake.");
    await theirs.getByRole("button", { name: "Replace the text" }).click();
    await expect(theirs).toContainText("Join us at the lake.");

    await as(USERS.events);
    await page.goto("/team/events/formats");
    const row = page.getByTestId(`format-${name}`);
    // Found by a word of its name and by what it still lacks.
    await page.getByLabel("Search series").fill(name);
    await expect(page.getByTestId("format-list").getByRole("listitem")).toHaveCount(1);
    await page.getByLabel("Which series").selectOption("notext");
    await expect(page.getByText("No series found")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByLabel("Search series").fill(name);
    await row.getByRole("button", { name }).first().click();
    await expect(row).toContainText("To fill in each time: train time");
    await row.getByRole("button", { name: "Edit text" }).click();
    await expect(row.getByLabel("What will happen?")).toHaveValue("Train at [fill in: train time]\nWalk");
    await row.getByRole("button", { name: "Remove" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(row.getByRole("button", { name: "Write a text" })).toBeVisible();
  } finally {
    await admin.from("jobs").delete().in("event_id", [first.id, next.id]);
    await admin.from("events").delete().in("id", [first.id, next.id]);
    await admin.from("event_formats").delete().eq("id", series!.id);
  }
});

test("after the approval Comms is asked whether the next runs start from the new text", async ({ page, as }) => {
  const name = `Boat trip ${Math.random().toString(36).slice(2, 7)}`;
  const words = { hook: "a boat trip", intro: "Join us. It is lovely.", program: "Boat at [fill in: boat time]\nWalk", bring: "Water 💧", closing: "see you!" };
  const { data: series } = await admin.from("event_formats").insert({ name }).select("id").single();
  await admin.from("event_series_texts").insert({ format_id: series!.id, fields: words, updated_at: "2026-01-01T00:00:00Z" });
  const event = await createEvent({ title: name, starts_at: "2097-03-10T09:00:00Z", oc: USERS.oc, helpers: [] });
  const approve = (fields: object, at: string) => admin.from("descriptions").upsert({ event_id: event.id, fields: { ...words, title: name, dateIso: "2097-03-10", time: "10:00", ...fields }, status: "approved", approved_at: at }, { onConflict: "event_id" });
  try {
    await admin.from("events").update({ format_id: series!.id }).eq("id", event.id);
    const question = page.getByTestId("series-text-question");
    await as(USERS.comms);

    // Only the gap was filled in: nothing to ask.
    await approve({ program: "Boat at 08:12\nWalk" }, "2026-02-01T10:00:00Z");
    await page.goto(`/events/${event.id}/description`);
    await expect(page.getByTestId("series-text-open")).toBeVisible();
    await expect(question).toHaveCount(0);

    // Other words: asked, and "keep" is remembered.
    await approve({ program: "Boat at 08:12\nSwim" }, "2026-02-02T10:00:00Z");
    await page.reload();
    await expect(question).toContainText("It differs from the text of the series: What will happen?");
    await question.getByRole("button", { name: "Keep the old one" }).click();
    await expect(question).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("series-text-open")).toBeVisible();
    await expect(question).toHaveCount(0);

    // Approved again: asked again; the gap is back in the new text.
    await approve({ program: "Boat at 08:12\nSwim" }, "2096-02-03T10:00:00Z");
    await page.reload();
    await question.getByRole("button", { name: "Compare and use" }).click();
    const dialog = question.getByTestId("series-text-dialog");
    await expect(dialog.getByTestId("series-text-changes")).toContainText("Swim");
    await expect(dialog.getByLabel("What will happen?")).toHaveValue("Boat at [fill in: boat time]\nSwim");
    await dialog.getByRole("button", { name: "Replace the text" }).click();
    await expect(question).toHaveCount(0);
    expect((await admin.from("event_series_texts").select("fields").eq("format_id", series!.id).single()).data!.fields).toMatchObject({ program: "Boat at [fill in: boat time]\nSwim" });

    // The OC does not decide it.
    await admin.from("event_series_texts").update({ fields: words, updated_at: "2026-01-01T00:00:00Z" }).eq("format_id", series!.id);
    await as(USERS.oc);
    await page.goto(`/events/${event.id}/description`);
    await expect(page.getByTestId("description-status")).toBeVisible();
    await expect(question).toHaveCount(0);
  } finally {
    await admin.from("jobs").delete().eq("event_id", event.id);
    await admin.from("events").delete().eq("id", event.id);
    await admin.from("event_formats").delete().eq("id", series!.id);
  }
});
