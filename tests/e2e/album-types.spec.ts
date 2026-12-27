// The type of a series' photo albums (2026-12-27): what the app takes by itself, what the Events team sets, and how
// many albums that renames, said before saving.
import { USERS, admin, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

test("the Events team sets the type of a series' photo albums, and reads first how many it renames", async ({ page, as }) => {
  const name = `Ballet ${Math.random().toString(36).slice(2, 7)}`;
  const { data: category } = await admin.from("event_categories").select("id").eq("name", "Museums & Culture").single();
  const { data: series } = await admin.from("event_formats").insert({ name, category_id: category!.id }).select("id").single();
  const event = await createEvent({ title: name, starts_at: "2097-02-10T18:00:00Z", oc: USERS.oc, helpers: [] });
  try {
    await admin.from("events").update({ format_id: series!.id }).eq("id", event.id);
    const folder = `e2e-album-${event.id}`;
    await admin.from("event_photo_folders").upsert({ event_id: event.id, folder_id: folder, folder_url: `https://drive.google.com/drive/folders/${folder}`, app_named_id: folder }, { onConflict: "event_id" });
    await as(USERS.events);
    await page.goto("/team/events/formats");
    const row = page.getByTestId(`format-${name}`);
    await page.getByLabel("Search series").fill(name);
    await row.getByRole("button", { name }).first().click();
    await row.getByRole("button", { name: "Edit details" }).click();
    const form = row.locator("form");
    const type = form.getByLabel("Type of its photo albums");
    await expect(type.locator("option").first()).toHaveText("By itself: Culture");
    await expect(form.getByTestId("album-effect")).toHaveCount(0);
    await type.selectOption("Party");
    await expect(form.getByTestId("album-effect")).toHaveText("1 photo album in Drive may get another name.");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(row).toContainText("Named (Party)");
    expect((await admin.from("event_formats").select("album_type").eq("id", series!.id).single()).data!.album_type).toBe("Party");
  } finally {
    await admin.from("jobs").delete().eq("event_id", event.id);
    await admin.from("events").delete().eq("id", event.id);
    await admin.from("event_formats").delete().eq("id", series!.id);
  }
});
