// Sugar notes (appreciation M1): a member thanks another with a public signed
// note and a drawing – on a phone and on a desktop – and it lands on the
// recipient's public board; an anonymous public note waits for the
// recipient's OK; a private note is only on the recipient's private tab;
// reactions toggle; the ranking is gone; the visibility step shows once.
// Every note made here is removed again at the end.
import { USERS, admin } from "../helpers/local";
import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

const TAG = `E2E sugar ${Date.now()}`;

test.afterAll(async () => {
  await admin.from("sugar_notes").delete().like("body", `${TAG}%`);
});

/** Two strokes on the drawing pad (a pointer drag, as a finger or mouse draws). */
async function draw(page: Page) {
  const pad = page.getByTestId("drawing-canvas");
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  for (const y of [0.3, 0.7]) {
    await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * y);
    await page.mouse.down();
    for (const x of [0.35, 0.5, 0.65, 0.8]) await page.mouse.move(b.x + b.width * x, b.y + b.height * (y + (x - 0.5) * 0.2), { steps: 4 });
    await page.mouse.up();
  }
}

async function pickRecipient(page: Page, name: string) {
  await page.getByTestId("recipient-input").fill(name.split(" ")[0]);
  await page.getByRole("option", { name: new RegExp(name) }).click();
  await expect(page.getByTestId("recipient-chip")).toContainText(name);
}

