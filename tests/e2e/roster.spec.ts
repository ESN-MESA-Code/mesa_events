// The Events team's roster page (redesign 2026-12-29): from a free slot to
// the people who can take it, a person's month at a glance, changes with Undo.
import { USERS, admin, createCycle, createEvent } from "../helpers/local";
import { expect, test } from "./fixtures";

const cycles: string[] = [];
test.afterAll(async () => {
  if (!cycles.length) return;
  await admin.from("events").delete().in("cycle_id", cycles);
  await admin.from("planning_cycles").delete().in("id", cycles);
});

/**
 * Quiz (OC Olga, one of two helpers missing), Film at the same time (Vera
 * helps), Hike on another day (nobody). Vera and Hugo asked for the quiz,
 * Vera is on the film then; Victor asked for the hike.
 */
async function month(status: "allocated" | "confirmed") {
  const cycle = await createCycle({ status });
  cycles.push(cycle.id);
  const day = (d: string, h: string) => `${cycle.month.slice(0, 8)}${d}T${h}:00:00Z`;
  const tag = Math.random().toString(36).slice(2, 7);
  const base = { cycle_id: cycle.id, status: status === "confirmed" ? ("understaffed" as const) : ("scheduled" as const), budget: null };
  const quiz = await createEvent({ ...base, title: `Quiz ${tag}`, starts_at: day("12", "18"), ends_at: day("12", "21"), oc: USERS.oc, helpers: [USERS.member] });
  const film = await createEvent({ ...base, title: `Film ${tag}`, starts_at: day("12", "19"), ends_at: day("12", "22"), helpers_needed: 1, helpers: [USERS.volunteer1] });
  const hike = await createEvent({ ...base, title: `Hike ${tag}`, starts_at: day("20", "08"), ends_at: day("20", "17") });
  const wish = async (who: { id: string }, choices: Array<[string, number | null, number | null]>) => {
    const { data } = await admin.from("volunteer_responses").insert({ cycle_id: cycle.id, profile_id: who.id }).select("id").single();
    await admin.from("volunteer_choices").insert(choices.map(([event_id, oc_rank, helper_rank]) => ({ response_id: data!.id, event_id, oc_rank, helper_rank })));
  };
  await wish(USERS.helper, [[quiz.id, null, 2]]);
  await wish(USERS.volunteer1, [[quiz.id, null, 1], [film.id, null, 1]]);
  await wish(USERS.volunteer2, [[hike.id, 1, 3]]);
  const team = async (id: string) => {
    const { data } = await admin.from("assignments").select("role, profiles(full_name)").eq("event_id", id).eq("status", "active");
    return Object.fromEntries((data ?? []).map((a) => [(a.profiles as unknown as { full_name: string }).full_name, a.role]));
  };
  return { url: `/team/events/cycles/${cycle.id}/roster`, quiz, film, hike, team };
}

