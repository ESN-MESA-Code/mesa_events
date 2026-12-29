"use client";

import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { MessageCircleHeart } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BrandMark } from "@/components/BrandMark";
import { supabase } from "@/lib/supabase/client";
import { isCountryCode, matchCountry } from "@/lib/countries";
import CountryCombobox from "@/components/attendance/CountryCombobox";
import {
  forgetSavedDetails,
  loadSavedDetails,
  saveDetails,
  type SavedDetails,
} from "@/lib/savedDetails";
import { TERMS_VERSION, noticeVersion } from "@/lib/legal";
import { ensureAttendeeKey, forgetAttendeeKey, readAttendeeKey } from "@/lib/feedback/attendeeKey";
import { formatDateTime } from "@/lib/attendance/window";
import { nowMs } from "@/lib/dates";
import type { FormTexts, PublicEvent } from "@/types/attendance";

const UNIVERSITIES = ["LMU", "TUM", "Other"] as const;
const EXCHANGE_PROGRAMS = ["Erasmus+", "LMUexchange", "Full-time degree", "Other"] as const;

// The statistics questions are required (round 2026-12-19): MESA reports
// the counts in funding applications. They are still only counted, never
// stored with the name (public.sign_in()).
const schema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(200, "Please shorten your first name"),
  last_name: z.string().trim().min(1, "Last name is required").max(200, "Please shorten your last name"),
  nationality: z
    .string()
    // ISO code from the country picker (raw text while nothing matches).
    .refine((v) => isCountryCode(v), "Please pick your country from the list"),
  university: z.enum(UNIVERSITIES, { error: "Please pick your university" }),
  exchange_program: z.enum(EXCHANGE_PROGRAMS, { error: "Please pick your programme" }),
  esn_card: z.enum(["yes", "no"], { error: "Please say whether you have an ESNcard" }),
  terms_accepted: z.boolean().refine((v) => v === true, {
    message: "Please accept the participation terms to sign in.",
  }),
});

type FormData = z.infer<typeof schema>;

// details → (submitted) → ask to remember details → done
type Step = "form" | "save" | "done";

const inputClass =
  "w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

// Seconds the kiosk "thank you" screen stays up before the next person's form.
const KIOSK_RESET_SECONDS = 5;

/** A full-screen card for the states without a form. */
function Notice({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center max-w-sm w-full">
        <div className="text-4xl mb-3">{icon}</div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">{title}</h2>
        <p className="text-gray-600 text-sm">{children}</p>
      </div>
    </main>
  );
}

/** Shown instead of the form once the list is closed (signed off, or 24 hours after the event). */
export function SignInsClosed({ title }: { title: string }) {
  return (
    <Notice icon="🔒" title="Sign-ins are closed">
      The attendance list for <span className="font-medium">{title}</span> is closed. Please talk
      to the organisers if you attended but could not sign in.
    </Notice>
  );
}

/** Shown before the window opens (2 hours before the event). */
function SignInsNotOpenYet({ event }: { event: PublicEvent }) {
  return (
    <Notice icon="⏳" title="Sign-ins are not open yet">
      You can sign in to <span className="font-medium">{event.title}</span> from{" "}
      <span className="font-medium">{formatDateTime(event.opens_at)}</span>.
    </Notice>
  );
}

interface Props {
  event: PublicEvent;
  /** Participation terms and data processing notice from legal/ */
  texts: FormTexts;
  /**
   * Set when the form runs on an organiser's device for participants without
   * a phone or internet. Saved details are neither offered nor pre-filled
   * (the device is shared) and the form starts over after each sign-in.
   */
  kiosk?: {
    /** Email of the signed-in organiser (shown; the database records it from the session) */
    recordedBy: string;
    /** Called when the next person may sign in */
    onNext: () => void;
  };
}

