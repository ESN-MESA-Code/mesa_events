import { isBoard } from "@/lib/roles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeartHandshake, MessageSquareText, Send, Star } from "lucide-react";
import { Panel } from "@/components/Panel";
import { EmptyState } from "@/components/ui";
import { loadEventForPage } from "@/lib/events";
import { appreciationEnabled } from "@/lib/features";
import { appBaseUrl } from "@/lib/env";
import { feedbackMessage, feedbackUrl, loadFeedbackSummary } from "@/lib/feedback/load";
import { loadEventParticipantNotes } from "@/lib/feedback/notes";
import { FACE_LABELS, distributionBars } from "@/lib/feedback/faces";
import { formatShortDate, nowMs } from "@/lib/dates";
import { plural } from "@/lib/plural";
import { CopyMessage, ParticipantNoteActions } from "./FeedbackClient";

export const metadata: Metadata = { title: "Feedback" };

/**
 * Participant feedback of one event (M2), for its OC and the executives:
 * ratings (average and distribution from 3 responses; unverified ones
 * apart), "What could be better?" comments, the WhatsApp message with the
 * /feedback link, and the participants' thank-yous waiting for an OK.
 */
export default async function EventFeedbackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { event, supabase, viewer, isOc } = await loadEventForPage(id);
  if (!(await appreciationEnabled()) || !(isOc || isBoard(viewer.roles))) notFound();

  const [summary, notes] = await Promise.all([loadFeedbackSummary(supabase, id), loadEventParticipantNotes(supabase, id)]);
  if (!summary) notFound();
  const base = appBaseUrl();
  const started = Date.parse(event.starts_at) <= nowMs();
  const v = summary.verified;
  const shown = v.average !== null && v.distribution !== null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-6">
        <Panel title="How it was" icon={Star} testId="feedback-summary" description="From participants on the feedback page. Only you (the OC) and the Board see this.">
          {summary.responses === 0 ? (
            <EmptyState>{started ? "No feedback yet – share the link with the participants." : "Feedback opens when the event starts."}</EmptyState>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-gray-700">
                <span className="font-semibold text-gray-900">{plural(v.count, "response")}</span>
                {summary.unverified.count > 0 && ` · plus ${summary.unverified.count} unverified (counted apart)`}
              </p>
              {shown ? (
                <>
                  <p className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold tabular-nums text-gray-900" data-testid="feedback-average">
                      {v.average!.toFixed(1)}
                    </span>
                    <span className="text-sm text-gray-600">out of 5 on average</span>
                  </p>
                  <ul className="space-y-1.5" aria-label="Ratings">
                    {distributionBars(v.distribution!)
                      .reverse()
                      .map((b) => (
                        <li key={b.rating} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-sm">
                          <span className="text-gray-700">{FACE_LABELS[b.rating]}</span>
                          <span className="h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                            <span className="block h-full rounded-full bg-esn" style={{ width: `${b.width}%` }} />
                          </span>
                          <span className="text-right tabular-nums text-gray-900">{b.count}</span>
                        </li>
                      ))}
                  </ul>
                </>
              ) : (
                <p className="rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700" data-testid="feedback-hidden">
                  Not enough responses yet – the average shows from {summary.hidden_below} responses, so nobody&apos;s answer stands out.
                </p>
              )}
              {summary.unverified.count > 0 && summary.unverified.average !== null && (
                <p className="text-xs text-gray-600">Unverified responses: {summary.unverified.average.toFixed(1)} on average.</p>
              )}
            </div>
          )}
        </Panel>

        <Panel title="What could be better?" icon={MessageSquareText} count={summary.comments.length || undefined}>
          {summary.comments.length === 0 ? (
            <EmptyState>No comments yet.</EmptyState>
          ) : (
            <ul className="space-y-3" data-testid="feedback-comments">
              {summary.comments.map((c, i) => (
                <li key={i} className="rounded-xl bg-gray-50 px-3 py-2.5 text-sm">
                  <p className="whitespace-pre-line break-words text-gray-900">{c.text}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {formatShortDate(c.created_at)}
                    {!c.verified && " · unverified"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Ask for feedback" icon={Send} description="Post this in the event's WhatsApp group the day after.">
          <CopyMessage message={feedbackMessage(base, event.title)} url={feedbackUrl(base)} />
        </Panel>

        <Panel title="Participant notes waiting for your OK" icon={HeartHandshake} id="waiting" count={notes.length || undefined} countTone="amber" testId="participant-notes">
          {notes.length === 0 ? (
            <EmptyState>Nothing waiting. Public thank-yous from participants show up here first.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm" data-testid="participant-note">
                  <p className="text-xs font-medium text-gray-600">
                    {n.author_label} → {n.batch_size > 1 ? `OC (${n.recipients.join(", ")})` : (n.recipients[0] ?? n.recipient_name)} · {formatShortDate(n.created_at)}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-gray-900">{n.body}</p>
                  <ParticipantNoteActions noteId={n.id} batch={n.batch_size > 1} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
