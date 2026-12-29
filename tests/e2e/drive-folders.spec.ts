// The app stopped at an event's Drive folder (2026-12-27): the Playbook and
// Hand-in tabs say why and offer the way on; only IT may take
// over a folder the app did not make.
import { USERS, admin, createEvent, hoursFromNow } from "../helpers/local";
import { expect, test } from "./fixtures";

test("a stopped workspace and photo folder: reason, new folder, taking over", async ({ as }) => {
  const e = await createEvent({ title: `Drive stop ${Date.now()}`, starts_at: hoursFromNow(-3), oc: USERS.oc });
  try {
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: null, drive_problem: "namesake", candidate_id: `cand-${e.id}`, candidate_url: "https://drive.google.com/drive/folders/cand" });
    await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: `bin-${e.id}`, folder_url: "https://drive.google.com/drive/folders/bin", drive_problem: "trashed" });

    const oc = await as(USERS.oc);
    await oc.goto(`/events/${e.id}/playbook`);
    const note = oc.getByTestId("drive-problem-workspace");
    await expect(note).toBeVisible();
    await expect(note).toContainText("already has a folder with this name");
    await expect(note.getByRole("button", { name: "Use this folder" })).toHaveCount(0);
    await oc.goto(`/events/${e.id}/hand-in#photos`);
    const photos = oc.getByTestId("drive-problem-photos");
    await expect(photos).toContainText("in Drive's bin");
    await expect(photos).toBeVisible();
    await expect(oc.getByTestId("open-photo-folder")).toHaveCount(0);
    await expect(oc.getByRole("link", { name: "Open folder" })).toHaveCount(0);
    if (process.env.SHOTS) await photos.screenshot({ path: `${process.env.SHOTS}/photos-note.png` });
    await photos.getByRole("button", { name: "Make a new folder" }).click();
    await expect.poll(async () => (await admin.from("event_photo_folders").select("replaced_ids").eq("event_id", e.id).single()).data?.replaced_ids).toEqual([`bin-${e.id}`]);

    const events = await as(USERS.events);
    await events.goto("/team/events");
    await expect(events.getByTestId("drive-repairs")).toHaveCount(0);
    await events.goto(`/events/${e.id}/playbook`);
    await expect(events.getByTestId("drive-problem-workspace").getByRole("button", { name: "Use this folder" })).toHaveCount(0);
    const itUser = await as(USERS.admin);
    await itUser.goto(`/events/${e.id}/playbook`);
    if (process.env.SHOTS) await itUser.getByTestId("workspace").screenshot({ path: `${process.env.SHOTS}/ws-note.png` });
    await itUser.getByTestId("drive-problem-workspace").getByRole("button", { name: "Use this folder" }).click();
    await expect.poll(async () => (await admin.from("activity_log").select("details").eq("event_id", e.id).eq("entity", "event_workspaces")).data?.length).toBe(1);
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
  }
});