test("from what is missing to who can take it, and back with Undo", async ({ as }) => {
  const m = await month("allocated");
  const page = await as(USERS.events);
  await page.goto(m.url);
  const row = (t: string) => page.getByTestId(`roster-${t}`);

  await test.step("a free slot lists who can take it; the busy ones come last", async () => {
    await row(m.quiz.title).getByRole("button", { name: /Find a helper for/ }).click();
    const picker = page.getByTestId("add-picker");
    await expect(picker.locator("button[data-person]").first()).toHaveAccessibleName("Add Hugo Helper as Helper, Keen");
    await expect(picker.getByRole("button", { name: /Add Vera Volunteer/ })).toHaveAccessibleName(`Add Vera Volunteer as Helper, Top choice, On ${m.film.title} then`);
    await picker.getByRole("button", { name: /Add Hugo Helper/ }).click();
    await expect(row(m.quiz.title)).toContainText("Hugo Helper");
    // Nothing is missing there any more: the list of everybody is back.
    await expect(picker).toHaveCount(0);
    await expect.poll(() => m.team(m.quiz.id)).toEqual({ "Olga Organiser": "oc", "Mia Member": "helper", "Hugo Helper": "helper" });
  });

  await test.step("a person's month: on it, asked for it, busy, the rest", async () => {
    await page.getByTestId("pool").getByRole("button", { name: /Vera Volunteer/ }).click();
    await expect(row(m.film.title)).toHaveAttribute("data-standing", "on");
    await expect(row(m.quiz.title)).toHaveAttribute("data-standing", "clash");
    await expect(row(m.hike.title)).toHaveAttribute("data-standing", "other");
    await page.getByTestId("pool").getByRole("button", { name: /Victor Volunteer/ }).click();
    await expect(row(m.hike.title)).toHaveAttribute("data-standing", "asked");
  });

  await test.step("a new OC takes the place of the one before; Undo gives it back", async () => {
    await page.getByTestId("pool").getByRole("button", { name: /Victor Volunteer/ }).click();
    await row(m.quiz.title).getByRole("button", { name: "Hugo Helper", exact: true }).click();
    await row(m.quiz.title).getByRole("button", { name: /Make Hugo Helper OC/ }).click();
    await expect.poll(() => m.team(m.quiz.id)).toEqual({ "Olga Organiser": "helper", "Mia Member": "helper", "Hugo Helper": "oc" });
    const said = page.getByTestId("toast").filter({ hasText: "Olga Organiser now helps" });
    await said.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => m.team(m.quiz.id)).toEqual({ "Olga Organiser": "oc", "Mia Member": "helper", "Hugo Helper": "helper" });
  });

  await test.step("moving without dragging", async () => {
    await row(m.quiz.title).getByRole("button", { name: /Move Hugo Helper from/ }).click();
    await row(m.hike.title).getByRole("button", { name: /Move Hugo Helper here as Helper/ }).click();
    await expect.poll(() => m.team(m.hike.id)).toEqual({ "Hugo Helper": "helper" });
    await page.getByTestId("toast").filter({ hasText: "Hugo Helper moved" }).getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => m.team(m.quiz.id)).toEqual({ "Olga Organiser": "oc", "Mia Member": "helper", "Hugo Helper": "helper" });
    await expect.poll(() => m.team(m.hike.id)).toEqual({});
    // The page has it too: the dialog below speaks of what is shown.
    await expect(row(m.hike.title)).toHaveAttribute("data-open", "3");
  });

  await test.step("a removal is taken back with Undo, on the server too", async () => {
    await page.keyboard.press("Escape");
    await row(m.quiz.title).getByRole("button", { name: /Remove Mia Member/ }).click();
    await expect.poll(() => m.team(m.quiz.id)).not.toHaveProperty("Mia Member");
    await page.getByTestId("toast").filter({ hasText: "Mia Member removed" }).getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => m.team(m.quiz.id)).toEqual({ "Olga Organiser": "oc", "Mia Member": "helper", "Hugo Helper": "helper" });
    await expect(row(m.quiz.title)).toContainText("Mia Member");
  });

  await test.step("the event nobody is on, by itself and back", async () => {
    const nobody = page.getByRole("button", { name: "1 event has nobody" });
    await nobody.click();
    await expect(page.getByTestId("roster-board").locator("> li")).toHaveCount(1);
    await expect(row(m.hike.title)).toBeVisible();
    await nobody.click();
    await expect(page.getByTestId("roster-board").locator("> li")).toHaveCount(3);
  });

  await test.step("with places open, confirming is a warning that lists them", async () => {
    await expect(page.getByRole("button", { name: "Confirm roster", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Confirm incomplete roster" }).click();
    const dialog = page.getByTestId("confirm-dialog");
    await expect(dialog).toContainText("Nobody is on it (1)");
    await expect(dialog).toContainText(m.hike.title);
    await dialog.getByRole("button", { name: "Back to the roster" }).click();
    await page.getByRole("button", { name: "Re-run allocation" }).click();
    await expect(dialog).toContainText("it does not only fill the empty places");
    await dialog.getByRole("button", { name: "Cancel" }).click();
  });
});

test("the volunteers: quick filters, and the blacklist apart", async ({ as }) => {
  const m = await month("allocated");
  const { error } = await admin.from("volunteer_blacklist").insert({ profile_id: USERS.volunteer2.id, reason: "Two no-shows", added_by: "tests@mesa.invalid" });
  expect(error).toBeNull();
  try {
    const page = await as(USERS.events);
    await page.goto(m.url);
    const pool = page.getByTestId("pool");
    // Not among those who still need an event, and folded away.
    await expect(pool.getByTestId("pool-free")).toHaveText("No event yet (1)");
    await expect(pool.getByRole("button", { name: /Victor Volunteer/ })).toHaveCount(0);
    await pool.getByRole("button", { name: "Blacklisted (1)" }).click();
    await expect(pool.getByTestId("pool-blacklisted").getByRole("button", { name: /Victor Volunteer/ })).toBeVisible();
    await expect(pool.getByRole("button", { name: /Hugo Helper/ })).toContainText("0/–");
    // Victor asked for OC, but is not under his cap: he cannot be placed.
    await pool.getByRole("button", { name: /^Asked for OC/ }).click();
    await expect(pool.locator("button[data-person]")).toHaveCount(1);
    await pool.getByRole("button", { name: /^Under cap/ }).click();
    await expect(pool).toContainText("Nobody matches.");
    await pool.getByRole("button", { name: "Show everybody" }).click();
    await expect(pool.getByRole("button", { name: /Hugo Helper/ })).toBeVisible();
  } finally {
    await admin.from("volunteer_blacklist").delete().eq("profile_id", USERS.volunteer2.id);
  }
});

test("on a confirmed roster a change shows at once and waits for Undo", async ({ as }) => {
  const m = await month("confirmed");
  const page = await as(USERS.events);
  await page.goto(m.url);
  const quiz = page.getByTestId(`roster-${m.quiz.title}`);
  await quiz.getByRole("button", { name: /Remove Mia Member/ }).click();
  await expect(page.getByTestId("roster-waiting")).toContainText("1 change waits");
  await expect(quiz).toContainText("2 helpers missing");
  // Not saved yet, and taken back on the event itself.
  expect(await m.team(m.quiz.id)).toHaveProperty("Mia Member");
  await quiz.getByRole("button", { name: /Undo: keep Mia Member/ }).click();
  await expect(page.getByTestId("roster-waiting")).toHaveCount(0);
  await expect(quiz).toContainText("1 helper missing");
  // The next one is let through; the one taken back stays taken back.
  await quiz.getByRole("button", { name: /Remove Olga Organiser/ }).click();
  await expect.poll(() => m.team(m.quiz.id), { timeout: 20_000 }).toEqual({ "Mia Member": "helper" });
  await expect(page.getByTestId("roster-waiting")).toHaveCount(0);
});

test("with the keyboard alone, and on a phone", async ({ as }) => {
  const m = await month("allocated");
  const page = await as(USERS.events);
  await page.goto(m.url);
  await page.getByTestId(`roster-${m.hike.title}`).getByRole("button", { name: /Find an OC for/ }).focus();
  await page.keyboard.press("Enter");
  const picker = page.getByTestId("add-picker");
  await expect(picker).toBeFocused();
  await picker.locator("button[data-person]").first().focus();
  await expect(page.locator(":focus")).toHaveAccessibleName(/Add Victor Volunteer as OC, Top choice/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect.poll(() => m.team(m.hike.id)).toEqual({ "Victor Volunteer": "oc" });

  await page.setViewportSize({ width: 375, height: 700 });
  await page.reload();
  await expect(page.getByTestId("pool")).toBeHidden();
  await page.getByRole("button", { name: /^Volunteers/ }).click();
  await page.getByTestId("pool").getByRole("button", { name: /Vera Volunteer/ }).click();
  // The sheet makes room for the events.
  await expect(page.getByTestId("pool")).toBeHidden();
  await expect(page.getByTestId(`roster-${m.film.title}`)).toHaveAttribute("data-standing", "on");
});

test("the Board reads the roster and changes nothing", async ({ as }) => {
  const m = await month("allocated");
  const page = await as(USERS.board);
  await page.goto(m.url);
  const quiz = page.getByTestId(`roster-${m.quiz.title}`);
  await expect(quiz).toContainText("1 helper missing");
  await expect(page.getByRole("button", { name: /^(Remove|Add|Confirm|Re-run)/ })).toHaveCount(0);
  await quiz.getByRole("button", { name: "Mia Member" }).click();
  await expect(quiz).toHaveAttribute("data-standing", "on");
  await expect(page.getByRole("button", { name: /^(Remove|Add|Move|Make)/ })).toHaveCount(0);
  // Who asked for a place, to read.
  await page.keyboard.press("Escape");
  await quiz.getByRole("button", { name: /Who asked to be a helper/ }).click();
  await expect(page.getByTestId("add-picker")).toContainText("Hugo Helper");
});
