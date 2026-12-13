"use client";

import { useEffect } from "react";

/**
 * The website's links are public paths (/events). In the preview on the app
 * host (/site/…) they would lead into the internal app, so there they get the
 * /site prefix back. Does nothing on the public host.
 */
export function PreviewLinks() {
  useEffect(() => {
    if (!(location.pathname === "/site" || location.pathname.startsWith("/site/"))) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      const href = a?.getAttribute("href");
      if (!a || !href || a.target === "_blank" || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/site")) return;
      e.preventDefault();
      e.stopPropagation();
      location.assign(href === "/" ? "/site" : `/site${href}`);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
