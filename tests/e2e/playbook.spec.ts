import { USERS, admin, createEvent, hoursFromNow } from "../helpers/local";
import { expect, test } from "./fixtures";

test("ticking a task leaves another task's draft untouched", async ({ as }) => {
  const event = await createEvent({ oc: USERS.oc });
  try {
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${event.id}/playbook?from=home`);
    await expect(oc.getByTestId("series-form")).toHaveCount(0);
    await expect(oc.getByRole("link", { name: /Choose it/ })).toHaveCount(0);
    const list = oc.getByTestId("checklist");
    for (const task of ["Book room", "Confirm helpers"]) {
      await list.getByRole("button", { name: "Add task" }).click();
      await list.getByLabel("Task", { exact: true }).fill(task);
      await list.getByRole("button", { name: "Save" }).click();
      await expect(list.getByLabel(`Done: ${task}`)).toBeVisible();
    }
    await list.getByRole("button", { name: "Edit Book room" }).click();
    const draft = list.getByLabel("Task", { exact: true });
    await draft.fill("Unfinished change");
    await list.getByLabel("Done: Confirm helpers").click();
    await expect(list.getByText("1 completed", { exact: true })).toBeVisible();
    await expect(draft).toHaveValue("Unfinished change");
    await list.getByRole("button", { name: "Cancel" }).click();
    await oc.reload();
    await expect(list.getByLabel("Done: Book room")).toBeVisible();
    await list.getByText("1 completed", { exact: true }).click();
    await expect(list.getByLabel("Done: Confirm helpers")).toBeChecked();
  } finally {
    await admin.from("events").delete().eq("id", event.id);
  }
});

test("a note goes from one event to the next with the checklist, marked until somebody changes it", async ({ as }) => {
  const title = `Notes night ${Date.now()}x`;
  const before = await createEvent({ title, starts_at: hoursFromNow(-48), oc: USERS.volunteer1 });
  const event = await createEvent({ title, starts_at: hoursFromNow(24 * 9), oc: USERS.oc });
  const written = async () => (await admin.from("event_playbooks").select("notes, prep").eq("event_id", event.id).single()).data;
  try {
    await admin.from("event_playbooks").insert({ event_id: before.id, notes: "Key at the front desk.", prep: [{ task: "Book room", lead_days: 7, done: true }] });
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${event.id}/playbook`);
    const offer = oc.getByTestId("take-over");
    await expect(offer).toContainText("1 task and a note.");
    await expect(offer).toContainText("Key at the front desk.");
    await offer.getByRole("button", { name: "Copy checklist" }).click();
    const notes = oc.getByTestId("playbook-notes");
    await expect(notes.getByTestId("notes-text")).toHaveText("Key at the front desk.");
    await expect(notes.getByTestId("notes-from")).toContainText(title);

    // Ticking a task leaves a half-written note alone.
    await notes.getByRole("button", { name: "Edit notes" }).click();
    await notes.getByLabel("Notes", { exact: true }).fill("Key at the bar now.");
    await oc.getByLabel("Done: Book room").click();
    await expect(oc.getByText("1 completed", { exact: true })).toBeVisible();
    await expect(notes.getByLabel("Notes", { exact: true })).toHaveValue("Key at the bar now.");
    expect((await written())!.notes).toBe("Key at the front desk.");
    await notes.getByRole("button", { name: "Save" }).click();
    await expect(notes.getByTestId("notes-text")).toHaveText("Key at the bar now.");
    await expect(notes.getByTestId("notes-from")).toHaveCount(0);
    expect(await written()).toMatchObject({ notes: "Key at the bar now.", prep: [{ done: true }] });

    // The earlier event keeps its own, and its readers see it.
    const member = await as(USERS.member);
    await member.goto(`/events/${before.id}/playbook`);
    await expect(member.getByTestId("own-playbook")).toContainText("Key at the front desk.");
  } finally {
    await admin.from("events").delete().in("id", [before.id, event.id]);
  }
});
