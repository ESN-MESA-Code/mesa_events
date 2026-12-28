// The event's Chat space hears when its pretix page is up (round 2026-10-31).
// The advertising schedule and its Telegram posts are gone (round 2026-12-19).
import type { JobHandler } from "@/lib/jobs/runner";
import { statusThread } from "@/lib/jobs/chatStatus";
import { channelPublishedMessage } from "@/lib/chatMessages";

const CHANNEL_NAMES: Record<string, string> = { pretix: "pretix", esn: "ESN Activities" };

export const channelPublished: JobHandler = async (job, deps) => {
  const p = job.payload as { event_id: string; channel: string };
  const { data: event, error } = await deps.admin.from("events").select("id, title, chat_space_name, pretix_url").eq("id", p.event_id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!event) return { skipped: "event gone" };
  if (!event.chat_space_name) return { skipped: "no Chat space" };
  const link = p.channel === "pretix" ? event.pretix_url : null;
  if (p.channel === "pretix" && !link) return { skipped: "pretix link taken back" };
  await deps.google.chat.postMessage(event.chat_space_name, channelPublishedMessage(event.title, CHANNEL_NAMES[p.channel] ?? p.channel, link), `published-${p.channel}-${event.id}`, await statusThread(deps.admin, event.id));
  return { posted: true };
};
