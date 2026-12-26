"use client";

// The first-start step's screen: full screen on phones, a centred 560 px
// card on wide screens. Continue saves the sliders and completes the step;
// Skip completes it with the defaults (Members only – nothing public without an active
// choice, 2026-12-22). Both go on to the next first-start step.
import { callAction } from "@/lib/clientAction";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { completeOnboarding } from "@/app/actions/visibility";
import { describeError } from "@/components/ActionButton";
import { BrandMark } from "@/components/BrandMark";
import { VisibilitySliders, type VisibilityValues } from "@/components/sugar/VisibilitySliders";

export function VisibilityStep({ firstName, initial }: { firstName: string; initial: VisibilityValues }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function finish(save: boolean) {
    setError(null);
    startTransition(async () => {
      const r = await callAction(() => completeOnboarding(save ? values : {}));
      if (!r.ok) return setError(describeError(r));
      // The page knows what comes next: Academy or app, or on to where they were going.
      router.refresh();
    });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F3EE] lg:items-center lg:justify-center lg:bg-gray-900 lg:py-10">
      <div className="bg-esn px-4 py-3 text-white lg:hidden">
        <BrandMark product="Events" />
      </div>
      <main className="flex w-full flex-1 flex-col px-4 pb-6 pt-6 lg:max-w-[560px] lg:flex-none lg:rounded-3xl lg:bg-[#F6F3EE] lg:p-8 lg:shadow-2xl" data-testid="visibility-step">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#B0006A]">Welcome, {firstName}</p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight text-gray-900">How visible do you want to be?</h1>
        <p className="mt-2 text-[15px] leading-snug text-gray-700">
          The Together page on our website shows thank-you notes to the people behind our events. Choose whether notes to or from you may appear there.
        </p>
        <div className="mt-5">
          <VisibilitySliders values={values} name={firstName} onChange={(s, l) => setValues((v) => ({ ...v, [s]: l }))} />
        </div>
        <p className="mt-4 text-sm text-gray-500">You can change this anytime in your profile.</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="mt-auto flex flex-col-reverse gap-2 pt-6 sm:flex-row sm:justify-end lg:mt-6">
          <button type="button" onClick={() => finish(false)} disabled={pending} className="rounded-2xl px-5 py-3.5 text-[15px] font-semibold text-gray-500 hover:bg-white hover:text-gray-900 disabled:opacity-60" data-testid="onboarding-skip">
            Skip
          </button>
          <button type="button" onClick={() => finish(true)} disabled={pending} className="rounded-2xl bg-gray-900 px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60" data-testid="onboarding-continue">
            {pending ? "Saving…" : "Continue"}
          </button>
        </div>
      </main>
    </div>
  );
}