test("an event without a series: said on its page, the team picks one there is or a new one, and may change it", async ({ as }) => {
  const tag = Date.now();
  const e = await createEvent({ title: `Berlin ${tag}x`, type: "weekend_trip", starts_at: hoursFromNow(24 * 20), oc: USERS.oc, helpers: [USERS.helper] });
  const { data: place } = await admin.from("drive_series").insert({ category: "Day Trips", name: `Salt mine ${tag}x` }).select("id").single();
  await admin.from("event_formats").insert({ name: `Salt mine ${tag}x`, type: "day_trip", drive_series_id: place!.id });
  const row = async () => (await admin.from("events").select("event_formats(name, drive_series(category, name))").eq("id", e.id).single()).data;
  try {
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${e.id}`);
    await oc.getByText("Choose event series").click();
    const form = oc.getByTestId("series-form");
    await expect(form).toBeVisible();
    await expect(form.getByLabel("No, but it may come again")).toBeChecked();
    await expect(form.getByLabel("Where in Drive?")).toHaveValue("Weekend Trips");
    await expect(form.getByLabel("Name of the series")).toHaveValue(`Berlin ${tag}x`);
    if (process.env.SHOTS) await oc.getByTestId("event-series").screenshot({ path: `${process.env.SHOTS}/series-form.png` });
    await form.getByRole("button", { name: "Save" }).click();
    await expect(oc.getByTestId("series")).toContainText(`Weekend Trips / Berlin ${tag}x`);
    expect((await row())?.event_formats).toEqual({ name: `Berlin ${tag}x`, drive_series: { category: "Weekend Trips", name: `Berlin ${tag}x` } });
    if (process.env.SHOTS) await oc.getByTestId("event-series").screenshot({ path: `${process.env.SHOTS}/series-set.png` });

    // One there is: its place comes with it, no second question.
    await oc.getByTestId("series").getByRole("button", { name: "Change" }).click();
    await form.getByLabel("Yes, it is a run of …").check();
    await form.getByRole("combobox", { name: "Series" }).fill(`Salt mine ${tag}`);
    await form.getByRole("option", { name: new RegExp(`Salt mine ${tag}x`) }).click();
    await expect(form.getByLabel("Where in Drive?")).toHaveCount(0);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(oc.getByTestId("series")).toContainText(`Day Trips / Salt mine ${tag}x`);

    // Only once: a place, no series.
    await oc.getByTestId("series").getByRole("button", { name: "Change" }).click();
    await form.getByLabel("No, it happens only once").check();
    await form.getByLabel("Name in Drive").fill(`Jubilee ${tag}x`);
    // No folder yet: nothing moves, nothing is said about it.
    await expect(form.getByTestId("series-moves")).toHaveCount(0);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(oc.getByTestId("series")).toContainText("it happens once");
    expect((await row())?.event_formats).toBeNull();
    // The description does not ask again.
    await oc.goto(`/events/${e.id}/description`);
    await expect(oc.getByTestId("description-meta").or(oc.getByTestId("template-start")).first()).toBeVisible();
    await expect(oc.getByTestId("event-series")).toHaveCount(0);
    await oc.goto(`/events/${e.id}`);

    // A title that contradicts the date: said, not changed.
    await expect(oc.getByTestId("title-doubt")).toHaveCount(0);
    await admin.from("events").update({ title: `Berlin ${tag}x – 01.01.2020` }).eq("id", e.id);
    await oc.reload();
    await expect(oc.getByTestId("title-doubt")).toContainText("The title says “01.01.2020”");

    // Who does not run the event is not asked.
    const member = await as(USERS.member);
    await member.goto(`/events/${e.id}`);
    await expect(member.getByTestId("event-series")).toHaveCount(0);
    await expect(member.getByTestId("title-doubt")).toHaveCount(0);
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
    await admin.from("event_formats").delete().like("name", `%${tag}x`);
    await admin.from("drive_series").delete().like("name", `%${tag}x`);
  }
});

test("a workspace that is another event's too: no way into it for the team, IT gets to look", async ({ as }) => {
  const e = await createEvent({ title: `Two owners ${Date.now()}`, starts_at: hoursFromNow(-3), oc: USERS.oc, helpers: [USERS.helper] });
  const url = `https://drive.google.com/drive/folders/both-${e.id}`;
  const files = [{ id: "plan", name: "plan.pdf", mime_type: "application/pdf", url: `https://drive.google.com/file/d/plan-${e.id}/view`, folder: false, app: false, modified_at: null }];
  try {
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: `both-${e.id}`, folder_url: url, folder_path: "Day Trips/Berlin/December", files });
    const helper = await as(USERS.helper);
    await helper.goto(`/events/${e.id}/playbook`);
    await expect(helper.getByTestId("workspace-folder")).toHaveAttribute("href", url);
    await expect(helper.getByTestId("workspace-folder")).toContainText("Day Trips / Berlin / December");
    await helper.goto(`/events/${e.id}`);
    // In the header, on every tab.
    for (const tab of ["", "/description"]) {
      await helper.goto(`/events/${e.id}${tab}`);
      await expect(helper.getByTestId("event-drive")).toHaveAttribute("href", url);
    }
    await helper.goto(`/events/${e.id}/playbook?files=open#workspace`);
    await expect(helper.getByTestId("workspace").getByRole("link", { name: /plan\.pdf/ })).toBeVisible();
    await admin.from("event_workspaces").update({ drive_problem: "conflict" }).eq("event_id", e.id);
    for (const who of [USERS.helper, USERS.oc]) {
      const page = await as(who);
      for (const path of ["", "/playbook"]) {
        await page.goto(`/events/${e.id}${path}`);
        if (path) await expect(page.getByTestId("drive-problem-workspace")).toContainText("Another event has the same folder");
        const html = await page.content();
        expect(html).not.toContain(`both-${e.id}`);
        expect(html).not.toContain(`plan-${e.id}`);
      }
    }
    const itUser = await as(USERS.admin);
    await itUser.goto(`/events/${e.id}/playbook`);
    const note = itUser.getByTestId("drive-problem-workspace");
    await expect(note.getByRole("link", { name: "Look at it" })).toHaveAttribute("href", url);
    // It is not one to take over: only a new one helps.
    await expect(note.getByRole("button", { name: "Use this folder" })).toHaveCount(0);
    await expect(note.getByRole("button", { name: "Make a new folder" })).toBeVisible();
    await itUser.goto("/admin");
    const item = itUser.getByTestId("drive-repairs").getByRole("listitem").filter({ hasText: e.title });
    await expect(item.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", url);
    await expect(item.getByRole("link", { name: "Decide on the Playbook tab" })).toBeVisible();
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
  }
});

