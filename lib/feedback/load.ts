// Participant feedback for the event's OC and the Board (event admin page,
// M2): event_feedback_summary() (migration 20261213000300). Averages and
// the distribution stay null below 3 responses; comments come without
// their rating.
import type { Db } from "@/lib/supabase/session";

export interface FeedbackSummary {
  responses: number;
  verified: { count: number; average: number | null; distribution: Record<"1" | "2" | "3" | "4" | "5", number> | null };
  /** Given through the unrecognised-browser flow for a row another browser checked in with. */
  unverified: { count: number; average: number | null };
  /** Averages are hidden below this many responses. */
  hidden_below: number;
  comments: { text: string; verified: boolean; created_at: string }[];
}

/** The event's feedback; null when the viewer is neither its OC nor an executive. */
export async function loadFeedbackSummary(supabase: Db, eventId: string): Promise<FeedbackSummary | null> {
  const { data, error } = await supabase.rpc("event_feedback_summary", { event: eventId });
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(`feedback summary: ${error.message}`);
  }
  return data as unknown as FeedbackSummary;
}

/** The fixed feedback link the OC shares in the event's WhatsApp group. */
export function feedbackUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/feedback`;
}

/** The WhatsApp message the event page offers to copy the day after. */
export function feedbackMessage(baseUrl: string, eventTitle: string): string {
  return `Thanks for coming to ${eventTitle}! 💛 How was it? Tell us in one tap: ${feedbackUrl(baseUrl)}`;
}
