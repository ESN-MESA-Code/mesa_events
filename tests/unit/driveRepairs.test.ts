import { expect, it, vi } from "vitest";
import type { ActionContext } from "@/lib/actions/core";
import { chooseSeriesFolder, resolveEventFolder } from "@/lib/actions/playbook";

const event_id = "a0000000-0000-4000-8000-000000000001";

it.each(["workspace", "photos", "series"])("only IT may adopt a disputed %s folder", async (kind) => {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const act = (role: "events" | "admin") => {
    const ctx: ActionContext = {
      viewer: { id: "it-test", accepted: true, roles: [role], email: "it@example.org" },
      supabase: { rpc } as unknown as ActionContext["supabase"],
    };
    return kind === "series" ? chooseSeriesFolder(ctx, { event_id }) : resolveEventFolder(ctx, { event_id, kind, choice: "use" });
  };
  expect(await act("events")).toMatchObject({ ok: false, error: "forbidden" });
  expect(rpc).not.toHaveBeenCalled();
  expect(await act("admin")).toMatchObject({ ok: true });
  expect(rpc).toHaveBeenCalledWith(
    kind === "series" ? "choose_series_folder" : "resolve_event_folder",
    kind === "series" ? { event: event_id } : { event: event_id, folder_kind: kind, choice: "use" }
  );
});
