import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { FeedbackApp } from "@/components/feedback/FeedbackApp";
import { appreciationEnabled } from "@/lib/features";
import { ATTENDEE_KEY_COOKIE, validKey } from "@/lib/feedback/attendeeKey";
import { openFeedbackEvents, recentFeedbackEvents, type FeedbackEvent, type RecentEvent } from "@/lib/feedback/public";
import { upcomingEventsUrl } from "@/lib/feedback/links";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "How was it?",
  description: "Tell the organisers how the event was – in one tap.",
  robots: { index: false, follow: false },
};

// Participant feedback (M2): public, no login, always the same link. The
// browser's attendee key (cookie, else localStorage on the client) finds the
// events it checked in to; without one, the visitor picks the event and
// their name. Server-rendered shell; the cards are client islands
// (components/feedback). No app navigation.
export default async function FeedbackPage() {
  if (!(await appreciationEnabled())) notFound();

  const key = validKey((await cookies()).get(ATTENDEE_KEY_COOKIE)?.value);
  const db = supabaseAdmin();
  const [open, recent] = await Promise.all([key ? openFeedbackEvents(db, key, true) : Promise.resolve({ ok: true as const, data: [] as FeedbackEvent[] }), recentFeedbackEvents(db)]);
  const failed = !open.ok || !recent.ok;

  return (
    <main className="min-h-screen bg-[#F6F3EE] px-4 pb-12 pt-6 sm:pt-10">
      <div className="mx-auto w-full max-w-[480px]">
        <header className="mb-6 flex items-center justify-center rounded-2xl bg-esn px-4 py-3">
          <BrandMark />
        </header>
        <FeedbackApp
          key={key ?? "none"}
          serverKey={key}
          events={open.ok ? open.data : []}
          recent={recent.ok ? (recent.data as RecentEvent[]) : []}
          upcomingUrl={upcomingEventsUrl()}
          loadFailed={failed}
          now={new Date().toISOString()}
        />
      </div>
    </main>
  );
}