export default function AttendanceForm({ event, texts, kiosk }: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>("form");
  const [error, setError] = useState<string | null>(null);
  // Whether the form was pre-filled from details saved on this device.
  const [usedSaved, setUsedSaved] = useState(false);
  const [submittedDetails, setSubmittedDetails] = useState<SavedDetails | null>(null);
  // The list was closed while the form was open.
  const [closed, setClosed] = useState(event.closed);
  const [notOpenYet, setNotOpenYet] = useState(() => Date.now() < new Date(event.opens_at).getTime());
  const isKiosk = kiosk !== undefined;
  const onNext = kiosk?.onNext;
  // Participant feedback (`appreciation` on): self sign-ins carry this
  // browser's attendee key and the success screen points to /feedback.
  // Never on the organiser's device.
  const withKey = !!texts.attendeeKey && !isKiosk;
  // Opt-in (§ 25(1) TDDDG): the key is stored on the device only when the
  // participant ticks the box; ticked by default only where they said yes
  // before (a stored key), and unticking forgets it. See docs/DECISIONS.md
  // ("2026-12-14 – The attendee key: opt-in").
  const [remember, setRemember] = useState(false);
  // Whether this check-in carried the key (the success screen words its hint accordingly).
  const [keyed, setKeyed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, after reading browser storage
    if (withKey && readAttendeeKey()) setRemember(true);
  }, [withKey]);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { nationality: "" } });

  // Waiting for the window: open the form by itself when it starts.
  useEffect(() => {
    if (!notOpenYet) return;
    const wait = new Date(event.opens_at).getTime() - Date.now();
    // setTimeout overflows after ~24.8 days; nobody waits on the page that long.
    if (wait > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setNotOpenYet(false), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [notOpenYet, event.opens_at]);

  useEffect(() => {
    if (isKiosk) return;
    const saved = loadSavedDetails();
    if (saved) {
      // Values come from browser storage – anything invalid is caught by validation on submit.
      reset({
        ...saved,
        // Details saved before codes were used hold a country name.
        nationality: !saved.nationality || isCountryCode(saved.nationality)
          ? saved.nationality ?? ""
          : (matchCountry(saved.nationality) ?? ""),
        // Answers saved before they were required may be "" – then they are asked again.
        university: saved.university || null,
        exchange_program: saved.exchange_program || null,
        esn_card: saved.esn_card || null,
        terms_accepted: false,
      } as unknown as FormData);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- once, after reading browser storage
      setUsedSaved(true);
    }
  }, [isKiosk, reset]);

  // Kiosk: show the thank-you screen briefly, then start over for the next person.
  const [secondsLeft, setSecondsLeft] = useState(KIOSK_RESET_SECONDS);
  useEffect(() => {
    if (!onNext || step !== "done") return;
    if (secondsLeft <= 0) {
      onNext();
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [onNext, step, secondsLeft]);

  function handleForget() {
    forgetSavedDetails();
    // "Not you?": a shared device – the next person's check-ins must not join the last one's.
    if (withKey) {
      forgetAttendeeKey();
      setRemember(false);
    }
    setUsedSaved(false);
    reset({
      first_name: "",
      last_name: "",
      nationality: "",
      university: null,
      exchange_program: null,
      esn_card: null,
      terms_accepted: false,
    } as unknown as FormData);
  }

  async function submitAttendance(data: FormData) {
    setSubmitting(true);
    setError(null);

    const details: SavedDetails = {
      first_name: data.first_name,
      last_name: data.last_name,
      nationality: data.nationality,
      university: data.university,
      exchange_program: data.exchange_program,
      esn_card: data.esn_card,
    };

    // The key only with the participant's yes; a no withdraws an earlier yes.
    const key = withKey && remember ? ensureAttendeeKey() : undefined;
    if (withKey && !remember) forgetAttendeeKey();

    try {
      // public.sign_in() stores the name and counts the answers for the
      // event's statistics – they are never stored with the name.
      const { error: insertError } = await supabase.rpc("sign_in", {
        event: event.id,
        first_name: details.first_name,
        last_name: details.last_name,
        // What this person was shown and accepted (Art. 5(2) GDPR, § 305(2) BGB).
        notice_version: noticeVersion(withKey),
        terms_version: TERMS_VERSION,
        // Required answers (round 2026-12-19), only counted.
        nationality: details.nationality,
        university: details.university,
        exchange_program: details.exchange_program,
        esn_card: details.esn_card === "yes",
        // Recorded under the signed-in organiser's email by the database.
        kiosk: isKiosk,
        // Made at the first check-in they opted in to, then the same every time (lib/feedback/attendeeKey.ts).
        attendee_key: key,
      });

      if (insertError) {
        // Refused outside the window or after the sign-off.
        if (insertError.code === "42501") {
          if (nowMs() < new Date(event.opens_at).getTime()) setNotOpenYet(true);
          else setClosed(true);
          return;
        }
        throw insertError;
      }

      setKeyed(!!key);
      if (isKiosk) {
        // Shared device – never remember anyone's details.
        setStep("done");
      } else {
        // Details are only stored when the participant says yes – every time.
        setSubmittedDetails(details);
        setStep("save");
      }
    } catch (err: unknown) {
      // Without a code the answer never came from the database: bad reception, common at events (2026-12-26:
      // it said "TypeError: Failed to fetch"). What they typed stays.
      const refused = !!(err as { code?: string } | null)?.code;
      setError(refused && err instanceof Error ? err.message : "That did not go through, so you are not on the list yet. Check your internet connection and tap “Sign in” again – or ask the organisers to sign you in on their device.");
    } finally {
      setSubmitting(false);
    }
  }

  if (closed) return <SignInsClosed title={event.title} />;
  if (notOpenYet) return <SignInsNotOpenYet event={event} />;

  if (step === "save" || step === "done") {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center max-w-sm w-full">
          <div className="text-4xl mb-3">✅</div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">{withKey ? "You're checked in!" : "Thank you!"}</h2>
          <p className="text-gray-600 text-sm">
            {withKey && "Thank you! "}Your attendance for <span className="font-medium">{event.title}</span> has been recorded.
          </p>

          {step === "save" && submittedDetails && (
            <div className="mt-6 pt-6 border-t border-gray-200 text-left">
              <h3 className="text-sm font-semibold text-gray-900">
                {usedSaved ? "Keep your details saved for next time?" : "Save your details for next time?"}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                We can store your name and the optional answers you gave in this browser on this
                device, so the form is filled in automatically at the next event.
                {usedSaved
                  ? " “No, thanks” removes the details saved earlier."
                  : " Nothing is stored unless you choose to save."}
              </p>
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => {
                    saveDetails(submittedDetails);
                    setStep("done");
                  }}
                  className="flex-1 bg-esn text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-esn-dark transition-colors"
                >
                  Save my details
                </button>
                <button
                  onClick={() => {
                    // Declining also withdraws an earlier yes.
                    forgetSavedDetails();
                    setUsedSaved(false);
                    setStep("done");
                  }}
                  className="flex-1 border border-gray-300 text-gray-700 py-2 px-3 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  No, thanks
                </button>
              </div>
            </div>
          )}

          {withKey && (
            <div className="mt-6 rounded-xl bg-esn/5 px-4 py-4 text-left" data-testid="feedback-prompt">
              <p className="flex items-start gap-2 text-sm text-gray-800">
                <MessageCircleHeart className="mt-0.5 h-5 w-5 shrink-0 text-esn-magenta" aria-hidden="true" />
                {keyed ? (
                  <span>
                    <span className="font-semibold">Tomorrow, open this page again</span> to tell us how it was.
                  </span>
                ) : (
                  <span>
                    <span className="font-semibold">Tomorrow, open the feedback page</span>, pick this event and your name, and tell us how it was.
                  </span>
                )}
              </p>
              <Link
                href="/feedback"
                className="mt-3 flex min-h-11 w-full items-center justify-center rounded-md border border-esn bg-white px-3 text-sm font-semibold text-esn hover:bg-esn hover:text-white transition-colors"
              >
                Open the feedback page
              </Link>
            </div>
          )}

          {kiosk && (
            <div className="mt-6 pt-6 border-t border-gray-200">
              <p className="text-xs text-gray-500">
                Please hand the device back to the organiser. The form opens again for
                the next person in {secondsLeft} s.
              </p>
              <button
                onClick={kiosk.onNext}
                className="mt-4 w-full bg-esn text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-esn-dark transition-colors"
              >
                Next person
              </button>
            </div>
          )}

          {!kiosk && step === "done" && loadSavedDetails() && (
            <p className="text-xs text-gray-500 mt-6">
              Your details are saved on this device for next time.{" "}
              <button
                onClick={() => {
                  forgetSavedDetails();
                  setUsedSaved(false);
                  setSubmittedDetails(null);
                }}
                className="text-esn underline"
              >
                Remove them
              </button>
            </p>
          )}
        </div>
      </main>
    );
  }

  const radio = "h-4 w-4 border-gray-300 text-esn focus:ring-ring";
  const option = "flex items-center gap-1.5 cursor-pointer text-sm text-gray-700";

  return (
    <main className="min-h-screen bg-gray-50 flex items-start justify-center px-4 py-10">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 max-w-lg w-full overflow-hidden">
        {/* ESN branding strip */}
        <div className="bg-esn px-6 py-4 flex items-center gap-3">
          <BrandMark />
        </div>

        <div className="p-6">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900">{event.title}</h1>
            <p className="text-xs text-gray-400 mt-1">
              {formatDateTime(event.event_date).replace(/ at .*$/, "")}
            </p>
          </div>

          {usedSaved && (
            <div className="mb-4 rounded-md bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-gray-700">
              We filled in your saved details – please check them, then sign in.{" "}
              <button type="button" onClick={handleForget} className="text-esn underline">
                Not you? Remove saved details
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit(submitAttendance)}
            className="space-y-4"
            autoComplete={isKiosk ? "off" : undefined}
          >
            {/* Name */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="f-first_name" className="block text-sm font-medium text-gray-700 mb-1">
                  First name <span className="text-red-500">*</span>
                </label>
                <input
                  {...register("first_name")}
                  id="f-first_name"
                  type="text"
                  aria-invalid={!!errors.first_name}
                  // Kiosk: the browser must not remember (and suggest) earlier participants.
                  autoComplete={isKiosk ? "off" : "given-name"}
                  className={inputClass}
                />
                {errors.first_name && (
                  <p className="text-red-500 text-xs mt-1">{errors.first_name.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="f-last_name" className="block text-sm font-medium text-gray-700 mb-1">
                  Last name <span className="text-red-500">*</span>
                </label>
                <input
                  {...register("last_name")}
                  id="f-last_name"
                  type="text"
                  aria-invalid={!!errors.last_name}
                  autoComplete={isKiosk ? "off" : "family-name"}
                  className={inputClass}
                />
                {errors.last_name && (
                  <p className="text-red-500 text-xs mt-1">{errors.last_name.message}</p>
                )}
              </div>
            </div>

            {/* Funding statistics: required, only ever counted (round 2026-12-19) */}
            <fieldset className="rounded-lg border border-gray-200 p-4 space-y-4" data-testid="funding-questions">
              <legend className="px-1 text-sm font-semibold text-gray-700">For our funding</legend>
              <p className="text-xs text-gray-500 -mt-2">
                ESN MESA is funded by the universities and other sponsors, who ask how many
                students from where we reach. We only count your answers for this event – they are
                never stored with your name.
              </p>

              {/* Nationality – type to search, validated against the list */}
              <div>
                <label htmlFor="f-nationality" className="block text-sm font-medium text-gray-700 mb-1">Nationality *</label>
                <Controller
                  name="nationality"
                  control={control}
                  render={({ field }) => (
                    <CountryCombobox
                      id="f-nationality"
                      name={field.name}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      placeholder="Start typing your country…"
                      className={inputClass}
                    />
                  )}
                />
                {errors.nationality && (
                  <p className="text-red-500 text-xs mt-1">{errors.nationality.message}</p>
                )}
              </div>

              <div role="radiogroup" aria-label="University">
                <p className="block text-sm font-medium text-gray-700 mb-1">University *</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {UNIVERSITIES.map((uni) => (
                    <label key={uni} className={option}>
                      <input {...register("university")} type="radio" value={uni} className={radio} />
                      {uni}
                    </label>
                  ))}
                </div>
                {errors.university && <p className="text-red-500 text-xs mt-1">{errors.university.message}</p>}
              </div>

              <div role="radiogroup" aria-label="Exchange programme">
                <p className="block text-sm font-medium text-gray-700 mb-1">Exchange programme *</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {EXCHANGE_PROGRAMS.map((prog) => (
                    <label key={prog} className={option}>
                      <input {...register("exchange_program")} type="radio" value={prog} className={radio} />
                      {prog}
                    </label>
                  ))}
                </div>
                {errors.exchange_program && <p className="text-red-500 text-xs mt-1">{errors.exchange_program.message}</p>}
              </div>

              <div role="radiogroup" aria-label="ESNcard">
                <p className="block text-sm font-medium text-gray-700 mb-1">Do you have an ESNcard? *</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  <label className={option}>
                    <input {...register("esn_card")} type="radio" value="yes" className={radio} />
                    Yes
                  </label>
                  <label className={option}>
                    <input {...register("esn_card")} type="radio" value="no" className={radio} />
                    No
                  </label>
                </div>
                {errors.esn_card && <p className="text-red-500 text-xs mt-1">{errors.esn_card.message}</p>}
              </div>
            </fieldset>

            {/* Risk notice of this event (part of the terms for it) */}
            {event.risk_notice && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3">
                <h3 className="text-sm font-semibold text-amber-900">Risk notice for this event</h3>
                <p className="mt-1 text-sm text-amber-900 whitespace-pre-line">{event.risk_notice}</p>
              </div>
            )}

            {/* Participation terms (legal/form-terms.en.md), folded on phones' behalf (usability review #32):
                the gist and the checkbox stay in view, the text opens with one tap. */}
            <details className="legal-box group" data-testid="form-terms">
              <summary className="cursor-pointer list-none text-xs text-gray-700 [&::-webkit-details-marker]:hidden">
                <span className="font-bold uppercase tracking-wide">Participation terms</span> – you must be 18 or older and are responsible for your own
                conduct; liability is limited.{" "}
                <span className="font-medium text-esn underline group-open:hidden">Read the terms</span>
                <span className="hidden font-medium text-esn underline group-open:inline">Hide the terms</span>
              </summary>
              <div className="mt-2 space-y-2 [&>h3:first-child]:hidden" dangerouslySetInnerHTML={{ __html: texts.terms }} />
            </details>

            <div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  {...register("terms_accepted")}
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-esn focus:ring-ring shrink-0"
                />
                <span className="text-sm text-gray-700">
                  I accept the participation terms{event.risk_notice ? " and the risk notice above" : ""}.{" "}
                  <span className="text-red-500">*</span>
                </span>
              </label>
              {errors.terms_accepted && (
                <p className="text-red-500 text-xs mt-1">{errors.terms_accepted.message}</p>
              )}
            </div>

            {withKey && (
              <label className="flex items-start gap-3 cursor-pointer" data-testid="remember-for-feedback">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-esn focus:ring-ring shrink-0"
                />
                <span className="text-sm text-gray-700">
                  Recognise me on the feedback page (optional). This browser keeps a random ID – no name – so you can rate the
                  event tomorrow without looking for your name.
                </span>
              </label>
            )}

            {/* Art. 13 GDPR: the essentials at the point of collection
                (legal/form-data-processing.en.md); the full notice is linked in
                the page footer. */}
            <div className="legal-box" dangerouslySetInnerHTML={{ __html: texts.dataProcessing }} />

            {error && (
              <p className="text-red-500 text-sm bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-esn text-white py-2 px-4 rounded-md text-sm font-medium hover:bg-esn-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
