"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { frameFor } from "@/lib/pageFrame";

/** Pages that are there sooner change without a flash of grey. */
const WAIT_MS = 100;
/** A navigation that came to nothing (offline, sent back here): the page shows again. */
const GIVE_UP_MS = 8000;

/**
 * Answers a click on a link at once (2026-12-29): the part of the screen that
 * will change shows the outline of a page until the new one is there. A frame
 * inside another keeps what is around it, such as an event's header above its
 * tabs (`within`: the path all its pages share).
 *
 * Done in the browser and not with loading.tsx: with that, the server answers
 * "200" before it knows whether the member may see the page, instead of 404
 * or a redirect (tests/e2e/security.spec.ts).
 */
export function PageFrame({ within = "/", className, children }: { within?: string; /** For the page's own parts, e.g. the space between them. */ className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  // Where the click was made: once the path is another one, the page has arrived.
  const [leaving, setLeaving] = useState<string | null>(null);
  // Any change of page ends the wait: else going back to where the click was made would show the outline again, for good (2026-12-29).
  const [shown, setShown] = useState(pathname);
  if (shown !== pathname) {
    setShown(pathname);
    setLeaving(null);
  }

  useEffect(() => {
    let show: ReturnType<typeof setTimeout> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      // Next.js' Link prevents the browser's own navigation; other links load a new document, or open elsewhere.
      if (!e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== window.location.origin) return;
      const frames = [...document.querySelectorAll<HTMLElement>("[data-page-frame]")].map((x) => x.dataset.pageFrame!);
      clearTimeout(show);
      clearTimeout(giveUp);
      setLeaving(null);
      if (frameFor(frames, window.location.pathname, a.pathname) !== within) return;
      const from = window.location.pathname;
      show = setTimeout(() => setLeaving(from), WAIT_MS);
      giveUp = setTimeout(() => setLeaving(null), GIVE_UP_MS);
    };
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("click", onClick);
      clearTimeout(show);
      clearTimeout(giveUp);
    };
  }, [within, pathname]);

  const waiting = leaving !== null && leaving === pathname;
  const bar = "rounded-xl bg-gray-200/80 motion-safe:animate-pulse";
  return (
    <div data-page-frame={within}>
      {waiting && (
        <div className="space-y-5" role="status" aria-label="Loading" data-testid="page-loading">
          {within === "/" && <div className={`h-8 w-56 max-w-full ${bar}`} />}
          <div className={`h-28 ${bar}`} />
          <div className={`h-40 ${bar}`} />
          <div className={`h-40 ${bar}`} />
        </div>
      )}
      {/* Hidden, not removed: what was typed is still there when the navigation comes to nothing. */}
      <div className={waiting ? "hidden" : className}>{children}</div>
    </div>
  );
}
