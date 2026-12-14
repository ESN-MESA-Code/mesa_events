"use client";

// Unrecognised browser (no key, or nothing checked in with it – an in-app
// browser, a new phone, iOS clearing storage): pick the event, find your
// first name on its list ("Maria K.", from 2 letters), and this browser's
// key is linked to that check-in – or, when another browser already holds
// it, the feedback is taken but counted as unverified.
import { useEffect, useId, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { EventCard, type CardEvent } from "@/components/feedback/EventCard";
import { claim, searchNames } from "@/components/feedback/api";
import { shortDay } from "@/lib/feedback/faces";
import { persistKey, readAttendeeKey, visitKey } from "@/lib/feedback/attendeeKey";

type Step = { kind: "events" } | { kind: "name"; event: CardEvent } | { kind: "card"; event: CardEvent; participant: string | null; unverified: boolean; linked: boolean };

export function EventPicker({ events, attendeeKey: known, signAs, now, onBack }: { events: CardEvent[]; attendeeKey: string | null; signAs: string; now: string; onBack?: () => void }) {
  const [step, setStep] = useState<Step>({ kind: "events" });
  // This browser's key: made (and kept for next time) once an event is picked.
  const [attendeeKey, setAttendeeKey] = useState<string | null>(known);

  if (step.kind === "card") {
    return (
      <div className="space-y-4">
        {step.linked && (
          <p role="status" className="rounded-2xl bg-white px-4 py-3 text-sm text-gray-700 ring-1 ring-black/5">
            Got it – this browser will recognise you after your next check-in too.
          </p>
        )}
        <EventCard event={step.event} attendeeKey={attendeeKey!} participant={step.participant} unverified={step.unverified} signAs={signAs} honeypot now={now} />
        <BackButton onClick={() => setStep({ kind: "events" })}>Another event</BackButton>
      </div>
    );
  }

  if (step.kind === "name") {
    return (
      <NameSearch
        event={step.event}
        attendeeKey={attendeeKey!}
        onBack={() => setStep({ kind: "events" })}
        onPicked={(participant, result) =>
          setStep({
            kind: "card",
            event: step.event,
            // A row that already had another browser's key: name it on every save (unverified).
            participant: result === "unverified" ? participant : null,
            unverified: result === "unverified",
            linked: result === "linked",
          })
        }
      />
    );
  }

  return (
    <section aria-labelledby="pick-title" className="space-y-4">
      <div>
        <h1 id="pick-title" className="text-2xl font-bold text-gray-900">
          Were you at one of these?
        </h1>
        <p className="mt-1 text-sm text-gray-700">Pick the event, then your name – and tell us how it was.</p>
      </div>
      <ul className="space-y-2">
        {events.map((e) => (
          <li key={e.event_id}>
            <button
              type="button"
              onClick={() => {
                // A key for this visit only; stored only if they tick "Remember this browser" (opt-in, § 25 TDDDG).
                setAttendeeKey((k) => k ?? visitKey());
                setStep({ kind: "name", event: e });
              }}
              className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-sm ring-1 ring-black/5 transition-colors hover:ring-esn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-esn"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-gray-900">{e.title}</span>
                <span className="block text-sm text-gray-600">{shortDay(e.starts_at)}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-600">Not listed? Feedback is open for a week after each event.</p>
      {onBack && <BackButton onClick={onBack}>Back to your events</BackButton>}
    </section>
  );
}

function NameSearch({
  event,
  attendeeKey,
  onBack,
  onPicked,
}: {
  event: CardEvent;
  attendeeKey: string;
  onBack: () => void;
  onPicked: (participant: string, result: "linked" | "already_yours" | "unverified") => void;
}) {
  const id = useId();
  const [prefix, setPrefix] = useState("");
  const [results, setResults] = useState<{ participant_id: string; label: string }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Opt-in: only a tick stores the key on this device. Already remembered: nothing to ask.
  const [remembered] = useState(() => readAttendeeKey() !== null);
  const [remember, setRemember] = useState(false);
  const typed = prefix.trim();

  // Searches a moment after typing stops (each search counts towards the rate limit).
  useEffect(() => {
    if (typed.length < 2) return;
    let alive = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const r = await searchNames(event.event_id, typed, attendeeKey);
      if (!alive) return;
      setSearching(false);
      if (r.ok) {
        setError(null);
        setResults(r.data);
      } else {
        setResults(null);
        setError(r.message);
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [typed, event.event_id, attendeeKey]);

  async function pick(participant: string) {
    setClaiming(participant);
    setError(null);
    const r = await claim(event.event_id, participant, attendeeKey);
    setClaiming(null);
    if (!r.ok) return setError(r.message);
    if (remember && !remembered) persistKey(attendeeKey);
    onPicked(participant, r.data);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4">
      <BackButton onClick={onBack}>All events</BackButton>
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
        <h1 id={`${id}-title`} className="text-xl font-bold text-gray-900">
          Find your name
        </h1>
        <p className="mt-1 text-sm text-gray-700">
          on the list of <strong>{event.title}</strong> ({shortDay(event.starts_at)}).
        </p>
        <label htmlFor={`${id}-name`} className="mt-4 block text-sm font-semibold text-gray-900">
          Your first name
        </label>
        <div className="relative mt-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            id={`${id}-name`}
            value={prefix}
            onChange={(e) => {
              setPrefix(e.target.value);
              if (e.target.value.trim().length < 2) setResults(null);
            }}
            maxLength={40}
            autoComplete="given-name"
            aria-describedby={`${id}-hint`}
            className="w-full rounded-xl border border-gray-300 bg-white py-3 pl-10 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-esn-accent"
          />
        </div>
        <p id={`${id}-hint`} className="mt-1 text-xs text-gray-600">
          At least 2 letters. We show first names with the last initial only.
        </p>

        <div aria-live="polite" className="mt-4">
          {searching && (
            <p className="flex items-center gap-2 text-sm text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Looking…
            </p>
          )}
          {!searching && results && results.length === 0 && <p className="text-sm text-gray-700">No one on the list starts with “{typed}”. Try your first name as you typed it at check-in.</p>}
        </div>
        {results && results.length > 0 && (
          <ul className="mt-1 space-y-2" aria-label="Names on the list">
            {results.map((r) => (
              <li key={r.participant_id}>
                <button
                  type="button"
                  disabled={claiming !== null}
                  onClick={() => pick(r.participant_id)}
                  className="flex min-h-12 w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 text-left text-base font-medium text-gray-900 hover:border-esn disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-esn"
                >
                  <span>That&apos;s me: {r.label}</span>
                  {claiming === r.participant_id ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ChevronRight className="h-5 w-5 text-gray-400" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!remembered && (
          <label className="mt-4 flex items-start gap-3 rounded-xl bg-gray-50 px-3 py-3 text-sm text-gray-800">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-esn" />
            <span>
              <span className="font-semibold">Remember this browser</span> so you don&apos;t have to look for your name next time.{" "}
              <span className="text-gray-600">Stores a random ID (no name) on this device. Optional.</span>
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function BackButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-semibold text-esn hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-esn">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}
