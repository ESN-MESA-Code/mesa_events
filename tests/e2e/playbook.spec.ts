import { USERS, admin, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

test("ticking a task leaves another task's draft untouched", async ({ as }) => {
  const event = await createEvent({ oc: USERS.oc });
  try {
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${event.id}/playbook?from=home`);
    await expect(oc.getByTestId("series-form")).toHaveCount(0);
    await expect(oc.getByRole("link", { name: /Set up in Description/ })).toHaveAttribute("href", `/events/${event.id}/description#series`);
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
