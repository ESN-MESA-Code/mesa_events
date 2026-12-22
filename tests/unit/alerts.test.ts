import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertWebhook, resetAlertsForTests, sendAlert } from "@/lib/alerts";
import { runDueJobs, type Job, type JobDeps } from "@/lib/jobs/runner";

const HOOK = "https://chat.googleapis.com/v1/spaces/AAA/messages?key=k&token=t";
const env = { ALERT_CHAT_WEBHOOK_URL: HOOK, APP_BASE_URL: "https://events.esnmesa.org/" };

function fakeFetch(ok = true) {
  return vi.fn(async (...args: [string | URL | Request, RequestInit?]) => (void args, new Response("{}", { status: ok ? 200 : 500 })));
}

beforeEach(() => resetAlertsForTests());
afterEach(() => vi.unstubAllEnvs());

describe("alertWebhook", () => {
  it("takes only a Google Chat webhook", () => {
    expect(alertWebhook({ ALERT_CHAT_WEBHOOK_URL: ` ${HOOK} ` })).toBe(HOOK);
    expect(alertWebhook({ ALERT_CHAT_WEBHOOK_URL: "https://example.org/hook" })).toBeNull();
    expect(alertWebhook({ ALERT_CHAT_WEBHOOK_URL: "" })).toBeNull();
    expect(alertWebhook({})).toBeNull();
  });
});

describe("sendAlert", () => {
  it("posts the text with the app's address to the webhook", async () => {
    const f = fakeFetch();
    expect(await sendAlert("k", "something broke", { env, fetch: f })).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(HOOK);
    expect(JSON.parse(init!.body as string)).toEqual({ text: "⚠️ *https://events.esnmesa.org* – something broke" });
  });

  it("sends nothing without a webhook or on staging", async () => {
    const f = fakeFetch();
    expect(await sendAlert("k", "x", { env: {}, fetch: f })).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "staging");
    expect(await sendAlert("k", "x", { env, fetch: f })).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the same alert once per 10 minutes", async () => {
    const f = fakeFetch();
    let t = 1_000_000;
    const deps = { env, fetch: f, now: () => t };
    expect(await sendAlert("same", "a", deps)).toBe(true);
    t += 9 * 60_000;
    expect(await sendAlert("same", "a", deps)).toBe(false);
    expect(await sendAlert("other", "b", deps)).toBe(true);
    t += 60_000;
    expect(await sendAlert("same", "a", deps)).toBe(true);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("never throws when the webhook fails", async () => {
    const boom = vi.fn(async () => {
      throw new Error("network down");
    });
    expect(await sendAlert("k", "x", { env, fetch: boom as unknown as typeof fetch })).toBe(false);
    expect(await sendAlert("k2", "x", { env, fetch: fakeFetch(false) })).toBe(false);
  });
});

describe("runDueJobs alerts", () => {
  function deps(jobs: Partial<Job>[]) {
    const calls: string[] = [];
    let batch = 0;
    const admin = {
      rpc: vi.fn(async (name: string) => {
        calls.push(name);
        if (name === "claim_jobs") return { data: batch++ === 0 ? jobs : [], error: null };
        return { data: null, error: null };
      }),
    };
    return { calls, deps: { admin, google: {}, env, baseUrl: "https://events.esnmesa.org" } as unknown as JobDeps };
  }

  it("alerts IT when a job fails its last attempt, not before", async () => {
    const f = fakeFetch();
    vi.stubGlobal("fetch", f);
    try {
      const { deps: d } = deps([
        { id: 1, kind: "chat.sync", attempts: 2, max_attempts: 5 },
        { id: 2, kind: "backup.export", attempts: 5, max_attempts: 5 },
      ]);
      const failing = async () => {
        throw new Error("Drive said 403");
      };
      const summary = await runDueJobs(d, { "chat.sync": failing, "backup.export": failing });
      expect(summary.failed).toBe(2);
      expect(f).toHaveBeenCalledTimes(1);
      const text = JSON.parse(f.mock.calls[0]![1]!.body as string).text as string;
      expect(text).toContain("*backup.export* (#2) gave up after 5 attempts: Drive said 403");
      expect(text).toContain("https://events.esnmesa.org/admin");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
