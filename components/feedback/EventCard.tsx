"use client";

// One event on /feedback: the face scale saves the rating on tap, then the
// card opens "What could be better?" (only the OC and Board see it) and "Say
// thanks to the team" (a sugar note to the whole OC or chosen OCs, public
// ones after an OC's OK). Overwritable until the event closes for feedback.
import { useId, useRef, useState } from "react";
import { Check, Heart, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { FaceScale } from "@/components/feedback/FaceScale";
import { submit } from "@/components/feedback/api";
import { FACE_LABELS, shortDay, whenPhrase, type Rating } from "@/lib/feedback/faces";
import type { FeedbackOc } from "@/lib/feedback/public";

export interface CardEvent {
  event_id: string;
  title: string;
  starts_at: string;
  /** Feedback closes then (7 days after the event); unknown in the picker flow. */
  closes_at?: string | null;
  oc: FeedbackOc[];
}

const field =
  "w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-esn-accent";

export function EventCard({
  event,
  attendeeKey,
  participant,
  unverified,
  initialRating = null,
  signAs: initialSignAs = "",
  honeypot = false,
  now,
}: {
  event: CardEvent;
  attendeeKey: string;
  /** The row picked in the unrecognised-browser flow (sent with every save). */
  participant?: string | null;
  /** The picked row belongs to another browser: feedback counts separately. */
  unverified?: boolean;
  initialRating?: Rating | null;
  /** "Sign as": the first name cached at check-in. */
  signAs?: string;
  /** The unrecognised flow carries the honeypot field. */
  honeypot?: boolean;
  now: string;
}) {
  const id = useId();
  const [rating, setRating] = useState<Rating | null>(initialRating);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(initialRating ? "You rated this already – tap another face to change it." : null);
  const [error, setError] = useState<string | null>(null);
  const [improve, setImprove] = useState("");
  const [thanks, setThanks] = useState("");
  const [to, setTo] = useState<string[]>([]);
  // null until edited: follows the cached name, which the page reads after hydration.
  const [editedSignAs, setSignAs] = useState<string | null>(null);
  const signAs = editedSignAs ?? initialSignAs;
  const [isPublic, setIsPublic] = useState(true);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<null | "note" | "comment">(null);
  const trap = useRef<HTMLInputElement>(null);
  const website = () => (honeypot ? trap.current?.value || null : null);

  async function rate(next: Rating) {
    const before = rating;
    setRating(next);
    setSaving(true);
    setError(null);
    const r = await submit({ event: event.event_id, key: attendeeKey, rating: next, participant: participant ?? null, website: website() });
    setSaving(false);
    if (!r.ok) {
      setRating(before);
      setError(r.message);
      return;
    }
    setStatus(`Saved: “${FACE_LABELS[next]}”. Thank you!`);
  }

  function toggle(ocId: string | null) {
    if (ocId === null) return setTo([]);
    setTo((cur) => (cur.includes(ocId) ? cur.filter((x) => x !== ocId) : [...cur, ocId]));
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!improve.trim() && !thanks.trim()) return;
    setSending(true);
    setError(null);
    const r = await submit({
      event: event.event_id,
      key: attendeeKey,
      rating,
      improve: improve.trim() || null,
      thanks: thanks.trim() || null,
      thanksTo: to.length ? to : null,
      thanksPublic: isPublic,
      signAs: signAs.trim() || null,
      participant: participant ?? null,
      website: website(),
    });
    setSending(false);
    if (!r.ok) return setError(r.message);
    setDone(r.data.notes > 0 ? "note" : "comment");
  }

  const hasOc = event.oc.length > 0;
  const closes = event.closes_at ? shortDay(event.closes_at) : null;
  const nothingToSend = !improve.trim() && !thanks.trim();

  return (
    <article aria-labelledby={`${id}-title`} className="relative rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5" data-testid="feedback-card">
      <h2 id={`${id}-title`} className="text-lg leading-snug text-gray-900">
        You were at <strong className="font-bold">{event.title}</strong> {whenPhrase(event.starts_at, new Date(now))}. How was it?
      </h2>
      {unverified && <p className="mt-1 text-xs text-gray-600">This browser wasn&apos;t the one that checked in, so your rating is counted separately.</p>}

      <div className="mt-4">
        <FaceScale value={rating} onChange={rate} label={`How was ${event.title}?`} disabled={saving && rating === null} />
      </div>
      <p aria-live="polite" className="mt-2 flex min-h-5 items-center gap-1.5 text-sm text-gray-700">
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Saving…
          </>
        ) : (
          status && (
            <>
              <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> {status}
            </>
          )
        )}
      </p>
      {error && (
        <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {rating !== null && done === null && (
        <form onSubmit={send} className="mt-4 space-y-5 border-t border-gray-100 pt-4" noValidate>
          <div>
            <label htmlFor={`${id}-improve`} className="block text-sm font-semibold text-gray-900">
              What could be better? <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <p id={`${id}-improve-hint`} className="mb-1.5 text-xs text-gray-600">
              Only the organisers see this.
            </p>
            <textarea id={`${id}-improve`} aria-describedby={`${id}-improve-hint`} value={improve} onChange={(e) => setImprove(e.target.value)} maxLength={1000} rows={3} className={field} />
          </div>

          {hasOc && (
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-gray-900">
                Say thanks to the team <span className="font-normal text-gray-500">(optional)</span>
              </legend>
              <div role="group" aria-label="Who to thank" className="flex flex-wrap gap-2">
                <Chip pressed={to.length === 0} onClick={() => toggle(null)}>
                  Whole OC
                </Chip>
                {event.oc.map((o) => (
                  <Chip key={o.id} pressed={to.includes(o.id)} onClick={() => toggle(o.id)}>
                    {o.first_name}
                  </Chip>
                ))}
              </div>
              <div>
                <label htmlFor={`${id}-thanks`} className="sr-only">
                  Your thank-you
                </label>
                <textarea
                  id={`${id}-thanks`}
                  value={thanks}
                  onChange={(e) => setThanks(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="What made it great?"
                  className={field}
                />
              </div>
              <div>
                <label htmlFor={`${id}-sign`} className="block text-sm font-medium text-gray-800">
                  Sign as <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input id={`${id}-sign`} value={signAs} onChange={(e) => setSignAs(e.target.value)} maxLength={40} autoComplete="given-name" className={cn(field, "mt-1")} />
              </div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-gray-800">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-esn focus:ring-esn-accent" />
                <span>
                  Can be shown on their public board
                  <span className="block text-xs text-gray-600">{isPublic ? "It appears there once the team says OK." : "Only the team sees it."}</span>
                </span>
              </label>
            </fieldset>
          )}

          {honeypot && (
            // A field people never see or reach; bots fill it in.
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor={`${id}-website`}>Website</label>
              <input id={`${id}-website`} ref={trap} name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>
          )}

          <button
            type="submit"
            disabled={sending || nothingToSend}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-esn px-4 text-base font-semibold text-white transition-colors hover:bg-esn-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Heart className="h-5 w-5" aria-hidden="true" />}
            {sending ? "Sending…" : "Send"}
          </button>
        </form>
      )}

      {done && (
        <div role="status" className="mt-4 flex items-start gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="feedback-done">
          <Check className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{done === "note" ? "Thanks! Your note will reach the team." : "Thanks! The organisers will read it."}</span>
        </div>
      )}

      {closes && <p className="mt-3 text-xs text-gray-600">You can change your answer until {closes}.</p>}
    </article>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-esn focus-visible:ring-offset-1",
        pressed ? "border-esn bg-esn text-white" : "border-gray-300 bg-white text-gray-800 hover:border-esn"
      )}
    >
      {children}
    </button>
  );
}
