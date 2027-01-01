// The database's health check (lib/databaseAwake.ts): one alert when it really is down, none for a hiccup.
import { afterEach, expect, it, vi } from "vitest";
import { databaseAwake } from "@/lib/databaseAwake";

afterEach(() => vi.restoreAllMocks());

const check = async (...answers: (string | null | Error)[]) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const alert = vi.fn<(key: string, text: string) => Promise<boolean>>(async () => true);
  const ask = vi.fn(async () => {
    const a = answers.shift()!;
    if (a instanceof Error) throw a;
    return a;
  });
  return { ok: await databaseAwake({ ask, alert, wait: async () => {} }), alert, ask };
};

it("it answers: no alert, asked once", async () => {
  const r = await check(null);
  expect([r.ok, r.ask.mock.calls.length, r.alert.mock.calls.length]).toEqual([true, 1, 0]);
});

it("a hiccup: asked again, no alert", async () => {
  const r = await check("timeout", null);
  expect([r.ok, r.ask.mock.calls.length, r.alert.mock.calls.length]).toEqual([true, 2, 0]);
});

it("down, whether it says so or throws: one alert with the reason", async () => {
  const r = await check("fetch failed", new Error("project is paused\nmore"));
  expect(r.ok).toBe(false);
  expect(r.alert).toHaveBeenCalledTimes(1);
  expect(r.alert.mock.calls[0]![1]).toContain("project is paused. Nobody");
});