for (const [label, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`a public signed note with a drawing lands on the recipient's board (${label})`, async ({ page, as }) => {
    await page.setViewportSize(viewport);
    const body = `${TAG} ${label} – thank you for the Welcome Party!`;
    await as(USERS.member);
    await page.goto(`/sugar/new?to=member:${USERS.oc.id}`);
    await expect(page.getByTestId("recipient-chip")).toContainText(USERS.oc.name);
    await page.getByTestId("compose-message").fill(body);
    await draw(page);
    await expect(page.getByTestId("visibility-public")).toBeChecked();
    await expect(page.getByTestId("compose-help")).toContainText("public board");
    await page.getByTestId("send-sugar").click();
    await expect(page.getByText("Sugar sent")).toBeVisible();

    const { data } = await admin.from("sugar_notes").select("id, drawing_svg, status, visibility").eq("body", body).single();
    expect(data).toMatchObject({ status: "visible", visibility: "public" });
    expect(data!.drawing_svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 358 150"><path /);

    // The recipient's public tab, the note with its drawing.
    await as(USERS.oc);
    // ?tab=public: a real page load – after sending, the sender may already be on /sugar, and /sugar#… would only move the hash.
    await page.goto(`/sugar?tab=public#note-${data!.id}`);
    const card = page.locator(`#note-${data!.id}`);
    await expect(card).toContainText(body);
    await expect(card.getByTestId("note-drawing")).toBeVisible();
    await expect(card).toContainText("Mia");
  });
}

test("the Sugar page has the one button to give sugar; it opens the compose dialog on desktop", async ({ page, as }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await as(USERS.member);
  await page.goto("/");
  await expect(page.getByTestId("thank-someone")).toHaveCount(0);
  await page.goto("/sugar");
  await page.getByTestId("board-thank").click();
  await expect(page).toHaveURL(/\/sugar\/new$/);
  const dialog = page.getByTestId("compose-dialog");
  await expect(dialog).toBeVisible();
  // Nothing typed: Esc just closes it.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/sugar$/);
});

test("an anonymous public note waits for the recipient's OK", async ({ page, as }) => {
  const body = `${TAG} anonymous – your speech made me feel at home`;
  await as(USERS.member);
  await page.goto("/sugar/new");
  await pickRecipient(page, USERS.helper.name);
  await page.getByTestId("compose-message").fill(body);
  await page.getByTestId("signature-anonymous").click();
  await expect(page.getByTestId("compose-help")).toContainText("wait for");
  await page.getByTestId("send-sugar").click();
  await expect(page.getByText("Sugar sent")).toBeVisible();

  // Nobody else sees it yet.
  await as(USERS.comms);
  await page.goto(`/sugar/u/${USERS.helper.id}`);
  await expect(page.getByText(body)).toHaveCount(0);

  // The recipient approves it from the strip.
  await as(USERS.helper);
  await page.goto("/sugar");
  const strip = page.getByTestId("pending-strip");
  const pending = strip.getByTestId("note-card").filter({ hasText: body });
  await expect(pending).toContainText("Anonymous");
  await pending.getByTestId("approve-note").click();
  await expect(page.getByText("Approved – it is on the board now")).toBeVisible();

  await as(USERS.comms);
  await page.goto(`/sugar/u/${USERS.helper.id}`);
  await expect(page.getByTestId("board-notes").getByText(body)).toBeVisible();
});

test("a private note is only on the recipient's private tab", async ({ page, as }) => {
  const body = `${TAG} private – thanks for listening last week`;
  await as(USERS.member);
  await page.goto(`/sugar/new?to=member:${USERS.volunteer1.id}`);
  await page.getByTestId("compose-message").fill(body);
  await page.getByTestId("visibility-private").click();
  await expect(page.getByTestId("compose-help")).toHaveText(`Only ${USERS.volunteer1.name.split(" ")[0]} sees this.`);
  await page.getByTestId("send-sugar").click();
  await expect(page.getByText("Sugar sent")).toBeVisible();

  await as(USERS.comms);
  await page.goto(`/sugar/u/${USERS.volunteer1.id}`);
  await expect(page.getByText(body)).toHaveCount(0);

  await as(USERS.volunteer1);
  await page.goto("/sugar");
  await expect(page.getByText(body)).toHaveCount(0);
  await page.getByTestId("board-tabs").getByRole("link", { name: /Private/ }).click();
  const card = page.getByTestId("note-card").filter({ hasText: body });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Only you can see this");
});

test("reactions toggle with their count", async ({ page, as }) => {
  const body = `${TAG} reactions – great photos`;
  const { error } = await admin.from("sugar_notes").insert({
    author_member_id: USERS.oc.id,
    recipient_member_id: USERS.events.id,
    body,
    status: "visible",
    visibility: "public",
    semester: (await admin.rpc("semester_of", { at_time: new Date().toISOString() })).data ?? "2026-2",
  });
  expect(error).toBeNull();
  await as(USERS.member);
  await page.goto(`/sugar/u/${USERS.events.id}`);
  const card = page.getByTestId("note-card").filter({ hasText: body });
  const heart = card.getByTestId("react-heart");
  await expect(heart).toHaveAttribute("aria-pressed", "false");
  await expect(heart).toHaveAccessibleName("Heart, 0");
  await heart.click();
  await expect(heart).toHaveAttribute("aria-pressed", "true");
  await expect(heart).toHaveAccessibleName("Heart, 1");
  await page.reload();
  await expect(card.getByTestId("react-heart")).toHaveAccessibleName("Heart, 1");
  await card.getByTestId("react-heart").click();
  await expect(card.getByTestId("react-heart")).toHaveAccessibleName("Heart, 0");
});

test("the ranking is gone", async ({ page, as }) => {
  await as(USERS.member);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Ranking" })).toHaveCount(0);
  await page.goto("/leaderboard");
  await expect(page).toHaveURL(/:\d+\/$/);
});

test("the first-start steps show once: how visible, then Academy or app", async ({ page, as }) => {
  const { data: before } = await admin.from("profiles").select("onboarding_completed_at, visibility_screens, first_start").eq("id", USERS.newcomer.id).single();
  // Someone who has not been through the step yet: on the preset, "Members only" (2026-12-22).
  await admin.from("profiles").update({ onboarding_completed_at: null, visibility_screens: "members", first_start: null }).eq("id", USERS.newcomer.id);
  // The newcomer has not accepted the confidentiality rules, which come first.
  const version = (await admin.rpc("confidentiality_version")).data!;
  await admin.from("organiser_acknowledgements").insert({ email: USERS.newcomer.email, version });
  try {
    await as(USERS.newcomer);
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/welcome\?next=%2Fcalendar/);
    await expect(page.getByRole("heading", { name: "How visible do you want to be?" })).toBeVisible();
    // The pages around it stay reachable.
    await page.goto("/privacy");
    await expect(page).toHaveURL(/\/privacy/);
    await page.goto("/");
    const notes = page.getByTestId("visibility-screens").getByRole("slider");
    // Nothing public without an active choice: it starts on "Members only".
    await expect(notes).toHaveAttribute("aria-valuetext", "Members only");
    await notes.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(notes).toHaveAttribute("aria-valuetext", "Public");
    await page.getByTestId("onboarding-continue").click();
    await expect(page.getByRole("heading", { name: "Where do you want to start?" })).toBeVisible();
    // Not answered yet: the member area still leads here.
    await page.goto("/calendar");
    await expect(page.getByTestId("start-academy")).toContainText("Recommended");
    await page.getByTestId("start-academy").click();
    await expect(page).toHaveURL(/\/academy$/);
    // The other answer goes where they were heading.
    await admin.from("profiles").update({ first_start: null }).eq("id", USERS.newcomer.id);
    await page.goto("/volunteer");
    await page.getByTestId("start-app").click();
    await expect(page).toHaveURL(/\/volunteer$/);
    expect((await admin.from("profiles").select("first_start").eq("id", USERS.newcomer.id).single()).data!.first_start).toBe("app");
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /^Good (morning|afternoon|evening), / })).toBeVisible();
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/calendar/);
    const { data } = await admin.from("profiles").select("onboarding_completed_at").eq("id", USERS.newcomer.id).single();
    expect(data!.onboarding_completed_at).not.toBeNull();
    // Saved, and shown on the profile.
    await page.goto("/profile#visibility");
    await expect(page.getByTestId("visibility-screens").getByRole("slider")).toHaveAttribute("aria-valuetext", "Public");
  } finally {
    await admin.from("organiser_acknowledgements").delete().eq("email", USERS.newcomer.email);
    await admin.from("profiles").update({ onboarding_completed_at: before!.onboarding_completed_at, visibility_screens: before!.visibility_screens, first_start: before!.first_start }).eq("id", USERS.newcomer.id);
  }
});
