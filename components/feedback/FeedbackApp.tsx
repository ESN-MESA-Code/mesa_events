"use client";

// /feedback in the browser: recognised (the attendee key checked in to
// events of the last 14 days that still take feedback) → a card per unrated
// event; all rated → "You're all caught up"; unrecognised → the event and
// name picker. The server rendered with the key from the cookie; a key only
// in localStorage (cookie cleared) is copied back to the cookie and the page
// re-rendered, or – with cookies off – fetched once from /api/feedback.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarHeart, ExternalLink, Loader2 } from "lucide-react";
import { EventCard, type CardEvent } from "@/components/feedback/EventCard";
import { EventPicker } from "@/components/feedback/EventPicker";
import { loadForKey } from "@/components/feedback/api";
import { keyFromCookie, readAttendeeKey } from "@/lib/feedback/attendeeKey";
import { isRating, shortDay } from "@/lib/feedback/faces";
import { loadSavedDetails } from "@/lib/savedDetails";
import type { FeedbackEvent, RecentEvent } from "@/lib/feedback/public";

export function FeedbackApp({
  serverKey,
  events: initialEvents,
  recent,
  upcomingUrl,
  loadFailed,
  now,
}: {
  /** The key the server rendered with (from the cookie), or null. */
  serverKey: string | null;
  /** Events of this key that take feedback, rated ones included (my_rating). */
  events: FeedbackEvent[];
  /** "Were you at one of these?": events of the last 7 days. */
  recent: RecentEvent[];
  upcomingUrl: string | null;
  loadFailed: boolean;
  now: string;
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [key, setKey] = useState<string | null>(serverKey);
  const [events, setEvents] = useState(initialEvents);
  const [signAs, setSignAs] = useState("");
  const [picking, setPicking] = useState(false);
  // Cards stay on screen once shown (a rated card keeps its "Saved" state).
  const [shown, setShown] = useState<Set<string>>(() => new Set(initialEvents.filter((e) => e.my_rating === null).map((e) => e.event_id)));

  useEffect(() => {
    const k = readAttendeeKey();
    /* eslint-disable react-hooks/set-state-in-effect -- once, after reading browser storage */
    setSignAs(loadSavedDetails()?.first_name ?? "");
    setMounted(true);
    if (!k || k === serverKey) return;
    setKey(k);
    /* eslint-enable react-hooks/set-state-in-effect */
    // readAttendeeKey() wrote the cookie back: let the server render with it.
    if (keyFromCookie(document.cookie) === k) {
      router.refresh();
      return;
    }
    loadForKey(k).then((r) => {
      if (!r.ok) return;
      setEvents(r.data.open);
      setShown(new Set(r.data.open.map((e) => e.event_id)));
    });
  }, [serverKey, router]);

  const cards = events.filter((e) => shown.has(e.event_id));
  const rated = events.filter((e) => !shown.has(e.event_id) && e.my_rating !== null);
  const known = new Set(events.map((e) => e.event_id));
  const others = recent.filter((e) => !known.has(e.event_id)).map(toCard);

  if (loadFailed) {
    return (
      <Panel title="Something went wrong">
        <p className="text-sm text-gray-700">We couldn&apos;t load your events. Please try again in a moment.</p>
      </Panel>
    );
  }

  // Waiting for the browser's storage before choosing recognised / unrecognised.
  if (!serverKey && !mounted) {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-gray-600">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Looking for your events…
      </p>
    );
  }

  if (picking || events.length === 0) {
    if (others.length === 0 && events.length === 0) return <CaughtUp upcomingUrl={upcomingUrl} title="Nothing to rate right now" note="Feedback opens when an event starts and stays open for a week." />;
    return <EventPicker events={others} attendeeKey={key} signAs={signAs} now={now} onBack={events.length ? () => setPicking(false) : undefined} />;
  }

  return (
    <div className="space-y-5">
      {cards.length > 0 ? (
        <>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">How was it?</h1>
            <p className="mt-1 text-sm text-gray-700">One tap is enough. Your answers go to the organisers.</p>
          </div>
          {cards.map((e) => (
            <EventCard
              key={e.event_id}
              event={e}
              attendeeKey={key!}
              initialRating={isRating(e.my_rating) ? e.my_rating : null}
              signAs={signAs}
              now={now}
            />
          ))}
        </>
      ) : (
        <CaughtUp upcomingUrl={upcomingUrl} title="You're all caught up" note="Thanks for telling us how it was!" />
      )}

      {rated.length > 0 && (
        <section aria-labelledby="rated-title" className="rounded-3xl bg-white/70 p-4 ring-1 ring-black/5">
          <h2 id="rated-title" className="text-sm font-semibold text-gray-900">
            Already rated
          </h2>
          <ul className="mt-2 divide-y divide-gray-100">
            {rated.map((e) => (
              <li key={e.event_id} className="flex min-h-11 items-center gap-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 text-gray-800">
                  {e.title} <span className="text-gray-600">· {shortDay(e.starts_at)}</span>
                </span>
                <button type="button" onClick={() => setShown((ids) => new Set(ids).add(e.event_id))} className="min-h-11 rounded-lg px-2 font-semibold text-esn hover:underline">
                  Change<span className="sr-only"> your answer for {e.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <p className="text-center text-sm text-gray-700">
          At another event this week?{" "}
          <button type="button" onClick={() => setPicking(true)} className="min-h-11 font-semibold text-esn underline">
            Find it here
          </button>
        </p>
      )}
    </div>
  );
}

function toCard(e: RecentEvent): CardEvent {
  return { event_id: e.event_id, title: e.title, starts_at: e.starts_at, oc: e.oc };
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function CaughtUp({ upcomingUrl, title, note }: { upcomingUrl: string | null; title: string; note: string }) {
  return (
    <Panel title={title}>
      <CalendarHeart className="mx-auto my-3 h-10 w-10 text-esn-magenta" aria-hidden="true" />
      <p className="text-sm text-gray-700">{note}</p>
      {upcomingUrl && (
        <a
          href={upcomingUrl}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-esn px-4 text-base font-semibold text-white hover:bg-esn-dark"
        >
          See upcoming events
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
    </Panel>
  );
}
