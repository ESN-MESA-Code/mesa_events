"use client";

import { useEffect } from "react";

// A page of the public website failed: its header and footer stay.
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="site-container flex flex-col items-start gap-6 py-20 sm:py-32" role="alert" data-testid="site-error">
      <h1 className="display max-w-[16ch] text-[44px] leading-[1.02] text-blue sm:text-[64px]">This page did not load.</h1>
      <p className="max-w-[50ch] text-[18px]">That is on us, not on you. Please try again in a moment.</p>
      <button type="button" onClick={() => retry()} className="text-[18px] font-bold text-blue underline">
        Try again
      </button>
    </div>
  );
}
