// Weekend trips and special events on their own track (round 2026-12-20):
// the Events team makes one outside the month's schedule, puts it on the
// calendar and opens a call; a member offers to help on Volunteer; the
// Events team picks them as OC and says the team is complete.
import { USERS, admin, answerConfirm, expect, test } from "./fixtures";

test("a big event: made, called for, answered, picked, confirmed", async ({ page, as }) => {
  const title = `E2E trip ${Date.now()}`;
  await as(USERS.events);
  await page.goto("/team/events");
  await page.getByTestId("big-events-link").click();
  await page.getByTestId("new-big-event").click();
  await page.fill("#be-title", title);
  await page.fill("#be-starts", "2099-05-14T08:00");
  await page.fill("#be-ends", "2099-05-16T20:00");
  await page.fill("#be-deadline", "2099-04-20T23:59");
  await page.getByTestId("create-big-event").click();
  await expect(page).toHaveURL(/\/team\/events\/big\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  try {
    await page.getByTestId("big-schedule").click();
    await expect(page.getByTestId("big-stage")).toContainText("The team is complete");
    await page.getByTestId("call-audience-everyone").check();
    await page.fill("#call-message", "Drivers welcome");
    await page.getByTestId("call-open").click();
    await expect(page.getByTestId("big-call")).toContainText("to every member");

    await as(USERS.member);
    await page.goto("/volunteer/big");
    const card = page.getByTestId("big-call-card").filter({ hasText: title });
    await expect(card).toContainText("Drivers welcome");
    await card.getByTestId("big-wants-oc").click();
    await card.locator("textarea").fill("I can drive");
    await card.getByTestId("big-call-answer").click();
    await expect(card.getByTestId("big-call-answered")).toContainText("as OC");

    await as(USERS.events);
    await page.goto(`/team/events/big/${id}`);
    const answer = page.getByTestId("big-answer").filter({ hasText: USERS.member.name });
    await expect(answer).toContainText("I can drive");
    await answer.getByRole("button", { name: "Pick as OC" }).click();
    await expect(page.getByTestId("big-team")).toContainText(USERS.member.name);
    await page.getByTestId("big-confirm").click();
    await answerConfirm(page);
    await expect.poll(async () => (await admin.from("events").select("status").eq("id", id).single()).data?.status).toBe("confirmed");
    await expect(page.getByTestId("big-confirm")).toHaveCount(0);

    // The member sees it among their events.
    await as(USERS.member);
    await page.goto("/volunteer/big");
    await expect(page.getByTestId("big-call-card").filter({ hasText: title })).toContainText("You're on the team");
  } finally {
    await admin.from("events").delete().eq("id", id);
    // The series it started.
    await admin.from("event_formats").delete().like("name", "E2E trip %");
  }
});
