// Error alerts to IT (round 2026-12-22): a short message to a Google Chat
// space through its incoming webhook (ALERT_CHAT_WEBHOOK_URL, docs/DEPLOY.md).
// Sent when a job gives up after its last attempt (lib/jobs/runner.ts), when
// a page, server action or API route throws (instrumentation.ts) and from the
// admin page's test button. Without the variable, and on staging, nothing is
// sent. The same alert (key) goes out at most once per 10 minutes per server
// instance, so one broken page does not flood the space. Never throws.
import { isStagingBuild } from "@/lib/staging";

const QUIET_MS = 10 * 60_000;
const recent = new Map<string, number>();

export interface AlertDeps {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  now?: () => number;
}

/** The webhook, only if it is a Google Chat one (the message may name members). */
export function alertWebhook(env: Record<string, string | undefined>): string | null {
  const url = env.ALERT_CHAT_WEBHOOK_URL?.trim();
  return url && /^https:\/\/chat\.googleapis\.com\//.test(url) ? url : null;
}

export async function sendAlert(key: string, text: string, deps: AlertDeps = {}): Promise<boolean> {
  const env = deps.env ?? process.env;
  const url = alertWebhook(env);
  if (!url || isStagingBuild()) return false;
  const now = (deps.now ?? Date.now)();
  const last = recent.get(key);
  if (last !== undefined && now - last < QUIET_MS) return false;
  recent.set(key, now);
  if (recent.size > 500) for (const [k, t] of recent) if (now - t >= QUIET_MS) recent.delete(k);
  const where = env.APP_BASE_URL?.replace(/\/+$/, "") || "MESA app";
  try {
    const res = await (deps.fetch ?? fetch)(url, {
      method: "POST",
      headers: { "content-type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ text: `⚠️ *${where}* – ${text}`.slice(0, 4000) }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** For tests: forget which alerts went out. */
export function resetAlertsForTests() {
  recent.clear();
}
