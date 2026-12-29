import { describe, expect, it } from "vitest";
import { chatLink, driveLink, type EventLinksInput } from "@/lib/eventLinks";

const ws = { folder_url: "https://drive/x", folder_path: "Hikes/Tegernsee/2026 WiSe", series_id: "s", drive_problem: null };
const base: EventLinksInput = { id: "e", status: "confirmed", upcoming: true, isEvents: false, chat: { url: "https://chat/x", requested: true }, workspace: ws };

describe("the event header's links", () => {
  it("open once there is something, also after the event and when it is cancelled", () => {
    for (const more of [{}, { upcoming: false, status: "completed" }, { status: "cancelled" }]) {
      expect(chatLink({ ...base, ...more })).toEqual({ state: "open", href: "https://chat/x" });
      expect(driveLink({ ...base, ...more })).toEqual({ state: "open", href: "https://drive/x", title: "Hikes / Tegernsee / 2026 WiSe" });
    }
  });
  it("the Chat space: being made, made by the Events team, or with the roster", () => {
    const none = { ...base, chat: { url: null, requested: false } };
    expect(chatLink({ ...base, chat: { url: null, requested: true } })).toMatchObject({ state: "waiting", text: "Chat space is being created" });
    expect(chatLink({ ...none, isEvents: true })).toEqual({ state: "create" });
    expect(chatLink({ ...none, isEvents: true, status: "draft" })).toBeNull();
    expect(chatLink(none)).toMatchObject({ state: "waiting" });
    expect(chatLink({ ...none, upcoming: false })).toBeNull();
  });
  it("the Drive folder: why there is none yet", () => {
    const none = { ...ws, folder_url: null };
    expect(driveLink({ ...base, workspace: none })).toMatchObject({ text: "Drive folder is being created" });
    expect(driveLink({ ...base, workspace: none, status: "scheduled" })).toMatchObject({ text: "Drive folder comes with the confirmed roster" });
    expect(driveLink({ ...base, workspace: null })).toMatchObject({ text: "Set up Drive folder", href: "/events/e#series" });
    expect(driveLink({ ...base, workspace: null, upcoming: false })).toBeNull();
    expect(driveLink({ ...base, workspace: null, status: "cancelled" })).toBeNull();
  });
  it("never leads into a folder the app stopped at", () => {
    const link = driveLink({ ...base, workspace: { ...ws, drive_problem: "conflict" } });
    expect(link).toMatchObject({ state: "waiting", href: "/events/e/playbook#workspace" });
    expect(JSON.stringify(link)).not.toContain("drive/x");
  });
});