test("one of the app's Docs cannot be found: the tab says which, and the team has it made again", async ({ as }) => {
  const e = await createEvent({ title: `Doc lost ${Date.now()}`, starts_at: hoursFromNow(-3), oc: USERS.oc });
  try {
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: `f-${e.id}`, folder_url: "https://drive.google.com/drive/folders/f", info_doc_id: "lost", file_problems: { info: "missing", description: "duplicate" } });
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${e.id}/playbook`);
    const notes = oc.getByTestId("file-problems");
    await expect(notes).toContainText("Event info cannot be found in Drive any more.");
    await expect(notes).toContainText("Event description has a copy next to it");
    if (process.env.SHOTS) await oc.getByTestId("workspace").screenshot({ path: `${process.env.SHOTS}/file-note.png` });
    // Only for the one the app cannot be sure about.
    await expect(notes.getByRole("button", { name: "Make it again" })).toHaveCount(1);
    await notes.getByRole("button", { name: "Make it again" }).click();
    await expect.poll(async () => (await admin.from("event_workspaces").select("info_doc_id, file_problems").eq("event_id", e.id).single()).data).toEqual({ info_doc_id: null, file_problems: { description: "duplicate" } });
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
  }
});

test("the team says which document is the plan: one the app found, or another by its link", async ({ as }) => {
  const e = await createEvent({ title: `Plan choice ${Date.now()}`, oc: USERS.oc, helpers: [USERS.helper] });
  const row = async () => (await admin.from("event_workspaces").select("plan_doc_id, plan_found, file_problems").eq("event_id", e.id).single()).data;
  try {
    const { data: series } = await admin.from("drive_series").select("id").limit(1).maybeSingle();
    await admin.from("event_workspaces").upsert({ event_id: e.id, series_id: series?.id ?? null, folder_id: `f-${e.id}`, folder_url: "https://drive.google.com/drive/folders/f", files: [], file_problems: { plan: "choose" }, plan_found: [{ id: "nested-plan-1", name: "Handover Berlin" }] });
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${e.id}/playbook`);
    await expect(oc.getByTestId("file-problems")).toContainText("may be there already");
    await expect(oc.getByTestId("file-problems").getByRole("button", { name: "Make a new one" })).toBeVisible();
    if (process.env.SHOTS) await oc.getByTestId("workspace").screenshot({ path: `${process.env.SHOTS}/plan-choice.png` });
    await oc.getByRole("button", { name: "This is the plan: Handover Berlin" }).click();
    await expect.poll(row).toEqual({ plan_doc_id: "nested-plan-1", plan_found: [], file_problems: {} });

    await oc.reload();
    await oc.getByTestId("workspace").locator("summary").first().click();
    const picker = oc.getByTestId("plan-picker");
    await picker.getByText("Your plan is another document?").click();
    await picker.getByLabel("Link of the document").fill("nonsense!");
    await picker.getByRole("button", { name: "Use this document" }).click();
    await expect(picker.getByRole("alert")).toContainText("Paste the link of a Google Doc");
    await picker.getByLabel("Link of the document").fill("https://docs.google.com/document/d/another-plan-2/edit");
    await picker.getByRole("button", { name: "Use this document" }).click();
    await expect.poll(async () => (await row())!.plan_doc_id).toBe("another-plan-2");

    const member = await as(USERS.member);
    await member.goto(`/events/${e.id}/playbook`);
    await expect(member.getByTestId("workspace")).toBeVisible();
    await expect(member.getByTestId("plan-picker")).toHaveCount(0);
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
  }
});

