// Participant feedback (appreciation M2), the acceptance criterion: a
// participant checks in, opens /feedback in the same browser (the next
// day), sees the event without typing and rates it in one tap; the
// thank-you reaches the OC's board after the OC's OK; in another browser
// they pick the event and their name instead. Plus the OC's Feedback tab.
// Needs the `appreciation` flag on (the local demo).
import type { Page } from "@playwright/test";
import { USERS, admin, createEvent, hoursFromNow } from "../helpers/local";
import { NOTICE_VERSION_WITHOUT_KEY } from "../../lib/legal";
import { answerFundingQuestions, expect, signInAs, test } from "./fixtures";

const created: string[] = [];
test.afterAll(async () => {
  if (!created.length) return;
  await admin.from("sugar_notes").delete().in("event_id", created);
  await admin.from("events").delete().in("id", created);
});

async function openList(title: string) {
  const ev = await createEvent({ title, starts_at: hoursFromNow(-1), oc: USERS.oc, helpers: [USERS.helper] });
  created.push(ev.id);
  const { data } = await admin.from("attendance_lists").select("public_token").eq("event_id", ev.id).single();
  return { id: ev.id, token: data!.public_token };
}

async function checkIn(page: Page, token: string, first: string, last: string, remember = true) {
  await page.goto(`/event/${token}`);
  await expect(page.getByText(/this browser keeps a random ID/)).toBeVisible();
  await page.locator('input[name="first_name"]').fill(first);
  await page.locator('input[name="last_name"]').fill(last);
  await answerFundingQuestions(page);
  await page.getByRole("checkbox", { name: /I accept the participation terms/ }).check();
  // Opt-in (§ 25 TDDDG): unticked by default.
  const optIn = page.getByRole("checkbox", { name: /Recognise me on the feedback page/ });
  await expect(optIn).not.toBeChecked();
  if (remember) await optIn.check();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "You're checked in!" })).toBeVisible();
}

test("check in, rate in one tap the next day, thank the OC; another browser picks event and name", async ({ page, browser, baseURL }) => {
  const title = `Feedback Lake ${Date.now()}`;
  const ev = await openList(title);
  const first = `Fiona${Date.now() % 100000}`;

  // 1. Check-in: the browser gets its key; the success screen points to /feedback.
  await checkIn(page, ev.token, first, "Feedbackson");
  await expect(page.getByText("Tomorrow, open this page again")).toBeVisible();
  await page.getByRole("button", { name: "Save my details" }).click();
  const key = (await page.context().cookies()).find((c) => c.name === "mesa_attendee_key")?.value;
  expect(key).toMatch(/^[0-9a-f-]{36}$/);
  const { data: row } = await admin.from("participants").select("id, attendee_key, notice_version").eq("event_id", ev.id).single();
  expect(row).toMatchObject({ attendee_key: key });

  // 2. The next day, same browser: the event is there without typing anything; one tap rates it.
  await page.getByRole("link", { name: "Open the feedback page" }).click();
  await expect(page).toHaveURL(/\/feedback$/);
  await expect(page.getByRole("heading", { name: new RegExp(`You were at ${title}`) })).toBeVisible();
  const faces = page.getByRole("radiogroup", { name: `How was ${title}?` });
  await faces.getByRole("radio", { name: "Amazing" }).click();
  await expect(page.getByText("Saved: “Amazing”")).toBeVisible();
  await expect(faces.getByRole("radio", { name: "Amazing" })).toHaveAttribute("aria-checked", "true");
  await expect.poll(async () => (await admin.from("event_feedback").select("rating, verified").eq("event_id", ev.id)).data).toEqual([{ rating: 5, verified: true }]);

  // 3. "What could be better?" and a thank-you to the whole OC, signed with the cached first name.
  await page.getByLabel("What could be better?").fill("More snacks");
  await page.getByLabel("Your thank-you").fill("Best lake day ever, thank you!");
  await expect(page.getByLabel("Sign as")).toHaveValue(first);
  await expect(page.getByRole("checkbox", { name: /Can be shown on their public board/ })).toBeChecked();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thanks! Your note will reach the team.")).toBeVisible();

  // 4. The OC sees the feedback tab and approves the note: it reaches their board.
  const oc = await browser.newContext();
  await signInAs(oc, baseURL!, USERS.oc);
  const ocPage = await oc.newPage();
  await ocPage.goto(`/events/${ev.id}/feedback`);
  await expect(ocPage.getByTestId("feedback-hidden")).toBeVisible(); // 1 response: no average yet
  await expect(ocPage.getByTestId("feedback-comments")).toContainText("More snacks");
  await expect(ocPage.getByTestId("feedback-message")).toContainText("/feedback");
  const note = ocPage.getByTestId("participant-note");
  await expect(note).toContainText("Best lake day ever");
  await expect(note).toContainText(first);
  await note.getByRole("button", { name: "Approve" }).click();
  await expect(ocPage.getByTestId("participant-notes")).toContainText("Nothing waiting");
  await expect
    .poll(async () => (await admin.from("sugar_notes").select("status, visibility, recipient_member_id").eq("event_id", ev.id)).data)
    .toEqual([{ status: "visible", visibility: "public", recipient_member_id: USERS.oc.id }]);
  await oc.close();

  // 5. Another browser (e.g. WhatsApp's in-app browser): pick the event, then the name.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto("/feedback");
  await expect(p2.getByRole("heading", { name: "Were you at one of these?" })).toBeVisible();
  await p2.getByRole("button", { name: new RegExp(title) }).click();
  await p2.getByLabel("Your first name").fill(first.slice(0, 4));
  await p2.getByRole("button", { name: `That's me: ${first} F.` }).click();
  await expect(p2.getByRole("heading", { name: new RegExp(`You were at ${title}`) })).toBeVisible();
  // The check-in has the first browser's key: accepted, counted apart.
  await expect(p2.getByText("counted separately")).toBeVisible();
  await p2.getByRole("radio", { name: "Good" }).click();
  await expect(p2.getByText("Saved: “Good”")).toBeVisible();
  await expect
    .poll(async () => ((await admin.from("event_feedback").select("rating, verified").eq("event_id", ev.id)).data ?? []).sort((a, b) => a.rating - b.rating))
    .toEqual([{ rating: 4, verified: false }, { rating: 5, verified: true }]);
  await other.close();

  // 6. Back in the first browser: nothing left to rate.
  await page.reload();
  await expect(page.getByRole("heading", { name: "You're all caught up" })).toBeVisible();
});

