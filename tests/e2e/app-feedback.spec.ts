// Feedback on the app (round 2026-12-20): a member sends a wish from the
// header's Feedback button on any page; IT sees it on the Admin page with
// the member's name, position, the page they were on and the message, and
// ticks it off.
import { USERS, admin, expect, test } from "./fixtures";

test("a member sends feedback; IT reads it on the Admin page", async ({ page, as }) => {
  const text = `E2E feedback ${Date.now()}: a dark mode would be lovely`;
  await as(USERS.member);
  await page.goto("/calendar?view=month");
  await page.getByTestId("app-feedback-button").click();
  const dialog = page.getByTestId("app-feedback-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("/calendar?view=month");
  await expect(page.getByTestId("app-feedback-send")).toBeDisabled();
  await page.getByTestId("app-feedback-message").fill(text);
  await page.getByTestId("app-feedback-send").click();
  await expect(page.getByText("Thanks! Your feedback went to the IT team.")).toBeVisible();
  await expect(dialog).toBeHidden();

  // Only IT reads it: the member does not reach the Admin page.
  await as(USERS.admin);
  await page.goto("/admin");
  const item = page.getByTestId("app-feedback").getByTestId("app-feedback-item").filter({ hasText: text });
  await expect(item).toBeVisible();
  await expect(item.getByTestId("app-feedback-name")).toHaveText(USERS.member.name);
  await expect(item.getByTestId("app-feedback-position")).toHaveText("Member");
  await expect(item.getByTestId("app-feedback-page")).toHaveText("/calendar?view=month");
  await item.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByTestId("app-feedback").locator("details").getByText(text)).toBeAttached();

  await admin.from("app_feedback").delete().like("message", "E2E feedback %");
});
