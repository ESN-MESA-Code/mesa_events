"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import AttendanceForm from "@/components/attendance/AttendanceForm";
import type { FormTexts, PublicEvent } from "@/types/attendance";

/** The public form at /event/[token]: looks the event up by its QR code token. */
export default function AttendancePage({ texts }: { texts: FormTexts }) {
  const { token } = useParams<{ token: string }>();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loading, setLoading] = useState(true);
  // No answer (bad reception at the venue) is not "this link is wrong" (2026-12-26).
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    async function fetchEvent() {
      // Events are private; this returns only the title, date, risk notice and
      // sign-in window of the one event whose QR code token matches.
      const { data, error } = await supabase.rpc("get_public_event", { token });
      const found = (data as PublicEvent[] | null)?.[0];
      if (!error && found) setEvent(found);
      setFailed(!!error);
      setLoading(false);
    }
    fetchEvent();
  }, [token, attempt]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Loading event…</p>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-sm rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm" role="alert">
          <h1 className="text-xl font-bold text-gray-900">{failed ? "No connection" : "Event not found"}</h1>
          <p className="mt-2 text-sm text-gray-600">
            {failed ? "The form could not be loaded. Check your internet connection and try again." : "This link may be incomplete or too old. Scan the QR code at the event again, or ask the organisers."}
          </p>
          {failed && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setAttempt((n) => n + 1);
              }}
              className="mt-4 w-full rounded-md bg-esn px-3 py-2 text-sm font-medium text-white hover:bg-esn-dark"
            >
              Try again
            </button>
          )}
        </div>
      </main>
    );
  }

  return <AttendanceForm event={event} texts={texts} />;
}