test("without the opt-in nothing is stored on the device and the hint says to pick the event", async ({ page }) => {
  const ev = await openList(`Feedback No Key ${Date.now()}`);
  await checkIn(page, ev.token, `Nora${Date.now() % 100000}`, "Nokey", false);
  await expect(page.getByText(/Tomorrow, open the feedback page/)).toBeVisible();
  expect((await page.context().cookies()).find((c) => c.name === "mesa_attendee_key")).toBeUndefined();
  expect(await page.evaluate(() => localStorage.getItem("mesa_attendee_key"))).toBeNull();
  const { data } = await admin.from("participants").select("attendee_key").eq("event_id", ev.id).single();
  expect(data).toEqual({ attendee_key: null });
});

test("the face scale works with the keyboard", async ({ page }) => {
  const title = `Feedback Keys ${Date.now()}`;
  const ev = await openList(title);
  await checkIn(page, ev.token, "Kira", "Keyboard");
  await page.goto("/feedback");
  const first = page.getByRole("radio", { name: "Not great" });
  await first.focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("radio", { name: "Amazing" })).toBeFocused();
  await expect(page.getByRole("radio", { name: "Amazing" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Good" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Saved: “Good”")).toBeVisible();
});

test("kiosk check-ins get no key and no feedback prompt", async ({ page, context, baseURL }, info) => {
  test.skip(info.project.name === "phone", "The organiser's device is covered on desktop.");
  const ev = await openList(`Feedback Kiosk ${Date.now()}`);
  await signInAs(context, baseURL!, USERS.oc);
  await page.goto(`/kiosk/${ev.id}`);
  await expect(page.getByText("random ID")).toHaveCount(0);
  await page.locator('input[name="first_name"]').fill("Kiosk");
  await page.locator('input[name="last_name"]').fill("Person");
  await answerFundingQuestions(page);
  await page.getByRole("checkbox", { name: /I accept the participation terms/ }).check();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Please hand the device back")).toBeVisible();
  await expect(page.getByTestId("feedback-prompt")).toHaveCount(0);
  const { data } = await admin.from("participants").select("attendee_key, notice_version").eq("event_id", ev.id).single();
  expect(data).toEqual({ attendee_key: null, notice_version: NOTICE_VERSION_WITHOUT_KEY });
});
