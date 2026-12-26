"use client";

// The last first-start step (2026-12-26): learn the app in the MESA Academy,
// or go straight to it. Asked once; the answer is remembered on the profile
// (choose_first_start()). The Academy stays in the menu for everyone.
import { callAction } from "@/lib/clientAction";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, GraduationCap, LayoutDashboard } from "lucide-react";
import { chooseFirstStart } from "@/app/actions/visibility";
import { describeError } from "@/components/ActionButton";
import { BrandMark } from "@/components/BrandMark";
import { cn } from "@/lib/utils";

export function StartChoice({ next, firstName }: { next: string; firstName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(choice: "academy" | "app") {
    setError(null);
    startTransition(async () => {
      const r = await callAction(() => chooseFirstStart({ choice }));
      if (!r.ok) return setError(describeError(r));
      router.replace(choice === "academy" ? "/academy" : next);
      router.refresh();
    });
  }

  const card = "group flex w-full items-center gap-4 rounded-2xl border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F3EE] lg:items-center lg:justify-center lg:bg-gray-900 lg:py-10">
      <div className="bg-esn px-4 py-3 text-white lg:hidden">
        <BrandMark product="Events" />
      </div>
      <main className="flex w-full flex-1 flex-col px-4 pb-6 pt-6 lg:max-w-[560px] lg:flex-none lg:rounded-3xl lg:bg-[#F6F3EE] lg:p-8 lg:shadow-2xl" data-testid="start-choice">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#B0006A]">One last question, {firstName}</p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight text-gray-900">Where do you want to start?</h1>
        <div className="mt-5 space-y-3">
          <button type="button" onClick={() => choose("academy")} disabled={pending} className={cn(card, "border-esn bg-esn text-white hover:bg-esn-dark")} data-testid="start-academy">
            <GraduationCap className="h-7 w-7 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                Learn the app in the MESA Academy
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold">Recommended</span>
              </span>
              <span className="mt-0.5 block text-sm text-white/85">Short missions through an event&apos;s life, at your own pace.</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => choose("app")} disabled={pending} className={cn(card, "border-gray-300 bg-white text-gray-900 hover:border-esn/50")} data-testid="start-app">
            <LayoutDashboard className="h-7 w-7 shrink-0 text-esn" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Go straight to the app</span>
              <span className="mt-0.5 block text-sm text-gray-600">You know your way around, or prefer to try things out.</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-gray-400" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-4 text-sm text-gray-500">The Academy stays in your profile menu – you can go there any time.</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
