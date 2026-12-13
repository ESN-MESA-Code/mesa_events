"use client";

import { useState } from "react";
import { buttonClass } from "./button";

/** Share an event: the system share sheet where there is one, else copy the link. */
export function ShareButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    // The public address, also in the /site preview.
    const url = new URL(path, location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };
  return (
    <>
      <button type="button" onClick={share} className={buttonClass("outline-dark", "w-full sm:w-auto")}>
        Share
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
      {copied && <span className="text-[15px] font-bold text-blue">Link copied</span>}
    </>
  );
}
