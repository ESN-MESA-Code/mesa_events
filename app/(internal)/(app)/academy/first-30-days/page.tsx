import type { Metadata } from "next";
import { First30 } from "@/components/academy/Journey";
import { Kicker, ToFillIn } from "@/components/academy/ui";
import { ACADEMY_CONFIG } from "@/lib/academy/config";

export const metadata: Metadata = { title: "Your first 30 days – MESA Academy" };

// After (and alongside) the missions: an optional month from the first login
// to the first idea (lib/academy/first30.ts). Nothing here is required.
export default function First30Page() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <Kicker>Optional · at your own pace</Kicker>
        <h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">Your first 30 days at MESA</h1>
        <p className="mt-2 text-gray-700">The missions show you how MESA works. This is about actually taking part: small steps from your first event to your first idea. The weeks are a suggestion – there are no deadlines, and nobody checks.</p>
      </header>

      <First30 />

      <section aria-labelledby="involved-title" className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 id="involved-title" className="font-bold text-gray-900">
          Want to do more?
        </h2>
        <p className="mt-1 text-sm text-gray-700">Beyond helping, you can run an event as OC – propose your own idea, or say “OC” in the volunteer form – or join one of the teams: Events, Comms, Finance, HR. How to join a team:</p>
        <p className="mt-2 text-sm text-gray-800">{ACADEMY_CONFIG.getInvolved ?? <ToFillIn what="who to talk to about joining a team" />}</p>
      </section>
    </div>
  );
}