test("a members' event with an album open to guests: only the OC and IT get to it, to undo that", async ({ as }) => {
  const e = await createEvent({ title: `Guest album ${Date.now()}`, starts_at: hoursFromNow(-3), oc: USERS.oc, helpers: [USERS.helper] });
  const url = `https://drive.google.com/drive/folders/guests-${e.id}`;
  const shortcut = { id: "s", name: "Photos", mime_type: "application/vnd.google-apps.shortcut", url, folder: false, app: true, modified_at: null };
  try {
    await admin.from("events").update({ audience: "members" }).eq("id", e.id);
    await admin.from("event_photo_folders").upsert({ event_id: e.id, folder_id: `guests-${e.id}`, folder_url: url, folder_path: "Internal Events/x" });
    await admin.from("event_workspaces").upsert({ event_id: e.id, folder_id: `f-${e.id}`, folder_url: "https://drive.google.com/drive/folders/f", files: [shortcut] });
    const helper = await as(USERS.helper);
    await helper.goto(`/events/${e.id}/playbook`);
    await helper.getByTestId("workspace").locator("summary").first().click();
    await expect(helper.getByTestId("workspace-app-docs").getByRole("link", { name: /Photos/ })).toBeVisible();
    await admin.from("event_photo_folders").update({ drive_problem: "guests" }).eq("event_id", e.id);

    await helper.reload();
    await expect(helper.getByTestId("workspace")).toBeVisible();
    expect(await helper.content()).not.toContain(url);
    await helper.goto(`/events/${e.id}/hand-in#photos`);
    await expect(helper.getByTestId("drive-problem-photos")).toContainText("shared with others");
    expect(await helper.content()).not.toContain(url);

    // The same tab: another page first, or the "#photos" address would not load again.
    const oc = await as(USERS.oc);
    await oc.goto(`/events/${e.id}`);
    await oc.goto(`/events/${e.id}/hand-in#photos`);
    await expect(oc.getByTestId("fix-sharing")).toHaveAttribute("href", url);
    await expect(oc.locator(`a[href="${url}"]`)).toHaveCount(1);
    await expect(oc.getByTestId("open-photo-folder")).toHaveCount(0);
    await expect(oc.getByRole("button", { name: "Check again" })).toBeVisible();
    if (process.env.SHOTS) await oc.getByTestId("photo-folder").screenshot({ path: `${process.env.SHOTS}/guests-note.png` });

    // IT has it in its list, until it is put right.
    const itUser = await as(USERS.admin);
    await itUser.goto("/admin");
    const item = itUser.getByTestId("drive-repairs").getByRole("listitem").filter({ hasText: e.title });
    await expect(item.getByRole("link", { name: "Photo folder" })).toHaveAttribute("href", url);
    if (process.env.SHOTS) await itUser.getByTestId("drive-repairs").screenshot({ path: `${process.env.SHOTS}/repairs.png` });
    await admin.from("event_photo_folders").update({ drive_problem: null }).eq("event_id", e.id);
    await itUser.reload();
    await expect(itUser.getByTestId("site-access")).toBeVisible();
    await expect(itUser.getByTestId("drive-repairs").getByText(e.title)).toHaveCount(0);

    const again = await as(USERS.helper);
    await again.goto(`/events/${e.id}`);
    await again.goto(`/events/${e.id}/hand-in#photos`);
    await expect(again.getByTestId("open-photo-folder")).toHaveAttribute("href", url);
  } finally {
    await admin.from("jobs").delete().eq("event_id", e.id);
    await admin.from("events").delete().eq("id", e.id);
  }
});
