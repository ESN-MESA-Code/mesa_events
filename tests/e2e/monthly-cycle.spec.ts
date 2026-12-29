// The whole month across roles, through the UI: idea → schedule → volunteer
// form → allocation → roster adjustment → confirmation → Chat space →
// description with a Comms review → publish → attendance → receipt →
// Finance → paid.
import { TEST_TAG, USERS, admin, hoursFromNow } from "../helpers/local";
import { cycleLabel } from "../../lib/dates";
import { answerConfirm, drag, expect, startEmptyDescription, freshMonth, runJobs, signInAs, test, waitSaved, answerFundingQuestions } from "./fixtures";

test("a month from idea to paid reimbursement", async ({ page, context, baseURL, browser }) => {
  test.setTimeout(480_000);
  page.on("dialog", (d) => d.accept());
  const month = freshMonth();
  const tag = Math.random().toString(36).slice(2, 7);
  const quiz = `Quiz ${tag}`;
  const hike = `Hike ${tag}`;
  const vendor = `Box office ${tag}`;
  const as = (u: (typeof USERS)[keyof typeof USERS]) => signInAs(context, baseURL!, u);
  const eventId = async (title: string) => (await admin.from("events").select("id").eq("title", title).single()).data!.id;
  // The receipt step saves Vera's IBAN on her profile: start without one, so the form asks for it.
  await admin.from("profile_payout_details").delete().eq("profile_id", USERS.volunteer1.id);

  await test.step("a member proposes an idea (and will OC it)", async () => {
    await as(USERS.member);
    await page.goto("/ideas#propose");
    await page.locator("#idea-title").fill(quiz);
    await page.locator("#idea-date").fill(`${month}-12`);
    await page.locator("#idea-helpers").fill("2");
    await page.locator("#idea-pitch").fill("Trivia in English, prizes for the top three teams.");
    await page.getByRole("button", { name: "Propose idea" }).click();
    await expect(page.getByTestId("my-ideas")).toContainText(quiz);
    await expect(page.getByTestId("my-ideas")).toContainText("Waiting for Events");
  });

  let cycleUrl = "";
  await test.step("Events builds the month's schedule", async () => {
    await as(USERS.events);
    // The form by its address: without any month yet the page shows it by itself, without the link.
    await page.goto("/team/events?new=1");
    // A new month opens on its Dates tab, the first step (2026-12-22): the usual days, confirmed.
    await page.locator("#cycle-month").fill(month);
    await page.getByRole("button", { name: "Start planning" }).click();
    await page.waitForURL(/\/team\/events\/cycles\/[0-9a-f-]{36}\/dates$/);
    cycleUrl = page.url().replace(/\/dates$/, "");
    await expect(page.getByTestId("dates-state")).toHaveText("To confirm");
    await expect(page.getByTestId("off-standard")).toHaveCount(0);
    await page.getByRole("button", { name: "Confirm dates" }).click();
    await expect(page.getByTestId("dates-state")).toHaveText("Confirmed");
    await page.getByRole("navigation", { name: "Cycle pages" }).getByRole("link", { name: "Ideas" }).click();
    await page.waitForURL(/\/ideas$/);

    const card = page.getByTestId(`idea-${quiz}`);
    await card.getByRole("button", { name: "Accept" }).click();
    const idea = page.getByTestId("idea-panel");
    await idea.getByLabel("Event type").selectOption({ label: "Special" });
    await idea.getByRole("button", { name: "Add to schedule" }).click();
    await expect(idea).toHaveCount(0);
    await page.getByRole("navigation", { name: "Cycle pages" }).getByRole("link", { name: "Schedule" }).click();
    await page.waitForURL(/\/schedule$/);
    await expect(page.getByTestId("schedule")).toContainText(quiz);

    await page.getByRole("button", { name: "Add an event", exact: true }).click();
    await page.locator("#new-title").fill(hike);
    await page.locator("#new-type").selectOption({ label: "Day trip" });
    await page.locator("#new-start").fill(`${month}-20T08:00`);
    await page.locator("#new-helpers").fill("1");
    await page.getByRole("button", { name: "Add event" }).click();
    await expect(page.getByTestId("schedule")).toContainText(hike);

    // The volunteer form has its own page, a tab of the cycle (round 2026-10-30; usability review #18).
    await page.getByRole("navigation", { name: "Cycle pages" }).getByRole("link", { name: "Volunteer form" }).click();
    await page.waitForURL(/\/form$/);
    await page.locator("#form-deadline").fill(`${month}-01T12:00`);
    await page.getByRole("button", { name: "Open volunteer form" }).click();
    await expect(page.getByTestId("form-state")).toContainText("Open");
  });

  await test.step("volunteers fill in the form", async () => {
    const answer = async (user: (typeof USERS)[keyof typeof USERS], picks: Array<[string, string]>, count: number) => {
      await as(user);
      await page.goto("/volunteer");
      const form = page.getByRole("region", { name: `Volunteer form ${cycleLabel(`${month}-01`)}` });
      for (const [label, choice] of picks) await form.getByRole("radiogroup", { name: label }).getByRole("radio", { name: choice }).check();
      // Required once an event is picked (round 2026-11-03: fair allocation).
      await form.getByRole("radiogroup", { name: /How many of these events can you do/ }).getByRole("radio", { name: "No limit" }).check();
      await form.getByRole("button", { name: "Submit my answers" }).click();
      await answerConfirm(page);
      const summary = form.getByTestId("volunteer-summary");
      await expect(summary).toContainText("Submitted ✓");
      await expect(summary.getByRole("listitem")).toHaveCount(count);
    };
    await answer(USERS.volunteer1, [[`OC for ${hike}`, "Top choice"], [`Helper for ${quiz}`, "Top choice"]], 2);
    await answer(USERS.volunteer2, [[`Helper for ${quiz}`, "Happy to"], [`Helper for ${hike}`, "Top choice"]], 2);
    await answer(USERS.helper, [[`Helper for ${quiz}`, "Top choice"]], 1);
  });

  await test.step("Events closes the form, allocates, adjusts the roster and confirms", async () => {
    await as(USERS.events);
    await page.goto(`${cycleUrl}/form`);
    await page.getByRole("button", { name: "Close form now" }).click();
    await answerConfirm(page);
    await expect(page.getByTestId("form-state")).toContainText("Closed");
    await page.getByRole("navigation", { name: "Cycle pages" }).getByRole("link", { name: "Roster" }).click();
    await page.waitForURL(/\/roster$/);
    await page.getByRole("button", { name: "Run allocation" }).click();
    // Said above the board, which has taken the button's place by then.
    await expect(page.getByRole("button", { name: "Re-run allocation" })).toBeVisible();
    await expect(page.getByText(/Allocation done: 5 assignments/)).toBeVisible();

    const quizCard = page.getByTestId(`roster-${quiz}`);
    await expect(quizCard).toContainText("Mia Member");
    await expect(quizCard).toContainText("Vera Volunteer");
    await expect(quizCard).toContainText("Hugo Helper");
    await expect(page.getByTestId(`roster-${hike}`)).toContainText("Victor Volunteer");
    // Move Hugo from the quiz to the hike: drag and drop.
    // A tall window: both events in view, away from the edges where dnd-kit scrolls the page.
    await page.setViewportSize({ width: 1280, height: 1600 });
    await drag(page, quizCard.getByText("Hugo Helper"), page.getByLabel(`${hike} helpers`));
    await expect(page.getByTestId(`roster-${hike}`)).toContainText("Hugo Helper");
    await expect(quizCard).toContainText("1 helper missing");
    await page.setViewportSize({ width: 1280, height: 720 });

    // Someone who did not answer the form, found by name among all members (2026-12-26).
    await expect(page.getByTestId("pool-others")).not.toContainText("Valentin Vice");
    await page.getByLabel("Filter volunteers").fill("valentin");
    await page.getByTestId("pool-others").getByRole("button", { name: /Valentin Vice/ }).click();
    await quizCard.getByRole("button", { name: /Add Valentin Vice as Helper/ }).click();
    await expect(quizCard).toHaveAttribute("data-standing", "on");
    await expect(page.getByTestId("toasts")).toContainText("Valentin Vice added");
    await page.getByLabel("Filter volunteers").fill("");
    await quizCard.getByRole("button", { name: /Remove.*Valentin Vice/ }).click();
    await expect(quizCard.getByRole("button", { name: /Remove.*Valentin Vice/ })).toHaveCount(0);
    await expect(page.getByTestId("toasts")).toContainText("Valentin Vice removed");
    // Still picked for the next slot until put down.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("picking")).toHaveCount(0);

    // The quiz still misses a helper: the button says so, and confirming is allowed as before.
    await page.getByRole("button", { name: "Confirm incomplete roster" }).click();
    await expect(page.getByTestId("confirm-dialog")).toContainText("1 helper missing");
    await answerConfirm(page);
    await expect(page.getByText("Roster confirmed", { exact: true })).toBeVisible();
  });

  const quizId = await eventId(quiz);
  await test.step("Chat spaces are created by the jobs", async () => {
    // "Roster confirmed" is also a step of the cycle's stepper: wait for the confirmation itself.
    await expect.poll(async () => (await admin.from("events").select("chat_space_requested_at").eq("id", quizId).single()).data?.chat_space_requested_at ?? null).not.toBeNull();
    await runJobs(baseURL!);
    const { data: ev } = await admin.from("events").select("chat_space_name").eq("id", quizId).single();
    const { data: members } = await admin.from("fake_chat_members").select("email").eq("space", ev!.chat_space_name!);
    expect(members!.map((m) => m.email)).toEqual(expect.arrayContaining(["member@esnmesa.org", "volunteer1@esnmesa.org", "comms@esnmesa.org", "events@esnmesa.org"]));
  });

  await test.step("the OC runs the under-staffed event anyway", async () => {
    await as(USERS.member);
    await page.goto(`/events/${quizId}`);
    await expect(page.getByTestId("event-chat")).toHaveAttribute("href", /./);
    await page.getByTestId("understaffed-banner").getByRole("button", { name: "Run it anyway" }).click();
    await expect(page.getByTestId("event-status")).toHaveText("Confirmed");
  });

  await test.step("the OC writes the description and submits it", async () => {
    await page.goto(`/events/${quizId}/description`);
    await startEmptyDescription(page);
    // The venue: search the place, pick it – name and address are filled in (round 2026-10-30).
    await page.getByRole("combobox", { name: "Search a place or address" }).fill("shamrock");
    await page.getByTestId("address-suggestions").getByRole("button", { name: /Shamrock Irish Pub/ }).click();
    // Picked: the fields fold into one line (round 2026-12-20).
    await expect(page.getByTestId("venue-summary")).toContainText("Shamrock Irish Pub (Trautenwolfstraße 6, 80802 München)");
    // One stage at a time (round 2026-12-19): the next stage's fields appear on Next.
    await expect(page.locator("#f-hook")).toHaveCount(0);
    await page.getByTestId("stage-next").click();
    await page.locator("#f-hook").fill("a night of trivia");
    await page.locator("#f-intro").fill("Test your knowledge in teams. Prizes for the best three!");
    await page.getByTestId("stage-next").click();
    await page.locator("#f-program").fill("Six rounds\nPrizes");
    await page.locator("#f-bring").fill("Good mood 😄");
    // A link with a name: "https://" is added, and it is in the post's preview.
    await page.getByRole("button", { name: "Add a link" }).click();
    await page.getByLabel("Name of link 1").fill("Reserve your gear");
    await page.getByLabel("Address of link 1").fill("gear.example.com/skis");
    await page.getByLabel("Address of link 1").blur();
    await expect(page.getByRole("link", { name: "Reserve your gear" }).first()).toHaveAttribute("href", "https://gear.example.com/skis");
    await page.getByTestId("stage-next").click();
    await page.locator("#f-closing").fill("see you there!");
    await page.getByTestId("stage-next").click();
    await page.locator("#f-esnType").selectOption({ label: "Game or social activity" });
    await page.locator("#f-esnGoal").fill("Bring internationals and locals together over a quiz night.");
    // Pricing (round 2026-12-20) sits between ESN Activities and the hand-off; Finance gets it below.
    await page.getByTestId("stage-next").click();
    await expect(page.getByTestId("pricing")).toBeVisible();
    await page.getByTestId("stage-next").click();
    await waitSaved(page);
    await expect(page.getByTestId("char-counter")).toContainText("/ 4,096");
    await expect(page.getByTestId("preview")).toContainText("are you ready for a night of trivia? 🎉");
    await page.getByRole("button", { name: "Submit for Comms review" }).click();
    await expect(page.getByTestId("description-status")).toHaveText("Waiting for Comms review");
  });

  await test.step("Comms requests changes; the OC fixes and resubmits", async () => {
    await as(USERS.comms);
    await page.goto(`/team/comms?month=${month}`);
    // Needs Comms is the default filter; the review is the row's action.
    await page.getByTestId("comms-rows").locator("li", { hasText: quiz }).getByRole("link", { name: "Review" }).click();
    await page.getByLabel("Review comment").fill("Please add the meeting point.");
    await page.getByRole("button", { name: "Request changes" }).click();
    await expect(page.getByTestId("description-status")).toHaveText("Changes requested");

    await as(USERS.member);
    await page.goto(`/events/${quizId}/description`);
    // Comms' request is on top on every stage; the full history is in the hand-off.
    await expect(page.getByTestId("last-request")).toContainText("Please add the meeting point.");
    await page.getByTestId("stage-extras").click();
    await page.locator("#f-important").fill("Meet at the entrance");
    await page.getByTestId("stage-handoff").click();
    await waitSaved(page);
    await page.getByRole("button", { name: "Submit for Comms review" }).click();
    await expect(page.getByTestId("description-status")).toHaveText("Waiting for Comms review");
  });

  await test.step("the OC sets the pricing; Finance approves it (round 2026-12-19; in the description since 2026-12-20)", async () => {
    // Comms sees the pricing is not approved yet: approving is possible, the post waits for Finance.
    await as(USERS.comms);
    await page.goto(`/events/${quizId}/description`);
    await expect(page.getByTestId("review-budget")).toBeVisible();

    await as(USERS.member);
    // The overview's status list leads to the description's Pricing stage.
    await page.goto(`/events/${quizId}`);
    await page.getByTestId("status-budget").getByRole("link").click();
    const panel = page.getByTestId("pricing-panel");
    // No pricing yet: the form is open.
    await panel.getByLabel("Normal price (€)").fill("3");
    await panel.getByLabel("Expected return (€)").fill("90");
    // A special event (round 2026-12-20): its costs are open and required.
    await expect(panel.getByTestId("big-budget-note")).toBeVisible();
    await panel.getByLabel("Cost 1: what").fill("Prizes");
    await panel.getByLabel("Cost 1: amount (€)").fill("60");
    await panel.getByLabel("Why this price?").fill("Three prizes for the best teams; the tickets cover them.");
    await panel.getByRole("button", { name: "Send to Finance" }).click();
    await expect(panel.getByTestId("budget-status")).toContainText(/Finance/);
    // The post is with Comms already: its price line stays until the OC takes the pricing over.
    await expect(page.getByTestId("price-mismatch")).toContainText("the pricing says € 3.00");

    await as(USERS.finance);
    await page.goto("/team/finance/budgets");
    const card = page.getByTestId("budgets-to-review").getByTestId("budget-card").filter({ hasText: quiz });
    await expect(card).toContainText("Prizes");
    // A special event too: Finance approves in one step, alone (round 2026-12-21).
    await card.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("budgets-to-review").getByTestId("budget-card").filter({ hasText: quiz })).toHaveCount(0);
    expect((await admin.from("events").select("price_cents").eq("id", quizId).single()).data).toEqual({ price_cents: 300 });
  });

  await test.step("Comms approves – it goes to the Chat space with @all by itself (round 2026-11-03)", async () => {
    await as(USERS.comms);
    await page.goto(`/events/${quizId}/description`);
    await page.getByRole("button", { name: "Approve and publish" }).click();
    await expect(page.getByTestId("description-status")).toHaveText("Approved – going to the Chat space");
    await expect(page.getByRole("button", { name: /^Publish/ })).toHaveCount(0);
    await expect
      .poll(async () => (await admin.from("descriptions").select("publish_requested_at").eq("event_id", quizId).single()).data!.publish_requested_at)
      .not.toBeNull();
    await runJobs(baseURL!);
    await page.reload();
    await expect(page.getByTestId("description-status")).toHaveText("Published");
    const { data: d } = await admin.from("descriptions").select("published_message_name").eq("event_id", quizId).single();
    const { data: msg } = await admin.from("fake_chat_messages").select("text").eq("name", d!.published_message_name!).single();
    expect(msg!.text).toContain("Meet at the entrance");
    expect(msg!.text.endsWith("<users/all>")).toBe(true);
  });

  await test.step("on the day: a participant signs in, the OC signs the list off", async () => {
    // Time travel: the quiz started a quarter of an hour ago (sign-ins open,
    // and the hand-in is open whatever the time of day the test runs). Its
    // cycle is in a far-future test month, so the quiz leaves the cycle
    // (an event without a cycle is valid) instead of sitting in it outside
    // its month (review 2026-10-29 A7); the tag lets the teardown find it.
    await admin.from("events").update({ starts_at: hoursFromNow(-0.25), cycle_id: null, created_by: TEST_TAG }).eq("id", quizId);
    const { data: list } = await admin.from("attendance_lists").select("public_token").eq("event_id", quizId).single();
    const visitor = await browser.newContext();
    const form = await visitor.newPage();
    await form.goto(`/event/${list!.public_token}`);
    await form.locator('input[name="first_name"]').fill("Giulia");
    await form.locator('input[name="last_name"]').fill("Rossi");
    await answerFundingQuestions(form);
    await form.getByRole("checkbox", { name: /I accept the participation terms/ }).check();
    await form.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(form.getByText("Thank you!")).toBeVisible();
    await visitor.close();

    await as(USERS.member);
    await page.goto(`/events/${quizId}/attendance`);
    await expect(page.getByRole("list", { name: "Participants" }).getByText("Giulia")).toBeVisible();
    await page.getByRole("button", { name: "Sign off now" }).click();
    await page.getByRole("spinbutton").fill("12");
    await page.getByRole("button", { name: "Sign off & close sign-ins" }).click();
    await page.getByTestId("confirm-yes").click();
    await expect(page.getByTestId("list-state")).toHaveText("✓ Signed off");
  });

  await test.step("a helper registers a receipt with bank details, saved once for all claims", async () => {
    await as(USERS.volunteer1);
    await page.goto(`/events/${quizId}/hand-in#register-receipt`);
    await page.locator("#r-kind").selectOption({ label: "Ticket / entry fee" });
    await page.locator("#r-amount").fill("20");
    await expect(page.getByTestId("suggestion")).toContainText("€ 10.00");
    await page.locator("#r-vendor").fill(vendor);
    await page.locator("#r-method").selectOption({ label: "Bank transfer" });
    await page.locator("#r-holder").fill("Vera Volunteer");
    await page.locator("#r-iban").fill("DE89 3704 0044 0532 0130 00");
    await page.getByRole("button", { name: "Register receipt" }).click();
    await expect(page.getByText("Registered. Now hand the paper receipt to Finance.")).toBeVisible();
    await expect(page.getByTestId("my-claims")).toContainText("Hand the paper receipt to Finance");
    // Saved on her profile (round 2026-11-07): the next receipt does not ask again.
    await expect(page.getByTestId("receipt-payout")).toContainText("bank account DE89");
    await page.goto("/me/reimbursements");
    await expect(page.getByTestId("saved-payout")).toContainText("Vera Volunteer");
    await expect(page.getByTestId("payout-line")).toHaveCount(0);
  });

  await test.step("Finance takes the paper receipt, approves, and sends the transfer (round 2026-12-20)", async () => {
    await as(USERS.finance);
    await page.goto("/team/finance/claims?step=check");
    const row = page.getByTestId("claims-check").getByTestId(`claim-${vendor}`);
    await expect(row.getByTestId("paper-status")).toHaveText("No paper receipt yet");
    await row.getByRole("button", { name: "Receipt in", exact: true }).click();
    await expect(row.getByTestId("paper-status")).toHaveText("Receipt in");
    // One click at the suggested amount.
    await row.getByRole("button", { name: "Approve € 10.00" }).click();
    await expect(row).toHaveCount(0);

    // Pay: one transfer per person, with where it goes.
    await page.goto("/team/finance/claims?step=pay");
    // A run through a queue, one person after the other (round 2026-12-20): open Vera's row.
    const transfer = page.getByTestId("pay-queue").getByTestId("transfer").filter({ hasText: "Vera Volunteer" });
    const header = transfer.getByRole("button", { name: /Vera Volunteer/ });
    if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
    await expect(transfer).toContainText("DE89 3704 0044 0532 0130 00");
    await expect(transfer.getByTestId("transfer-total")).toHaveText("€ 10.00");
    await transfer.getByTestId("transfer-paid").click();
    expect(await answerConfirm(page)).toMatch(/Did you send €\s10\.00 to Vera Volunteer\?/);
    await expect(page.getByTestId("pay-queue").getByTestId("transfer").filter({ hasText: "Vera Volunteer" })).toHaveCount(0);
    // Ticked off below the queue and counted in the run's progress.
    await expect(page.getByTestId("pay-sent").getByTestId("sent-row").filter({ hasText: "Vera Volunteer" })).toContainText(/€\s10\.00/);
    expect((await admin.from("payout_details").select("reimbursement_id").eq("reimbursement_id", (await admin.from("reimbursements").select("id").eq("event_id", quizId).single()).data!.id)).data).toEqual([]);
  });

  await test.step("the helper sees the claim paid", async () => {
    await as(USERS.volunteer1);
    await page.goto("/me/reimbursements");
    await expect(page.getByTestId(`settled-${vendor}`)).toContainText("Paid");
  });
});
