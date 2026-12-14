// The browser side of /api/feedback (app/api/feedback/route.ts).
import type { FeedbackEvent, RecentEvent } from "@/lib/feedback/public";
import { feedbackErrorMessage } from "@/lib/feedback/faces";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; message: string };

async function call<T>(init: RequestInit, query = ""): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api/feedback${query}`, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...init.headers } });
    const body = (await res.json()) as ApiResult<T>;
    if (body.ok) return body;
    return { ok: false, error: body.error, message: feedbackErrorMessage(body.error, body.message) };
  } catch {
    return { ok: false, error: "failed", message: "No connection – please try again." };
  }
}

/** Only when the key could not travel as the cookie (cookies off): the page is rendered without it. */
export function loadForKey(key: string) {
  return call<{ open: FeedbackEvent[]; recent: RecentEvent[] }>({ method: "GET" }, `?key=${encodeURIComponent(key)}`);
}

export function searchNames(event: string, prefix: string, key: string) {
  return call<{ participant_id: string; label: string }[]>({ method: "POST", body: JSON.stringify({ action: "names", event, prefix, key }) });
}

export function claim(event: string, participant: string, key: string) {
  return call<"linked" | "already_yours" | "unverified">({ method: "POST", body: JSON.stringify({ action: "claim", event, participant, key }) });
}

export interface SubmitBody {
  event: string;
  key: string;
  rating?: number | null;
  improve?: string | null;
  thanks?: string | null;
  thanksTo?: string[] | null;
  thanksPublic?: boolean;
  signAs?: string | null;
  participant?: string | null;
  website?: string | null;
}

export function submit(body: SubmitBody) {
  return call<{ verified: boolean; rated: boolean; notes: number }>({ method: "POST", body: JSON.stringify({ action: "submit", ...body }) });
}
